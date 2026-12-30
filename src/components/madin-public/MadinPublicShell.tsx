'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronUp, Menu, X } from 'lucide-react';

interface MadinPublicShellProps {
  children: React.ReactNode;
  activeNav?: 'students' | 'none';
}

const MADIN_HOME = 'https://madin.edu.in/';

const FOOTER_COLUMNS: {
  heading: string;
  links: { label: string; href: string }[];
}[] = [
  {
    heading: 'About',
    links: [
      { label: 'About', href: MADIN_HOME },
      { label: 'Our History', href: 'https://madin.edu.in/our-history/' },
    ],
  },
  {
    heading: 'Updates',
    links: [
      { label: 'News', href: MADIN_HOME },
      { label: 'Malayalam', href: MADIN_HOME },
      { label: 'Updates', href: MADIN_HOME },
      { label: 'Media Coverages', href: MADIN_HOME },
      { label: 'Student Stories', href: MADIN_HOME },
    ],
  },
  {
    heading: 'For You',
    links: [
      { label: 'Learn Online', href: MADIN_HOME },
      { label: "Ma'din Family", href: MADIN_HOME },
      { label: 'Location Maps', href: MADIN_HOME },
      { label: "Give Ma'din", href: 'https://madin.edu.in/give/' },
    ],
  },
  {
    heading: 'Media',
    links: [
      { label: 'Downloads', href: MADIN_HOME },
      { label: 'Social Official', href: MADIN_HOME },
      { label: 'Prayer Times', href: MADIN_HOME },
      { label: 'Archives', href: MADIN_HOME },
    ],
  },
  {
    heading: "In Ma'din",
    links: [
      { label: 'Student Portal', href: MADIN_HOME },
      { label: 'Staffs', href: MADIN_HOME },
      { label: 'Alumni Network', href: MADIN_HOME },
      { label: 'Well Wishers', href: MADIN_HOME },
    ],
  },
  {
    heading: "The Ma'din",
    links: [
      { label: "Global Ma'din", href: MADIN_HOME },
      { label: 'Research', href: MADIN_HOME },
      { label: 'Innovation', href: MADIN_HOME },
      { label: 'Academics', href: 'https://madin.edu.in/academic-endeavors/' },
      { label: 'Philanthropy', href: MADIN_HOME },
      { label: 'The Spiritual', href: MADIN_HOME },
      { label: 'Privacy Policy', href: MADIN_HOME },
    ],
  },
];

