import type {Metadata} from 'next';
import { Geist } from 'next/font/google';
import './globals.css';
import { AppRouterCacheProvider } from '@mui/material-nextjs/v15-appRouter';
import { Providers } from '@/components/layout/providers'; // Import the new Providers component
import { SITE_URL } from '@/lib/site';

const geist = Geist({ subsets: ['latin'], variable: '--font-geist', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'SHEiQpro - Safety, Health & Environment',
  description: 'Comprehensive SHE management platform by SHEiQpro',
  icons: {
    icon: [
      { url: '/favicon.ico', type: 'image/x-icon', sizes: '16x16 32x32 48x48 128x128' },
      { url: '/sheiqpro-logo.png?v=official-2', type: 'image/png', sizes: '1280x1280' },
    ],
    apple: '/sheiqpro-logo.png?v=official-2',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={geist.variable} suppressHydrationWarning>
      <body className="font-body antialiased">
        {/* Tailwind v3 emits an unlayered reset; a named MUI layer loses to it. */}
        <AppRouterCacheProvider options={{ enableCssLayer: false }}>
        <Providers>
          {children}
        </Providers>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}
