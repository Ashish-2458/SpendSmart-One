import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'SpendSmart – AI Expense Tracker',
    short_name: 'SpendSmart',
    description: 'Mobile-first AI grocery bill scanner, item price tracker, and expense manager.',
    start_url: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0f0f13',
    theme_color: '#0f0f13',
    icons: [
      {
        src: '/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
    ],
    shortcuts: [
      {
        name: 'Scan a Bill',
        short_name: 'Scan',
        description: 'Open receipt camera scanner',
        url: '/?tab=scan',
      },
      {
        name: 'Quick Add Expense',
        short_name: 'Add',
        description: 'Log a quick expense',
        url: '/?tab=add',
      },
      {
        name: 'Spending Calendar',
        short_name: 'Calendar',
        description: 'View daily spending calendar',
        url: '/calendar',
      },
    ],
  };
}
