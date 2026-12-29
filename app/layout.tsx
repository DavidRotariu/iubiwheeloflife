import type { Metadata, Viewport } from 'next';
import { Caveat, Figtree, Fraunces } from 'next/font/google';
import { THEME_SCRIPT } from '@/lib/theme';
import './globals.css';

const fraunces = Fraunces({ subsets: ['latin', 'latin-ext'], axes: ['SOFT', 'WONK'], variable: '--font-fraunces' });
const caveat = Caveat({ subsets: ['latin', 'latin-ext'], weight: '700', variable: '--font-caveat' });
const figtree = Figtree({ subsets: ['latin', 'latin-ext'], variable: '--font-figtree' });

export const metadata: Metadata = {
  title: { default: 'Our Wheel', template: '%s · Our Wheel' },
  description: 'A weekly look at how we are doing.',
  applicationName: 'Our Wheel',
  appleWebApp: { capable: true, title: 'Our Wheel', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${fraunces.variable} ${caveat.variable} ${figtree.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <svg
          className="pointer-events-none fixed inset-0 -z-10 size-full"
          viewBox="0 0 1033 630"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <path fill="var(--swoosh)" d="M370 630C545 455 640 110 1033 35V385C905 425 830 520 752 630Z" />
        </svg>
        {children}
      </body>
    </html>
  );
}
