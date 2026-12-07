import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as SonnerToaster } from "sonner";
import { Providers } from "./providers";
import { PWAProvider } from "@/components/pwa";
import { WebVitals } from "@/components/web-vitals";

// Use system font fallbacks during VM builds so production builds do not depend on Google Fonts network fetches.
const beVietnamPro = { variable: "" };
const ibmPlexSans = { variable: "" };
const ibmPlexMono = { variable: "" };
const jetBrainsMono = { variable: "" };
const inter = { variable: "" };

export const metadata: Metadata = {
  title: {
    template: '%s | MSG MRP',
    default: 'MSG MRP - Smart Manufacturing Resource Planning',
  },
  description: 'MSG MRP - AI-First Material Requirements Planning',
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "MSG MRP",
  },
  formatDetection: {
    telephone: false,
  },
  keywords: ['MRP', 'manufacturing', 'inventory', 'planning', 'MSG MRP'],
  authors: [{ name: 'MSG MRP' }],
};

export const viewport: Viewport = {
  themeColor: "#30a46c",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&display=swap" rel="stylesheet" />
        <link rel="apple-touch-icon" href="/icons/icon-192x192.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
      </head>
      <body className={`${beVietnamPro.variable} ${ibmPlexSans.variable} ${ibmPlexMono.variable} ${jetBrainsMono.variable} ${inter.variable} font-sans antialiased`}>
        <Providers>
          <WebVitals />
          <PWAProvider>
            {children}
          </PWAProvider>
          <Toaster />
          <SonnerToaster position="top-right" richColors />
        </Providers>
      </body>
    </html>
  );
}
