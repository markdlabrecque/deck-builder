import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import { assetPath } from '../lib/asset-path';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_BASE_PATH ? 'https://markdlabrecque.github.io' : 'http://localhost:3000'),
  title: 'Vault — Magic: The Gathering Collection',
  description: 'Explore and filter your Magic: The Gathering Arena collection.',
  openGraph: {
    title: 'Vault — Magic: The Gathering Collection',
    description: 'Your Magic collection, beautifully catalogued.',
    images: [assetPath('/og.png')],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Vault — Magic: The Gathering Collection',
    description: 'Your Magic collection, beautifully catalogued.',
    images: [assetPath('/og.png')],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
