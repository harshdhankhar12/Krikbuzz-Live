import type { Metadata, Viewport } from 'next';
import { JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const jakarta = Plus_Jakarta_Sans({
  variable: '--font-jakarta',
  subsets: ['latin'],
});

const jetbrainsMono = JetBrains_Mono({
  variable: '--font-jetbrains',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'Krikbuzz Live · Real-Time Cricket Match Centre',
  description: 'Sub-second live cricket scoreboard, ball-by-ball AI commentary, over predictions, and grounded match Q&A.',
  manifest: '/manifest.json',
};

export const viewport: Viewport = {
  themeColor: '#f6f8fa',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${jakarta.variable} ${jetbrainsMono.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="min-h-full bg-background text-foreground flex flex-col selection:bg-primary/20" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
