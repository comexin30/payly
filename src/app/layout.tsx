import type { Metadata } from 'next';
import { Fraunces, IBM_Plex_Sans, IBM_Plex_Sans_Arabic } from 'next/font/google';
import './globals.css';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { PromoBanner } from '@/components/PromoBanner';
import { SuggestionPromoBanner } from '@/components/SuggestionPromoBanner';
import { ScrollToTop } from '@/components/ScrollToTop';
import { LocaleProvider } from '@/components/LocaleProvider';
import { ChatWidget } from '@/components/ChatWidget';
import { getActivePublicPromo } from '@/lib/coupons';
import { getSettings } from '@/lib/settings';
import { AnalyticsTracker } from '@/components/AnalyticsTracker';
import { Suspense } from 'react';
import { headers } from 'next/headers';
import { getSiteUrl } from '@/lib/siteUrl';
import { serializeJsonLd } from '@/lib/jsonLd';
import { getServerLocale } from '@/lib/i18n/server';

const sans = IBM_Plex_Sans({
  subsets: ['latin'],
  variable: '--font-sans',
  weight: ['400', '500', '600', '700'],
});

const display = Fraunces({
  subsets: ['latin'],
  variable: '--font-display',
  weight: ['500', '600', '700'],
  style: ['normal', 'italic'],
});

const arabic = IBM_Plex_Sans_Arabic({
  subsets: ['arabic', 'latin'],
  variable: '--font-arabic',
  weight: ['400', '500', '600', '700'],
});

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSettings();
  const siteUrl = getSiteUrl();

  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: `${settings.brand_name} — ${settings.tagline}`,
      template: `%s — ${settings.brand_name}`,
    },
    description:
      'Digital subscriptions, accounts, in-game top-ups, and gift cards priced in EGP. Pay manually via InstaPay or Telda and track fulfillment live.',
    icons: {
      icon: [
        { url: '/favicon.ico', sizes: 'any' },
        { url: '/favicon.svg', type: 'image/svg+xml' },
        { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
        { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
        { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
        { url: '/icon.png', sizes: '512x512', type: 'image/png' },
      ],
      shortcut: ['/favicon.ico'],
      apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    },
    alternates: { canonical: siteUrl },
    openGraph: {
      title: settings.brand_name,
      description: settings.tagline,
      type: 'website',
      locale: 'en_EG',
      url: siteUrl,
      siteName: settings.brand_name,
      images: settings.logo_url
        ? [{ url: settings.logo_url }]
        : [{ url: '/og-image.png', width: 1200, height: 630, alt: settings.brand_name }],
    },
    twitter: {
      card: 'summary_large_image',
      title: settings.brand_name,
      description: settings.tagline,
      images: settings.logo_url ? [settings.logo_url] : ['/og-image.png'],
    },
  };
}

function OrganizationJsonLd({ settings, nonce }: { settings: Awaited<ReturnType<typeof getSettings>>; nonce?: string }) {
  const siteUrl = getSiteUrl();
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: settings.brand_name,
    url: siteUrl,
    logo: settings.logo_url || `${siteUrl}/icon.png`,
    ...(settings.support_email ? { email: settings.support_email } : {}),
  };
  return (
    <script nonce={nonce} type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
  );
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [settings, promo, headerStore, locale] = await Promise.all([
    getSettings(),
    getActivePublicPromo(),
    headers(),
    getServerLocale(),
  ]);
  const nonce = headerStore.get('x-nonce') ?? undefined;

  return (
    <html
      lang={locale}
      dir={locale === 'ar' ? 'rtl' : 'ltr'}
      data-scroll-behavior="smooth"
      className={`${sans.variable} ${display.variable} ${arabic.variable}`}
    >
      <body className="min-h-screen bg-canvas font-sans text-ink antialiased">
        <OrganizationJsonLd settings={settings} nonce={nonce} />
        <Suspense fallback={null}><AnalyticsTracker /></Suspense>
        <ScrollToTop />
        <LocaleProvider initialLocale={locale}>
          <a href="#main-content" className="skip-link">
            {locale === 'ar' ? 'تخطى للمحتوى' : 'Skip to content'}
          </a>
          <div className="flex min-h-screen flex-col overflow-x-clip">
            {promo && <PromoBanner promo={promo} />}
            <SuggestionPromoBanner />
            <Navbar brandName={settings.brand_name} />
            <main id="main-content" className="flex-1" tabIndex={-1}>{children}</main>
            <Footer settings={settings} />
          </div>
          <ChatWidget />
        </LocaleProvider>
      </body>
    </html>
  );
}
