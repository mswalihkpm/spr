'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import OptimizedImage from '@/components/ui/OptimizedImage';
import { Megaphone, Search, Trophy, Layers, GraduationCap } from 'lucide-react';
import MobileHeaderMenu from '@/components/layout/MobileHeaderMenu';

interface PublicHeaderProps {
  className?: string;
}

export default function PublicHeader({ className = '' }: PublicHeaderProps) {
  const [scrolled, setScrolled] = useState(false);
  const [currentStudent, setCurrentStudent] = useState<any | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    fetch('/api/student/auth/me?lite=1', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.student) setCurrentStudent(data.student);
      })
      .catch(() => {});
  }, []);

  return (
    <header
      className={`sticky top-0 z-40 transition-all duration-300 backdrop-blur-md border-b print:hidden pt-[max(0.6rem,env(safe-area-inset-top))] ${
        scrolled
          ? 'py-2 sm:py-2.5 bg-white/95 dark:bg-[#061830]/90 border-slate-200/90 dark:border-amber-300/20 shadow-sm dark:shadow-xl dark:shadow-black/30'
          : 'py-2.5 sm:py-3 bg-white/85 dark:bg-[#061830]/80 border-slate-200/70 dark:border-white/10 shadow-xs'
      } ${className}`}
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
        {/* Logo & Branding (Matches Homepage on both Desktop and Mobile) */}
        <Link href="/" className="flex items-center space-x-2.5 sm:space-x-3 group shrink-0">
          <div className="w-9 h-9 sm:w-11 sm:h-11 flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105">
            <OptimizedImage
              src="/logo.png"
              alt="School of Excellence"
              width={44}
              height={44}
              className="w-full h-full object-contain drop-shadow-xs"
              priority
            />
          </div>
          <div>
            {/* Desktop Branding */}
            <div className="hidden sm:block">
              <h1 className="text-base sm:text-lg font-black tracking-tight text-slate-900 dark:text-white leading-tight">
                MADIN SCHOOL OF EXCELLENCE
              </h1>
              <div className="text-[11px] font-bold text-blue-600 dark:text-amber-300 tracking-wider uppercase flex items-center space-x-1.5 mt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse" />
                <span>SPR Evaluation Platform</span>
              </div>
            </div>

            {/* Clean Mobile Branding: EXCELLENCE */}
            <div className="sm:hidden flex flex-col">
              <div className="text-[11px] font-black tracking-tight text-slate-900 dark:text-white uppercase leading-none">
                EXCELLENCE
              </div>
              <div className="mt-1 inline-flex items-center px-1.5 py-0.2 rounded-full bg-blue-600 text-white shadow-2xs">
                <span className="text-[8.5px] font-black tracking-widest uppercase">SPR PLATFORM</span>
              </div>
            </div>
          </div>
        </Link>

        {/* Action Icons (Matches Homepage) */}
        <div className="flex items-center space-x-2 shrink-0">
          <Link
            href="/updates"
            className="hidden sm:flex w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-white dark:bg-[#0B2647]/50 hover:bg-amber-50 dark:hover:bg-[#133A68]/80 text-amber-600 dark:text-amber-300 items-center justify-center transition-all duration-200 hover:scale-110 active:scale-95 shadow-xs border border-slate-200 dark:border-white/15 btn-interactive"
            title="Official News & Announcements"
            aria-label="Updates"
          >
            <Megaphone className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </Link>
          <Link
            href="/#search-section"
            className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-white/90 dark:bg-[#0B2647]/50 hover:bg-blue-50 dark:hover:bg-[#133A68]/80 text-slate-700 dark:text-sky-100 hover:text-blue-600 dark:hover:text-amber-300 flex items-center justify-center transition-all duration-200 hover:scale-110 active:scale-95 shadow-xs border border-slate-200 dark:border-white/15 btn-interactive"
            title="Search Students & Programs"
            aria-label="Search"
          >
            <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </Link>
          <Link
            href="/leaderboard"
            className="hidden sm:flex w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-white dark:bg-[#0B2647]/50 hover:bg-amber-50 dark:hover:bg-[#133A68]/80 text-amber-600 dark:text-amber-300 items-center justify-center transition-all duration-200 hover:scale-110 active:scale-95 shadow-xs border border-slate-200 dark:border-white/15 btn-interactive"
            title="Open Full Standings"
            aria-label="Leaderboard"
          >
            <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </Link>
          <Link
            href="/categories"
            className="hidden sm:flex w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-white dark:bg-[#0B2647]/50 hover:bg-indigo-50 dark:hover:bg-[#133A68]/80 text-indigo-600 dark:text-sky-300 items-center justify-center transition-all duration-200 hover:scale-110 active:scale-95 shadow-xs border border-slate-200 dark:border-white/15 btn-interactive"
            title="Evaluation Categories & Wings"
            aria-label="Categories"
          >
            <Layers className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </Link>
          <Link
            href={currentStudent ? '/student/dashboard' : '/student/login'}
            className="hidden sm:flex w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-white dark:bg-[#0B2647]/50 hover:bg-emerald-50 dark:hover:bg-[#133A68]/80 text-emerald-600 dark:text-emerald-300 items-center justify-center transition-all duration-200 hover:scale-110 active:scale-95 shadow-xs border border-slate-200 dark:border-white/15 btn-interactive"
            title={
              currentStudent
                ? `My Student Dashboard (${currentStudent.fullName || currentStudent.sprStudentId})`
                : 'Student Portal (Earnings & Wallet)'
            }
            aria-label={currentStudent ? 'My Student Dashboard' : 'Student Portal'}
          >
            <GraduationCap className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </Link>
          <MobileHeaderMenu buttonClassName="dark:sm:!bg-[#0B2647]/50 dark:sm:hover:!bg-[#133A68]/80 dark:sm:!border dark:sm:!border-white/15 dark:sm:!text-white dark:sm:[&_svg]:!text-white sm:backdrop-blur-sm" />
        </div>
      </div>
    </header>
  );
}
