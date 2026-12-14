import type { Metadata, Viewport } from 'next';
import './globals.css';
import { SwRegistrar } from '@/components/SwRegistrar';

export const metadata: Metadata = {
  title: 'SpendSmart – Expense Tracker',
  description: 'Mobile-friendly AI grocery bill scanner and expense tracker',
  applicationName: 'SpendSmart',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'SpendSmart',
  },
  icons: {
    icon: [
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0f0f13',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="font-sans antialiased">
        <SwRegistrar />
        {children}
      </body>
    </html>
  );
}
