import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: 'swap',
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: 'swap',
});

import { PWARegistration } from "@/components/PWARegistration";
import { InstallButton } from "@/components/InstallButton";
import { SplashScreen } from "@/components/SplashScreen";

export const metadata: Metadata = {
  metadataBase: new URL("https://learn.visionitinstitute.com"),
  title: {
    default: "Vision Learn",
    template: "%s | Vision Learn"
  },
  description: "Official Learning Management System for Vision IT Computer Institute students. Access courses, track attendance, and stay connected.",
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: "https://learn.visionitinstitute.com",
    siteName: "Vision Learn",
    title: "Vision Learn | Student Learning Portal",
    description:
      "Access your Vision IT Computer Institute courses, notes, attendance, tests, and certificates — online or offline.",
    images: [
      {
        url: "/screenshots/desktop.png",
        width: 1280,
        height: 720,
        alt: "Vision Learn Student Dashboard",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Vision Learn | Student Learning Portal",
    description:
      "Access your Vision IT Computer Institute courses, notes, attendance, tests, and certificates — online or offline.",
    images: ["/screenshots/desktop.png"],
  },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Vision Learn",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0B1120" },
    { media: "(prefers-color-scheme: light)", color: "#F8FAFC" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                if (sessionStorage.getItem('vision_learn_splash_seen')) {
                  document.documentElement.classList.add('splash-already-seen');
                }
                var savedTheme = localStorage.getItem('vision_pref_theme') || 'System';
                var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
                var resolved = savedTheme === 'Dark' || (savedTheme === 'System' && prefersDark) ? 'dark' : 'light';
                document.documentElement.setAttribute('data-theme', resolved);
                document.documentElement.style.colorScheme = resolved;
                if (resolved === 'dark') {
                  document.documentElement.classList.add('dark');
                } else {
                  document.documentElement.classList.remove('dark');
                }
                window.__visionDeferredInstallPrompt = null;
                window.addEventListener('beforeinstallprompt', function(e) {
                  e.preventDefault();
                  window.__visionDeferredInstallPrompt = e;
                  window.dispatchEvent(new Event('vision:beforeinstallprompt'));
                });
                window.addEventListener('appinstalled', function() {
                  window.__visionDeferredInstallPrompt = null;
                  window.dispatchEvent(new Event('vision:appinstalled'));
                });
                ${
                  process.env.NODE_ENV === "production"
                    ? `if ('serviceWorker' in navigator && !window.location.search.includes('sw_reset=1') && !window.location.search.includes('kill_sw=1')) {
                  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(function(reg) {
                    window.serviceWorkerRegistration = reg;
                  }).catch(function() {});
                }`
                    : ""
                }
              } catch (e) {}
            `,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col">
        <SplashScreen />
        <PWARegistration />
        <InstallButton />
        {children}
      </body>
    </html>
  );
}


