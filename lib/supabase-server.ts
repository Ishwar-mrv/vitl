import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

function cleanEnvValue(value?: string): string {
  return (value || '').trim().replace(/^["']|["']$/g, '')
}

export async function createServerSupabaseClient() {
  const cookieStore = await cookies()

  return createServerClient(
    cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_URL),
    cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // Ignored in server components
          }
        },
      },
    }
  )
}

export function createPublicSupabaseClient() {
  return createServerClient(
    cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_URL),
    cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    {
      cookies: {
        getAll() {
          return []
        },
        setAll() {},
      },
    }
  )
}

export function createAdminSupabaseClient() {
  const serviceRoleKey = cleanEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!serviceRoleKey && process.env.NODE_ENV === "production") {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is required in production.");
  }
  const key = serviceRoleKey || cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  return createServerClient(
    cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_URL),
    key,
    {
      cookies: {
        getAll() {
          return []
        },
        setAll() {},
      },
    }
  )
}
