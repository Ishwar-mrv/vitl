import { createBrowserClient } from '@supabase/ssr'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''

if (!supabaseUrl || !supabaseAnonKey) {
  if (typeof window !== 'undefined') {
    console.warn('Supabase URL or Anon Key is missing from environment variables!')
  }
}

const createNetworkErrorResponse = (reason: string): Response => {
  const payload = JSON.stringify({
    message: reason,
    details: reason,
    hint: 'Check your internet connection',
    code: 'NETWORK_UNAVAILABLE',
  })

  if (typeof Response !== 'undefined') {
    return new Response(payload, {
      status: 504,
      statusText: 'Service Unavailable',
      headers: { 'Content-Type': 'application/json' },
    })
  }

  return {
    ok: false,
    status: 504,
    statusText: 'Service Unavailable',
    headers: new Headers({ 'Content-Type': 'application/json' }),
    json: async () => JSON.parse(payload),
    text: async () => payload,
  } as Response
}

// Resilient fetch wrapper with offline fallback and auto-retry on network blips
export const resilientFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return createNetworkErrorResponse('Network unavailable (offline)')
  }

  try {
    return await fetch(input, init)
  } catch (err: any) {
    if (init?.signal?.aborted || err?.name === 'AbortError') {
      return createNetworkErrorResponse('Request aborted')
    }

    if (
      err?.name === 'TypeError' ||
      err?.message?.includes('fetch') ||
      err?.message?.includes('Failed')
    ) {
      await new Promise((res) => setTimeout(res, 800))

      if (init?.signal?.aborted || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
        return createNetworkErrorResponse('Network unavailable')
      }

      try {
        return await fetch(input, init)
      } catch (retryErr: any) {
        return createNetworkErrorResponse(retryErr?.message || 'Failed to fetch')
      }
    }

    return createNetworkErrorResponse(err?.message || 'Network request failed')
  }
}

export const supabase = createBrowserClient(
  supabaseUrl,
  supabaseAnonKey,
  {
    global: {
      fetch: resilientFetch,
    },
  }
)
