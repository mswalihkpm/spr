import type { Metadata } from 'next';
import React from 'react';

export const metadata: Metadata = {
  title: "MUTHA'ALLIM KERALA | Ma'din Academy",
  description:
    "Official Student Identity Verification portal for Ma'din Academy.",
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
  return <div className="min-h-screen bg-white text-[#1e293b]">{children}</div>;
}
