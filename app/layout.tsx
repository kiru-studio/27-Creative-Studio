import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import {
  Big_Shoulders,
  Figtree,
  Martian_Mono,
  Bebas_Neue,
  Poppins,
} from 'next/font/google'
import { siteContent, getSiteBaseUrl } from '@/lib/site-content'
import { CookieBanner } from '@/components/ui/cookie-banner'
import { AnalyticsTracker } from '@/components/analytics-tracker'
import './globals.css'

const displayFont = Big_Shoulders({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-next-display',
})

const bodyFont = Figtree({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-next-body',
})

const monoFont = Martian_Mono({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-next-mono',
})

const bebasFont = Bebas_Neue({
  weight: '400',
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-bebas-neue',
})

const poppinsFont = Poppins({
  weight: ['400', '500', '600', '700'],
  style: ['normal', 'italic'],
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-poppins',
})

const siteUrl = getSiteBaseUrl()

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: siteContent.seo.title,
    template: '%s | 27 Creative Studio',
  },
  description: siteContent.seo.description,
  keywords: [
    '27 Creative Studio',
    'Video Production Thoothukudi',
    'Instagram Reels Agency Tuticorin',
    'Commercial Ad Films Tamil Nadu',
    'Social Media Marketing Thoothukudi',
    'Brand Growth Studio Tirunelveli',
    'Creative Agency Thoothukudi',
    'Local Business Visibility Tamil Nadu',
    'Digital Marketing Thoothukudi',
    'Reels Shoot Thoothukudi',
    'Commercial Videography Tamil Nadu',
    'Short Form Video Agency India',
  ],
  authors: [{ name: '27 Creative Studio', url: siteUrl }],
  creator: '27 Creative Studio',
  publisher: '27 Creative Studio',
  category: 'Video Production & Digital Marketing',
  formatDetection: {
    email: true,
    address: true,
    telephone: true,
  },
  generator: 'Next.js',
  applicationName: siteContent.seo.siteName,
  manifest: '/manifest.webmanifest',
  openGraph: {
    title: siteContent.seo.ogTitle,
    description: siteContent.seo.ogDescription,
    url: siteUrl,
    siteName: siteContent.seo.siteName,
    locale: 'en_IN',
    type: 'website',
    images: [
      siteContent.seo.ogImage && siteContent.seo.ogImage !== '/images/og-preview.png'
        ? {
            url: siteContent.seo.ogImage,
            alt: siteContent.seo.ogTitle,
          }
        : {
            url: '/images/og-preview.png',
            width: 2400,
            height: 1260,
            alt: siteContent.seo.ogTitle,
            type: 'image/png',
          },
    ],
  },
  twitter: {
    card: siteContent.seo.twitterCard,
    title: siteContent.seo.twitterTitle,
    description: siteContent.seo.twitterDescription,
    images: [siteContent.seo.twitterImage || siteContent.seo.ogImage || '/images/og-preview.png'],
  },
  robots: {
    index: !siteContent.seo.robots?.toLowerCase().includes('noindex'),
    follow: !siteContent.seo.robots?.toLowerCase().includes('nofollow'),
    googleBot: {
      index: !siteContent.seo.robots?.toLowerCase().includes('noindex'),
      follow: !siteContent.seo.robots?.toLowerCase().includes('nofollow'),
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  icons: {
    icon: [
      {
        url: siteContent.seo.favicon || '/favicon.ico',
        sizes: '32x32',
      },
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
      },
    ],
    apple: '/apple-icon.png',
    shortcut: siteContent.seo.favicon || '/favicon.ico',
  },
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || 'google45f4cf06452d5046',
  },
}

export const viewport: Viewport = {
  themeColor: '#0B0B0F',
  colorScheme: 'dark',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en-IN"
      className={`${displayFont.variable} ${bodyFont.variable} ${monoFont.variable} ${bebasFont.variable} ${poppinsFont.variable}`}
    >
      <body className="antialiased">
        {children}
        <CookieBanner />
        <AnalyticsTracker />
        {process.env.NODE_ENV === 'production' &&
          Boolean(process.env.VERCEL || process.env.NEXT_PUBLIC_VERCEL_ENV) && <Analytics />}
      </body>
    </html>
  )
}