export default function MadinPublicShell({
  children,
  activeNav = 'students',
}: MadinPublicShellProps) {
  const [aboutOpen, setAboutOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileAboutOpen, setMobileAboutOpen] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const aboutRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (aboutRef.current && !aboutRef.current.contains(e.target as Node)) {
        setAboutOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAboutOpen(false);
        setMobileMenuOpen(false);
      }
    };
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 180);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  const navLinkClass =
    'text-[15px] font-normal text-[#1e293b] hover:text-[#0082C8] transition-colors whitespace-nowrap';

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#1e293b] font-sans">
      {/* ================= HEADER ================= */}
      <header className="sticky top-0 z-50 w-full bg-white border-b border-slate-100 shadow-[0_1px_6px_rgba(0,0,0,0.04)]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-8 h-[76px] sm:h-[82px] flex items-center justify-between gap-4">
          {/* Left: Clear Ma'din Academy Logo */}
          <a
            href={MADIN_HOME}
            className="flex items-center shrink-0 focus:outline-none"
            aria-label="Ma'din Academy Home"
          >
            <img
              src="/madin-academy-header-logo.png"
              alt="Ma'din Academy — Testimony of Triumph"
              className="h-10 sm:h-12 w-auto object-contain"
            />
          </a>

          {/* Right: Desktop Navigation */}
          <nav
            className="hidden md:flex items-center gap-6 lg:gap-8"
            aria-label="Primary navigation"
          >
            <a href={MADIN_HOME} className={navLinkClass}>
              Home
            </a>

            {/* About Dropdown matching exact reference */}
            <div
              ref={aboutRef}
              className="relative"
              onMouseEnter={() => setAboutOpen(true)}
              onMouseLeave={() => setAboutOpen(false)}
            >
              <button
                type="button"
                onClick={() => setAboutOpen((prev) => !prev)}
                aria-expanded={aboutOpen}
                aria-haspopup="menu"
                className={`flex items-center gap-1 text-[15px] transition-colors whitespace-nowrap cursor-pointer ${
                  aboutOpen
                    ? 'text-[#0082C8]'
                    : 'text-[#1e293b] hover:text-[#0082C8]'
                }`}
              >
                <span>About</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-150 ${
                    aboutOpen ? 'rotate-180 text-[#0082C8]' : ''
                  }`}
                />
              </button>

              {aboutOpen && (
                <div className="absolute left-1/2 -translate-x-1/2 top-full pt-3 z-50">
                  <div
                    role="menu"
                    className="w-[235px] bg-white border border-slate-100 border-t-[3px] border-t-[#0082C8] shadow-[0_12px_32px_rgba(0,0,0,0.12)]"
                  >
                    <a
                      href="https://madin.edu.in/our-history/"
                      role="menuitem"
                      className="block px-6 py-4 text-[15px] text-[#1e293b] hover:text-[#0082C8] hover:bg-slate-50 transition-colors border-b border-slate-100"
                    >
                      Our History
                    </a>
                    <a
                      href="https://madin.edu.in/academic-endeavors/"
                      role="menuitem"
                      className="block px-6 py-4 text-[15px] text-[#1e293b] hover:text-[#0082C8] hover:bg-slate-50 transition-colors"
                    >
                      Academic Endeavors
                    </a>
                  </div>
                </div>
              )}
            </div>

            <a href="https://madin.edu.in/institutions/" className={navLinkClass}>
              Institutions
            </a>
            <a href="https://madin.edu.in/admission/" className={navLinkClass}>
              Admission
            </a>
            <a href="https://madin.edu.in/give/" className={navLinkClass}>
              Give
            </a>
            <a href="https://madin.edu.in/contact/" className={navLinkClass}>
              Contact Us
            </a>
            <Link
              href="/qr"
              className={`text-[15px] transition-colors whitespace-nowrap ${
                activeNav === 'students'
                  ? 'text-[#0082C8] font-medium'
                  : 'text-[#1e293b] hover:text-[#0082C8]'
              }`}
            >
              Students
            </Link>
          </nav>

          {/* Mobile Hamburger Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden p-2 text-slate-700 hover:text-[#0082C8] rounded-md"
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-100 bg-white shadow-lg">
            <div className="px-4 py-3 flex flex-col divide-y divide-slate-100">
              <a
                href={MADIN_HOME}
                className="py-3 text-[15px] text-[#1e293b] hover:text-[#0082C8]"
              >
                Home
              </a>

              <div>
                <button
                  type="button"
                  onClick={() => setMobileAboutOpen((prev) => !prev)}
                  className="w-full py-3 flex items-center justify-between text-[15px] text-[#1e293b] hover:text-[#0082C8]"
                >
                  <span>About</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${
                      mobileAboutOpen ? 'rotate-180 text-[#0082C8]' : ''
                    }`}
                  />
                </button>
                {mobileAboutOpen && (
                  <div className="ml-2 mb-2 bg-slate-50 border-l-[3px] border-[#0082C8]">
                    <a
                      href="https://madin.edu.in/our-history/"
                      className="block px-4 py-3 text-[14px] text-[#1e293b] hover:text-[#0082C8] border-b border-slate-200/70"
                    >
                      Our History
                    </a>
                    <a
                      href="https://madin.edu.in/academic-endeavors/"
                      className="block px-4 py-3 text-[14px] text-[#1e293b] hover:text-[#0082C8]"
                    >
                      Academic Endeavors
                    </a>
                  </div>
                )}
              </div>

              <a
                href="https://madin.edu.in/institutions/"
                className="py-3 text-[15px] text-[#1e293b] hover:text-[#0082C8]"
              >
                Institutions
              </a>
              <a
                href="https://madin.edu.in/admission/"
                className="py-3 text-[15px] text-[#1e293b] hover:text-[#0082C8]"
              >
                Admission
              </a>
              <a
                href="https://madin.edu.in/give/"
                className="py-3 text-[15px] text-[#1e293b] hover:text-[#0082C8]"
              >
                Give
              </a>
              <a
                href="https://madin.edu.in/contact/"
                className="py-3 text-[15px] text-[#1e293b] hover:text-[#0082C8]"
              >
                Contact Us
              </a>
              <Link
                href="/qr"
                onClick={() => setMobileMenuOpen(false)}
                className={`py-3 text-[15px] ${
                  activeNav === 'students'
                    ? 'text-[#0082C8] font-medium'
                    : 'text-[#1e293b] hover:text-[#0082C8]'
                }`}
              >
                Students
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* ================= MAIN CONTENT (RECTANGLE AREA) ================= */}
      <main className="flex-1 w-full bg-white">{children}</main>

      {/* ================= FOOTER ================= */}
      <footer className="w-full bg-white text-[#1e293b] mt-auto">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-8 pt-12 sm:pt-16 pb-8">
          {/* Top Row: Logo + Newsletter CTA */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-9">
            <a
              href={MADIN_HOME}
              className="inline-flex items-center shrink-0"
              aria-label="Ma'din Academy Home"
            >
              <img
                src="/madin-academy-header-logo.png"
                alt="Ma'din Academy — Testimony of Triumph"
                className="h-12 sm:h-14 w-auto object-contain"
              />
            </a>

            <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6">
              <p className="text-[16px] sm:text-[18px] text-[#1e293b] font-normal">
                Get Ma&apos;din News Delivered To Your Inbox
              </p>
              <a
                href={MADIN_HOME}
                className="inline-flex items-center justify-center px-8 py-3.5 bg-[#0082C8] hover:bg-[#006da8] text-white text-[14px] font-semibold transition-colors whitespace-nowrap"
              >
                Subscribe for Emails
              </a>
            </div>
          </div>

          <hr className="border-t border-[#0082C8]/65" />

          {/* Middle Row: 6 Link Columns */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-6 gap-y-8 py-12">
            {FOOTER_COLUMNS.map((col) => (
              <div key={col.heading}>
                <h3 className="text-[17px] font-normal text-[#0082C8] mb-3.5">
                  {col.heading}
                </h3>
                <ul className="space-y-2">
                  {col.links.map((item) => (
                    <li key={item.label}>
                      <a
                        href={item.href}
                        className="text-[14px] text-[#1f2937] hover:text-[#0082C8] transition-colors leading-relaxed"
                      >
                        {item.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <hr className="border-t border-[#0082C8]/65" />

          {/* Contact Row: 4 Columns */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-6 py-9">
            <div>
              <a
                href={MADIN_HOME}
                className="block text-[17px] font-normal text-[#0082C8] hover:underline mb-1"
              >
                +91 9072 310 111
              </a>
              <a
                href={MADIN_HOME}
                className="block text-[14px] text-[#0082C8]/90 hover:text-[#0082C8]"
              >
                info@madin.edu.in
              </a>
            </div>

            <div>
              <a
                href={MADIN_HOME}
                className="block text-[17px] font-normal text-[#0082C8] hover:underline mb-1"
              >
                Administrative Office
              </a>
              <a
                href={MADIN_HOME}
                className="block text-[14px] text-[#0082C8]/90 hover:text-[#0082C8] leading-relaxed"
              >
                Swalath Nagar, Melmuri, Malappuram, Kerala
              </a>
            </div>

            <div>
              <a
                href={MADIN_HOME}
                className="block text-[17px] font-normal text-[#0082C8] hover:underline mb-1"
              >
                Chairman Office
              </a>
              <a
                href={MADIN_HOME}
                className="block text-[14px] text-[#0082C8]/90 hover:text-[#0082C8]"
              >
                chairman@madin.edu.in
              </a>
            </div>

            <div>
              <a
                href={MADIN_HOME}
                className="block text-[17px] font-normal text-[#0082C8] hover:underline mb-1"
              >
                Public Relation
              </a>
              <a
                href={MADIN_HOME}
                className="block text-[14px] text-[#0082C8]/90 hover:text-[#0082C8]"
              >
                media@madin.edu.in
              </a>
            </div>
          </div>

          <hr className="border-t border-[#0082C8]/65" />

          {/* Bottom Bar: Copyright & Social Icons */}
          <div className="pt-7 flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="text-[13px] text-[#334155]">
              © All rights reserved. 1997 - 2026
            </p>

            <div className="flex items-center gap-5" aria-label="Social media links">
              {/* Facebook */}
              <a
                href={MADIN_HOME}
                aria-label="Facebook"
                className="text-[#1e3a8a] hover:opacity-80 transition-opacity"
              >
                <svg viewBox="0 0 24 24" className="w-[18px] h-[18px] fill-current">
                  <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
                </svg>
              </a>

              {/* X */}
              <a
                href={MADIN_HOME}
                aria-label="X"
                className="text-[#0f172a] hover:opacity-80 transition-opacity"
              >
                <svg viewBox="0 0 24 24" className="w-[17px] h-[17px] fill-current">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
              </a>

              {/* YouTube */}
              <a
                href={MADIN_HOME}
                aria-label="YouTube"
                className="text-[#dc2626] hover:opacity-80 transition-opacity"
              >
                <svg viewBox="0 0 24 24" className="w-[20px] h-[20px] fill-current">
                  <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                </svg>
              </a>

              {/* Instagram */}
              <a
                href={MADIN_HOME}
                aria-label="Instagram"
                className="text-[#d62976] hover:opacity-80 transition-opacity"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="w-[18px] h-[18px]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                </svg>
              </a>

              {/* LinkedIn */}
              <a
                href={MADIN_HOME}
                aria-label="LinkedIn"
                className="text-[#0A66C2] hover:opacity-80 transition-opacity"
              >
                <svg viewBox="0 0 24 24" className="w-[18px] h-[18px] fill-current">
                  <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
                </svg>
              </a>

              {/* WhatsApp */}
              <a
                href={MADIN_HOME}
                aria-label="WhatsApp"
                className="text-[#25D366] hover:opacity-80 transition-opacity"
              >
                <svg viewBox="0 0 24 24" className="w-[18px] h-[18px] fill-current">
                  <path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2m.01 1.67c2.2 0 4.26.86 5.82 2.42a8.225 8.225 0 0 1 2.41 5.83c0 4.54-3.7 8.23-8.24 8.23-1.48 0-2.93-.39-4.19-1.15l-.3-.17-3.12.82.83-3.04-.2-.32a8.188 8.188 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24m4.52 11.7c-.25-.13-1.47-.72-1.7-.81-.23-.08-.39-.13-.56.13-.17.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.12-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.13-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.13.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.22-.16-.47-.28z" />
                </svg>
              </a>
            </div>
          </div>
        </div>
      </footer>

      {/* Back to top button matching reference */}
      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Scroll to top"
          className="fixed bottom-5 right-5 z-40 w-10 h-10 bg-[#4A4A4A] hover:bg-[#2F2F2F] text-white shadow-lg flex items-center justify-center transition-colors cursor-pointer"
        >
          <ChevronUp className="w-5 h-5" />
        </button>
      )}
    </div>
  );
}
