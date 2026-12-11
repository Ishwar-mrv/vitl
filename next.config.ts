import type { NextConfig } from "next";
import dns from "node:dns";

if (typeof dns.setDefaultResultOrder === "function") {
  dns.setDefaultResultOrder("ipv4first");
}
const withPWA = require('next-pwa')({
  dest: 'public',
  disable: process.env.NODE_ENV === 'development',
  register: false,
  skipWaiting: true,
  cacheStartUrl: false,
  dynamicStartUrl: false,
  publicExcludes: ['!noprecache/**/*', '!screenshots/**/*', '!images/course_banner_desk.jpg'],
  importScripts: ['/sw-push.js'],
  fallbacks: {
    document: '/offline', // Fallback to /offline page when network fails
  },
  runtimeCaching: [
    {
      urlPattern: /^https:\/\/res\.cloudinary\.com\/.*/i,
      handler: 'CacheFirst',
      options: {
        cacheName: 'cloudinary-images',
        expiration: {
          maxEntries: 200,
          maxAgeSeconds: 60 * 60 * 24 * 365 // 1 year
        },
        cacheableResponse: {
          statuses: [0, 200]
        }
      }
    },
    {
      urlPattern: /^https:\/\/.*\.supabase\.co\/storage\/v1\/object\/public\/.*/i,
      handler: 'CacheFirst',
      options: {
        cacheName: 'supabase-storage',
        expiration: {
          maxEntries: 100,
          maxAgeSeconds: 60 * 60 * 24 * 30 // 30 days
        },
        cacheableResponse: {
          statuses: [0, 200]
        }
      }
    },
    {
      urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
      handler: 'CacheFirst',
      options: {
        cacheName: 'google-fonts',
        expiration: {
          maxEntries: 20,
          maxAgeSeconds: 60 * 60 * 24 * 365 // 1 year
        }
      }
    },
    {
      urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp|avif|pdf)$/i,
      handler: 'CacheFirst',
      options: {
        cacheName: 'static-assets',
        expiration: {
          maxEntries: 100,
          maxAgeSeconds: 60 * 60 * 24 * 30 // 30 days
        }
      }
    },
    {
      urlPattern: /\/_next\/image\?/i,
      handler: 'CacheFirst',
      options: {
        cacheName: 'next-images',
        expiration: {
          maxEntries: 150,
          maxAgeSeconds: 60 * 60 * 24 * 30 // 30 days
        },
        cacheableResponse: {
          statuses: [0, 200]
        }
      }
    },
    {
      // Core App Shell RSC Payloads: ignore _rsc token variations so /, /login, Home & Profile always match offline
      urlPattern: ({ request, url }: any) => {
        if (typeof self !== 'undefined' && url?.origin !== self.location.origin) return false;
        const isRsc = request?.headers?.get?.('RSC') === '1' || url?.searchParams?.has('_rsc');
        if (!isRsc) return false;
        return /^\/(?:login|offline|dashboard|courses|curriculum|attendance|calendar|tests|assignments|materials|fees|certificates|notifications|profile|settings)?$/i.test(url?.pathname || '');
      },
      handler: 'StaleWhileRevalidate',
      options: {
        cacheName: 'next-rsc-core',
        matchOptions: {
          ignoreSearch: true,
          ignoreVary: true
        },
        expiration: {
          maxEntries: 20,
          maxAgeSeconds: 60 * 60 * 24 * 30 // 30 days
        },
        cacheableResponse: {
          statuses: [200]
        }
      }
    },
    {
      // Exclude authentication, session and logout endpoints from Workbox caching
      urlPattern: /^https?:\/\/[^/]+\/api\/(?:auth|logout)(?:\/.*)?$/i,
      handler: 'NetworkOnly',
      options: {},
    },
    {
      urlPattern: /\/api\/.*$/i,
      handler: 'NetworkFirst',
      options: {
        cacheName: 'api-responses',
        networkTimeoutSeconds: 3,
        expiration: {
          maxEntries: 100,
          maxAgeSeconds: 60 * 60 * 24 // 24 hours
        },
        cacheableResponse: {
          statuses: [200]
        },
        backgroundSync: {
          name: 'api-sync',
          options: {
            maxRetentionTime: 60 * 60 * 24 // 24 hours
          }
        }
      }
    },
    {
      // RSC Payload Caching: Must come BEFORE app-pages to intercept App Router RSC streams
      urlPattern: ({ request, url }: any) => {
        return request?.headers?.get?.('RSC') === '1' || url?.searchParams?.has('_rsc');
      },
      handler: 'StaleWhileRevalidate',
      options: {
        cacheName: 'next-rsc-payloads',
        expiration: {
          maxEntries: 200,
          maxAgeSeconds: 60 * 60 * 24 * 30 // 30 days
        },
        cacheableResponse: {
          statuses: [200]
        }
      }
    },
    {
      // App Pages Caching: Full HTML document navigations (same-origin only)
      urlPattern: ({ request, url }: any) => {
        if (typeof self !== 'undefined' && url?.origin !== self.location.origin) return false;
        if (url?.pathname?.startsWith('/api/')) return false;
        if (request?.headers?.get?.('RSC') === '1' || url?.searchParams?.has('_rsc')) return false;
        return (
          request?.mode === 'navigate' ||
          request?.destination === 'document' ||
          /^\/(?:dashboard|courses|lessons|curriculum|materials|tests|attendance|fees|calendar|certificates|settings|notifications|profile|offline|login)?$/i.test(url?.pathname || '')
        );
      },
      handler: 'NetworkFirst',
      options: {
        cacheName: 'app-pages',
        networkTimeoutSeconds: 2,
        matchOptions: {
          ignoreSearch: true,
          ignoreVary: true
        },
        expiration: {
          maxEntries: 100,
          maxAgeSeconds: 60 * 60 * 24 * 30 // 30 days
        },
        cacheableResponse: {
          statuses: [200]
        }
      }
    }
  ]
});


const nextConfig: NextConfig = {
  devIndicators: false,
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/sw-push.js",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
        ],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
        port: '',
        pathname: '/**',
      },
    ],
  },
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production',
  },
  // Explicitly set empty turbopack config to silence warnings in Next.js 16
  // while we force Webpack mode for PWA support.
  turbopack: {},
};

export default withPWA(nextConfig);
