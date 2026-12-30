'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  QrCode,
  ShieldCheck,
  X,
} from 'lucide-react';
import FastQrScanner from '@/components/ui/FastQrScanner';

function extractAndValidateToken(raw: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  let value = raw.trim();

  if (value.startsWith('SPR:ID:')) {
    value = value.slice('SPR:ID:'.length).trim();
  } else {
    const urlMatch = value.match(/\/qr\/([a-zA-Z0-9_-]+)/);
    if (urlMatch && urlMatch[1]) {
      value = urlMatch[1].trim();
    }
  }

  if (!/^[a-zA-Z0-9_-]{12,128}$/.test(value)) {
    return null;
  }

  return value;
}

export default function StudentQrScannerPortal() {
  const router = useRouter();
  const [scannerOpen, setScannerOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [navigating, setNavigating] = useState(false);

  const handleScanResult = (decodedText: string) => {
    setErrorMessage('');
    const token = extractAndValidateToken(decodedText);
    if (!token) {
      setScannerOpen(false);
      setErrorMessage(
        'This QR code is not a valid student ID card. Please scan an official student ID card QR code.'
      );
      return;
    }

    setNavigating(true);
    setScannerOpen(false);
    router.push(`/qr/${encodeURIComponent(token)}`);
  };

  return (
    <section className="max-w-[1280px] mx-auto px-4 sm:px-8 py-10 sm:py-14">
      {/* Main Scanner Panel in the Content Zone */}
      <div className="bg-[#EDF5FA] border border-[#0082C8]/15 border-t-[4px] border-t-[#0082C8] rounded-xl shadow-[0_14px_40px_rgba(0,130,200,0.08)] overflow-hidden">
        <div className="p-6 sm:p-10 lg:p-12">
          <div className="max-w-2xl mx-auto text-center">
            <p className="text-[11px] font-bold tracking-[0.24em] uppercase text-[#0082C8]">
              MUTHA&apos;ALLIM KERALA
            </p>
            <h1 className="mt-2 text-2xl sm:text-4xl font-semibold text-slate-900 tracking-tight">
              Student Identity Verification
            </h1>
            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
              Scan any student ID card QR code to view official basic student
              details. Supports both newly issued URL cards and previously
              printed student ID cards.
            </p>

            {errorMessage && (
              <div className="mt-6 p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-start gap-2.5 text-left">
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="font-medium">{errorMessage}</p>
                </div>
              </div>
            )}

            {!scannerOpen ? (
              <div className="mt-8">
                <button
                  type="button"
                  disabled={navigating}
                  onClick={() => {
                    setErrorMessage('');
                    setScannerOpen(true);
                  }}
                  className="inline-flex items-center justify-center gap-2.5 px-8 py-4 bg-[#0082C8] hover:bg-[#006da8] text-white text-base font-semibold rounded-md transition-colors shadow-md cursor-pointer disabled:opacity-60"
                >
                  <Camera className="w-5 h-5" />
                  <span>
                    {navigating ? 'Opening Student Card...' : 'Scan Student Card'}
                  </span>
                </button>
              </div>
            ) : (
              <div className="mt-8 max-w-md mx-auto bg-white border border-slate-200 rounded-xl shadow-lg p-4 sm:p-5 text-left">
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <QrCode className="w-4 h-4 text-[#0082C8]" />
                    <span className="text-sm font-semibold text-slate-900">
                      Align Student QR Code
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScannerOpen(false)}
                    className="p-1.5 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                    aria-label="Close scanner"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <FastQrScanner
                  active={scannerOpen}
                  onScan={handleScanResult}
                  verifying={navigating}
                  verifyingLabel="Loading verified student profile..."
                  hintText="Hold the student ID card QR code steady in front of the camera or upload a photo of the QR."
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Three Clean Editorial Feature Cards echoing reference layout */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-8">
        <InfoCard
          icon={<ShieldCheck className="w-6 h-6 text-[#0082C8]" />}
          title="Instant Verification"
          subtitle="Verify student identity directly from official institutional records without requiring login."
        />
        <InfoCard
          icon={<QrCode className="w-6 h-6 text-[#0082C8]" />}
          title="All Card Formats"
          subtitle="Works seamlessly with newly issued URL QR cards and previously printed SPR ID cards."
        />
        <InfoCard
          icon={<CheckCircle2 className="w-6 h-6 text-[#0082C8]" />}
          title="Privacy First"
          subtitle="Displays only essential public student identity details and current verification status."
        />
      </div>
    </section>
  );
}

function InfoCard({
  icon,
  title,
  subtitle,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="bg-white border border-slate-200 border-b-[3px] border-b-[#0082C8] rounded-lg p-6 shadow-[0_6px_20px_rgba(0,0,0,0.04)] flex items-start gap-4">
      <div className="w-11 h-11 rounded-md bg-[#EDF5FA] flex items-center justify-center shrink-0">
        {icon}
      </div>
      <div>
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        <p className="mt-1 text-sm text-slate-600 leading-relaxed">{subtitle}</p>
      </div>
    </div>
  );
}
