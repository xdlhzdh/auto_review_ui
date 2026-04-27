import type { Metadata } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import './globals.css'
import { Providers } from "./providers";
import { GlobalClientEffect } from './GlobalClientEffect';
import React from 'react';
import PageTransitionWrapper from "./PageTransitionWrapper";
import { NavigationPrompt } from '@/components/NavigationPrompt';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin']
})

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin']
})

export const metadata: Metadata = {
  title: 'CompanyGPT Code Review',
  description: 'Track and analyze code commits reviewed by CompanyGPT or GHC. Monitor review outcomes, confirmation status, and team collaboration metrics.',
  icons: {
    icon: [
      { url: '/favicon-xlarge.svg?v=2', sizes: '128x128', type: 'image/svg+xml' },
      { url: '/favicon-xlarge.svg?v=2', sizes: '96x96', type: 'image/svg+xml' },
      { url: '/favicon-xlarge.svg?v=2', sizes: '64x64', type: 'image/svg+xml' },
      { url: '/favicon-medium.svg?v=2', sizes: '32x32', type: 'image/svg+xml' },
      { url: '/favicon-small.svg?v=2', sizes: '16x16', type: 'image/svg+xml' },
    ],
    shortcut: '/favicon-xlarge.svg?v=2',
    apple: '/favicon-xlarge.svg?v=2',
    other: [
      {
        rel: 'icon',
        url: '/favicon-xlarge.svg?v=2',
        type: 'image/svg+xml',
        sizes: 'any'
      }
    ]
  },
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <Providers>
          <GlobalClientEffect />
          <PageTransitionWrapper>
            <NavigationPrompt />
            {children}
          </PageTransitionWrapper>
        </Providers>
      </body>
    </html>
  )
}
