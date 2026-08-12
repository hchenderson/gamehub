import type { Metadata } from 'next';
import './globals.css';
import { cn } from '@/lib/utils';
import { Toaster } from '@/components/ui/toaster';
import { SidebarProvider } from '@/components/ui/sidebar';
import { AppLayout } from '@/components/layout/app-layout';
import { Alegreya, Belleza } from 'next/font/google';
import { WebVitals } from '@/components/operations/web-vitals';
import { NetworkStatus } from '@/components/operations/network-status';

const bodyFont = Alegreya({ subsets: ['latin'], variable: '--font-body' });
const headlineFont = Belleza({ subsets: ['latin'], weight: '400', variable: '--font-headline' });

export const metadata: Metadata = {
  title: 'BoardGame Hub',
  description: 'Track your board game plays.',
  manifest: '/manifest.json',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="theme-color" content="#46878C" />
        <link rel="apple-touch-icon" href="/icon.png" />
      </head>
      <body className={cn('min-h-screen bg-background font-body antialiased', bodyFont.variable, headlineFont.variable)} suppressHydrationWarning>
        <NetworkStatus />
        <WebVitals />
        <SidebarProvider>
          <AppLayout>{children}</AppLayout>
        </SidebarProvider>
        <Toaster />
      </body>
    </html>
  );
}
