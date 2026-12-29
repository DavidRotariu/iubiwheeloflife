import type { Metadata, Viewport } from 'next';
import { Caveat, Figtree, Fraunces } from 'next/font/google';
import { Keyboard } from '@/components/Keyboard';
import { THEME_SCRIPT } from '@/lib/theme';
import './globals.css';

const fraunces = Fraunces({ subsets: ['latin', 'latin-ext'], axes: ['SOFT', 'WONK'], variable: '--font-fraunces' });
const caveat = Caveat({ subsets: ['latin', 'latin-ext'], weight: '700', variable: '--font-caveat' });
const figtree = Figtree({ subsets: ['latin', 'latin-ext'], variable: '--font-figtree' });

export const metadata: Metadata = {
  title: { default: 'Our Wheel', template: '%s · Our Wheel' },
  description: 'A weekly look at how we are doing.',
  applicationName: 'Our Wheel',
  appleWebApp: {
    capable: true,
    title: 'Our Wheel',
    statusBarStyle: 'default',
    // iPhone 17 and 18 Pro. Without these, opening the app in dark mode starts with a white screen.
    startupImage: ['light', 'dark'].map((theme) => ({
      url: `/start-${theme}.png`,
      media: `(device-width: 402px) and (device-height: 874px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait) and (prefers-color-scheme: ${theme})`,
    })),
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', colorScheme: 'light dark' };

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
        <Keyboard />
      </body>
    </html>
  );
}
