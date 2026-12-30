import type { Metadata } from 'next';
import './globals.css';
import { boxFontVariables } from '@/lib/box-fonts';
import { cn } from '@/lib/utils';
import { Toaster } from '@/components/ui/toaster';
import { AppLayout } from '@/components/layout/app-layout';
import { Bricolage_Grotesque, Instrument_Sans } from 'next/font/google';
import { WebVitals } from '@/components/operations/web-vitals';
import { NetworkStatus } from '@/components/operations/network-status';

const bodyFont = Instrument_Sans({ subsets: ['latin'], variable: '--font-body' });
const headlineFont = Bricolage_Grotesque({ subsets: ['latin'], variable: '--font-headline' });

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
        <meta name="theme-color" content="#133023" />
        <link rel="apple-touch-icon" href="/icon.png" />
      </head>
      <body className={cn('min-h-screen bg-background font-body antialiased', bodyFont.variable, headlineFont.variable, boxFontVariables)} suppressHydrationWarning>
        <NetworkStatus />
        <WebVitals />
        <AppLayout>{children}</AppLayout>
        <Toaster />
      </body>
    </html>
  );
}
