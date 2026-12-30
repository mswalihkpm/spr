'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  BadgeCheck,
  Building2,
  Calendar,
  GraduationCap,
  IdCard,
  MapPin,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
} from 'lucide-react';
import type { PublicQrLookupResult } from '@/lib/public-qr-lookup';

interface StudentQrVerificationCardProps {
  rawToken: string;
  initialResult: PublicQrLookupResult;
}

function getInitials(name: string): string {
  const parts = (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function StudentQrVerificationCard({
  rawToken,
  initialResult,
}: StudentQrVerificationCardProps) {
  const [result, setResult] = useState<PublicQrLookupResult>(initialResult);
  const [refreshing, setRefreshing] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const res = await fetch(
        `/api/public/qr/${encodeURIComponent(rawToken)}`,
        { cache: 'no-store' }
      );
      const json = await res.json();
      if (res.ok) {
        setImgFailed(false);
        setResult({ ok: true, status: 200, data: json });
      } else {
        setResult({
          ok: false,
          status: (res.status as 400 | 403 | 404 | 410 | 500) || 500,
          verificationStatus: json?.verificationStatus,
          error: json?.error || 'Unable to verify this QR code right now.',
        });
      }
    } catch {
      setResult({
        ok: false,
        status: 500,
        error: 'Network error while refreshing verification status. Please try again.',
      });
    } finally {
      setRefreshing(false);
    }
  };

  if (!result.ok) {
    const isRevoked = result.status === 410;
    const isInactive = result.status === 403;

    return (
      <section className="max-w-[1280px] mx-auto px-4 sm:px-8 py-12 sm:py-16">
        <div className="max-w-[680px] mx-auto bg-white border border-slate-200 border-t-[4px] border-t-[#0082C8] shadow-[0_14px_40px_rgba(0,0,0,0.06)] rounded-xl overflow-hidden">
          <div className="px-6 sm:px-10 py-10 text-center space-y-5">
            <div
              className={`w-16 h-16 mx-auto rounded-full flex items-center justify-center ${
                isRevoked
                  ? 'bg-rose-50 text-rose-600'
                  : isInactive
                  ? 'bg-amber-50 text-amber-600'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {isRevoked ? (
                <ShieldX className="w-8 h-8" />
              ) : isInactive ? (
                <AlertTriangle className="w-8 h-8" />
              ) : (
                <ShieldAlert className="w-8 h-8" />
              )}
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-bold tracking-[0.2em] uppercase text-[#0082C8]">
                MUTHA&apos;ALLIM KERALA
              </p>
              <h1 className="text-2xl sm:text-3xl font-semibold text-slate-900">
                {isRevoked
                  ? 'ID Card Revoked'
                  : isInactive
                  ? 'ID Card Inactive'
                  : 'Verification Failed'}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 max-w-md mx-auto pt-1">
                {result.error}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4">
              <Link
                href="/qr"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 bg-[#0082C8] hover:bg-[#006da8] text-white text-sm font-semibold rounded-md transition-colors"
              >
                <QrCode className="w-4 h-4" />
                <span>Scan Another Card</span>
              </Link>
              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 border border-slate-300 hover:border-[#0082C8] hover:text-[#0082C8] text-slate-700 text-sm font-medium rounded-md transition-colors disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                <span>{refreshing ? 'Checking...' : 'Retry'}</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const { verified, verificationStatus, institution, student } = result.data;
  const classAndDivision = [
    student.className,
    student.division ? `Division ${student.division}` : null,
  ]
    .filter(Boolean)
    .join(' • ');
  const locationText =
    student.location ||
    [student.place, student.district].filter(Boolean).join(', ') ||
    'Not specified';

  return (
    <section className="max-w-[1280px] mx-auto px-4 sm:px-8 py-10 sm:py-14">
      {/* Main Verification Panel styled to match Ma'din Academy's airy pale-blue + white cards */}
      <div className="bg-[#EDF5FA] border border-[#0082C8]/15 border-t-[4px] border-t-[#0082C8] rounded-xl shadow-[0_14px_40px_rgba(0,130,200,0.08)] overflow-hidden">
        {/* Top Identification Strip */}
        <div className="px-6 sm:px-10 py-5 bg-white border-b border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold tracking-[0.22em] uppercase text-[#0082C8]">
              MUTHA&apos;ALLIM KERALA
            </p>
            <h1 className="text-lg sm:text-xl font-semibold text-slate-900">
              Official Student Identity Verification
            </h1>
          </div>

          {verified ? (
            <div className="inline-flex items-center gap-2 self-start sm:self-auto px-4 py-2 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-semibold">
              <BadgeCheck className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>Verified Student</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 self-start sm:self-auto px-4 py-2 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-sm font-semibold">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Status: {verificationStatus}</span>
            </div>
          )}
        </div>

        {/* Body: Photo + Approved Basic Details */}
        <div className="p-6 sm:p-10">
          <div className="flex flex-col md:flex-row items-center md:items-start gap-8 lg:gap-12">
            {/* Student Photo Frame */}
            <div className="flex flex-col items-center shrink-0">
              <div className="w-44 h-52 sm:w-48 sm:h-56 rounded-xl bg-white border-4 border-white shadow-lg overflow-hidden flex items-center justify-center">
                {student.photoUrl && !imgFailed ? (
                  <img
                    src={student.photoUrl}
                    alt={student.fullName}
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#0082C8] to-[#0b3a63] flex items-center justify-center text-white text-4xl font-bold tracking-wider">
                    {getInitials(student.fullName)}
                  </div>
                )}
              </div>

              {student.sprStudentId && (
                <div className="mt-4 px-4 py-1.5 rounded-full bg-[#0b2b4a] text-white text-xs font-mono font-semibold tracking-wider shadow-sm">
                  {student.sprStudentId}
                </div>
              )}
            </div>

            {/* Student Details Grid */}
            <div className="flex-1 w-full">
              <div className="text-center md:text-left pb-6 border-b border-[#0082C8]/15">
                <h2 className="text-2xl sm:text-3xl lg:text-4xl font-semibold text-slate-900 tracking-tight leading-tight">
                  {student.fullName}
                </h2>
                <p className="mt-2 text-sm sm:text-base text-[#0082C8] font-medium">
                  {institution}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-6">
                <DetailTile
                  icon={<GraduationCap className="w-5 h-5 text-[#0082C8]" />}
                  label="Class & Division"
                  value={classAndDivision || 'Not specified'}
                />
                <DetailTile
                  icon={<Calendar className="w-5 h-5 text-[#0082C8]" />}
                  label="Academic Year"
                  value={student.academicYear || 'Not specified'}
                />
                <DetailTile
                  icon={<IdCard className="w-5 h-5 text-[#0082C8]" />}
                  label="SPR ID"
                  value={student.sprStudentId || 'Not specified'}
                  mono
                />
                <DetailTile
                  icon={<Building2 className="w-5 h-5 text-[#0082C8]" />}
                  label="School Name"
                  value={student.schoolName || institution}
                />
                <DetailTile
                  icon={<MapPin className="w-5 h-5 text-[#0082C8]" />}
                  label="Place / District"
                  value={locationText}
                />
                <DetailTile
                  icon={
                    <ShieldCheck
                      className={`w-5 h-5 ${
                        verified ? 'text-emerald-600' : 'text-amber-600'
                      }`}
                    />
                  }
                  label="Verification Status"
                  value={
                    verified
                      ? 'Verified — Active Student'
                      : verificationStatus || 'Pending'
                  }
                />
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-8">
                <Link
                  href="/qr"
                  className="inline-flex items-center justify-center gap-2 px-7 py-3 bg-[#0082C8] hover:bg-[#006da8] text-white text-sm font-semibold rounded-md transition-colors shadow-sm"
                >
                  <QrCode className="w-4 h-4" />
                  <span>Scan Another Card</span>
                </Link>

                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={refreshing}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-white hover:bg-slate-50 border border-slate-300 hover:border-[#0082C8] text-slate-700 hover:text-[#0082C8] text-sm font-medium rounded-md transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                  <span>{refreshing ? 'Refreshing...' : 'Refresh Status'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Subtle Bottom Verification Note */}
      <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 px-1">
        <p className="inline-flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-[#0082C8] shrink-0" />
          <span>Verified directly against official institutional student records.</span>
        </p>
        <p>Basic public identity details only.</p>
      </div>
    </section>
  );
}

function DetailTile({
  icon,
  label,
  value,
  mono = false,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="bg-white border border-slate-200/80 rounded-lg px-4 py-3.5 flex items-start gap-3 shadow-[0_1px_4px_rgba(0,0,0,0.03)]">
      <div className="mt-0.5 shrink-0">{icon}</div>
      <div className="min-w-0">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          {label}
        </div>
        <div
          className={`mt-0.5 text-[15px] font-medium text-slate-900 break-words ${
            mono ? 'font-mono tracking-wide' : ''
          }`}
        >
          {value}
        </div>
      </div>
    </div>
  );
}
