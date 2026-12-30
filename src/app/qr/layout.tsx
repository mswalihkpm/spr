import type { Metadata } from 'next';
import React from 'react';
import QrFaviconOverride from '@/components/madin-public/QrFaviconOverride';

export const metadata: Metadata = {
  title: "Students - Ma'din Academy",
  description:
    "Official Registered Student Identity Verification portal for Ma'din Academy.",
  icons: {
    icon: [
      { url: '/qr-favicon.png', sizes: '64x64', type: 'image/png' },
      { url: '/qr-favicon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    shortcut: '/qr-favicon.png',
    apple: '/qr-favicon-192.png',
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function PublicQrLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-white text-[#1e293b]">
      <QrFaviconOverride />
      {children}
    </div>
  );
}
