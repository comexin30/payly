import type { Metadata } from 'next';
import { Cormorant_Garamond, Manrope } from 'next/font/google';
import './globals.css';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { PromoBanner } from '@/components/PromoBanner';
import { ScrollToTop } from '@/components/ScrollToTop';
import { getActivePublicPromo } from '@/lib/coupons';
import { getSettings } from '@/lib/settings';
import { AnalyticsTracker } from '@/components/AnalyticsTracker';
import { Suspense } from 'react';
import { headers } from 'next/headers';
import { getSiteUrl } from '@/lib/siteUrl';
import { serializeJsonLd } from '@/lib/jsonLd';

const sans = Manrope({
  subsets: ['latin'],
  variable: '--font-sans',
  weight: ['400', '500', '600', '700', '800'],
});

const display = Cormorant_Garamond({
  subsets: ['latin'],
  variable: '--font-display',
  weight: ['500', '600', '700'],
  style: ['normal', 'italic'],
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
      'Order app subscriptions in EGP, pay manually via InstaPay or Telda, and track verification and fulfillment.',
    icons: {
      icon: [{ url: '/payly-favicon.png', type: 'image/png' }],
      shortcut: '/payly-favicon.png',
      apple: '/payly-favicon.png',
    },
    alternates: { canonical: siteUrl },
    openGraph: {
      title: settings.brand_name,
      description: settings.tagline,
      type: 'website',
      locale: 'en_EG',
      url: siteUrl,
      siteName: settings.brand_name,
      images: settings.logo_url ? [{ url: settings.logo_url }] : undefined,
    },
    twitter: {
      card: 'summary',
      title: settings.brand_name,
      description: settings.tagline,
      images: settings.logo_url ? [settings.logo_url] : undefined,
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
    ...(settings.logo_url ? { logo: settings.logo_url } : {}),
    ...(settings.support_email ? { email: settings.support_email } : {}),
  };
  return (
    <script nonce={nonce} type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
  );
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [settings, promo, headerStore] = await Promise.all([getSettings(), getActivePublicPromo(), headers()]);
  const nonce = headerStore.get('x-nonce') ?? undefined;

  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${sans.variable} ${display.variable}`}>
      <body className="min-h-screen bg-paper font-sans text-ink antialiased">
        <OrganizationJsonLd settings={settings} nonce={nonce} />
        <Suspense fallback={null}><AnalyticsTracker /></Suspense>
        <ScrollToTop />
        <a href="#main-content" className="skip-link">Skip to content</a>
        <div className="relative isolate flex min-h-screen flex-col overflow-x-clip">
          <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[580px] bg-brand-mesh opacity-90" />
          <div className="pointer-events-none absolute -left-28 top-40 -z-10 h-72 w-72 rounded-full bg-[#b89aff]/[0.18] blur-3xl" />
          <div className="pointer-events-none absolute right-[-90px] top-28 -z-10 h-80 w-80 rounded-full bg-[#87d8ff]/[0.15] blur-3xl" />
          <div className="pointer-events-none absolute bottom-10 left-1/3 -z-10 h-72 w-72 rounded-full bg-[#ffc4e6]/[0.12] blur-3xl" />
          {promo && <PromoBanner promo={promo} />}
          <Navbar brandName={settings.brand_name} />
          <main id="main-content" className="flex-1" tabIndex={-1}>{children}</main>
          <Footer settings={settings} />
        </div>
      </body>
    </html>
  );
}
