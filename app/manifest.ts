import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Our Wheel',
    short_name: 'Our Wheel',
    description: 'A weekly look at how we are doing.',
    start_url: '/',
    display: 'standalone',
    background_color: '#faf8f6',
    theme_color: '#faf8f6',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
