'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import OptimizedImage from '@/components/ui/OptimizedImage';
import { useParams, useRouter } from 'next/navigation';
import {
  Award,
  BookOpen,
  GraduationCap,
  Trophy,
  Sparkles,
  Feather,
  Library,
  ArrowLeft,
  Printer,
  Share2,
  CheckCircle2,
  Calendar,
  Building,
  Star,
  Layers,
  FileText,
  ChevronRight,
  Percent,
  Calculator,
  Info,
  X,
  HelpCircle,
  Check,
  Sliders,
  Eye,
  ShieldCheck,
  Download,
  Settings2,
  CheckSquare,
} from 'lucide-react';
import StudentAvatar from '@/components/ui/StudentAvatar';
import VideoLoader from '@/components/ui/VideoLoader';
import PublicFooter from '@/components/layout/PublicFooter';
import MobileHeaderMenu from '@/components/layout/MobileHeaderMenu';
import BrandedShareModal from '@/components/modals/BrandedShareModal';
import { executeBrandedShare, SharePayload } from '@/lib/share-utils';
import { fetchWithDedupe } from '@/lib/client-cache';

function formatPoints(pts: number): string {
  if (pts === undefined || pts === null || isNaN(pts)) return '0';
  return Number.isInteger(pts) ? pts.toLocaleString() : pts.toFixed(2).replace(/\.?0+$/, '');
}

// Module-level memory cache for instant 0ms student dossier switching
const publicStudentDetailMemory = new Map<string, { profile: any; creativeWorks: any[]; libraryRecords: any[] }>();

export default function PublicStudentScorecardPage() {
  const params = useParams();
  const router = useRouter();
  const studentId = params?.id as string;

  const cachedData = studentId ? publicStudentDetailMemory.get(studentId) : null;
  const [profile, setProfile] = useState<any | null>(cachedData?.profile || null);
  const [creativeWorks, setCreativeWorks] = useState<any[]>(cachedData?.creativeWorks || []);
  const [libraryRecords, setLibraryRecords] = useState<any[]>(cachedData?.libraryRecords || []);
  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [loading, setLoading] = useState(!cachedData);
  const [error, setError] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [collapsedAssessments, setCollapsedAssessments] = useState<Record<string, boolean>>({});

  // Advanced A4 Print Studio Modal State
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [printPreset, setPrintPreset] = useState<'OFFICIAL' | 'COMPACT' | 'CUSTOM'>('OFFICIAL');
  const [includeBanner, setIncludeBanner] = useState(true);
  const [includeRanks, setIncludeRanks] = useState(true);
  const [includeCategorySummary, setIncludeCategorySummary] = useState(true);
  const [includeLibraryCard, setIncludeLibraryCard] = useState(true);
  const [includeItemizedRecords, setIncludeItemizedRecords] = useState(true);
  const [includePoints, setIncludePoints] = useState(true);
  const [includeSignatures, setIncludeSignatures] = useState(true);
  const [printPageMode, setPrintPageMode] = useState<'SINGLE' | 'MULTI'>('MULTI');
  const [selectedPrintCategories, setSelectedPrintCategories] = useState<Record<string, boolean>>({});

  const toggleAssessment = (key: string) => {
    setCollapsedAssessments((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  useEffect(() => {
    if (!studentId) return;

    const cached = publicStudentDetailMemory.get(studentId);
    if (cached) {
      setProfile(cached.profile);
      setCreativeWorks(cached.creativeWorks);
      setLibraryRecords(cached.libraryRecords);
      setLoading(false);
    } else {
      setLoading(true);
    }

    fetchWithDedupe<any>(`/api/public/student/${studentId}`)
      .then((data) => {
        if (data.error) {
          if (!cached) setError(data.error);
        } else {
          publicStudentDetailMemory.set(studentId, {
            profile: data.profile,
            creativeWorks: data.creativeWorks || [],
            libraryRecords: data.libraryRecords || [],
          });
          setProfile(data.profile);
          setCreativeWorks(data.creativeWorks || []);
          setLibraryRecords(data.libraryRecords || []);

          // Initialize print category checkboxes
          const cats = data.profile?.categoryBreakdown || data.profile?.categoryScores || [];
          const initialPrintCats: Record<string, boolean> = {};
          cats.forEach((c: any) => {
            initialPrintCats[c.categoryId || c.categoryCode] = true;
          });
          setSelectedPrintCategories(initialPrintCats);
        }
      })
      .catch((err) => {
        console.error(err);
        if (!cached) setError('Failed to fetch student record.');
      })
      .finally(() => setLoading(false));
  }, [studentId]);

  // Set default active category on profile load
  useEffect(() => {
    if (profile && !selectedCategoryId) {
      const cats = profile.categoryBreakdown || profile.categoryScores || [];
      const firstWithData = cats.find(
        (c: any) => (c.records && c.records.length > 0) || (c.recordsCount && c.recordsCount > 0) || c.percentage > 0
      );
      if (firstWithData) {
        setSelectedCategoryId(firstWithData.categoryId || firstWithData.categoryCode);
      } else if (cats.length > 0) {
        setSelectedCategoryId(cats[0].categoryId || cats[0].categoryCode);
      }
    }
  }, [profile, selectedCategoryId]);

  // Open print studio modal if URL contains ?print=true
  useEffect(() => {
    if (!loading && profile && typeof window !== 'undefined') {
      const isAutoPrint = new URLSearchParams(window.location.search).get('print') === 'true';
      if (isAutoPrint) {
        setPrintModalOpen(true);
      }
    }
  }, [loading, profile]);

  const handlePresetChange = (preset: 'OFFICIAL' | 'COMPACT' | 'CUSTOM') => {
    setPrintPreset(preset);
    if (preset === 'OFFICIAL') {
      setIncludeBanner(true);
      setIncludeRanks(true);
      setIncludeCategorySummary(true);
      setIncludeLibraryCard(true);
      setIncludeItemizedRecords(true);
      setIncludePoints(true);
      setIncludeSignatures(true);
      setPrintPageMode('MULTI');
      const cats = profile?.categoryBreakdown || profile?.categoryScores || [];
      const allTrue: Record<string, boolean> = {};
      cats.forEach((c: any) => {
        allTrue[c.categoryId || c.categoryCode] = true;
      });
      setSelectedPrintCategories(allTrue);
    } else if (preset === 'COMPACT') {
      setIncludeBanner(true);
      setIncludeRanks(true);
      setIncludeCategorySummary(true);
      setIncludeLibraryCard(true);
      setIncludeItemizedRecords(false);
      setIncludePoints(true);
      setIncludeSignatures(true);
      setPrintPageMode('SINGLE');
    }
  };

  const handleTriggerPrint = () => {
    setPrintModalOpen(false);
    setTimeout(() => {
      window.print();
    }, 200);
  };

  const getCategoryIcon = (code?: string) => {
    switch (code) {
      case 'TASKS':
        return CheckSquare;
      case 'ISLAMIC':
        return BookOpen;
      case 'SCHOOL':
        return GraduationCap;
      case 'QUALIFICATION':
        return Award;
      case 'CREATIVE_HUB':
        return Sparkles;
      case 'LIBRARY':
        return Library;
      case 'LITERARY':
        return Feather;
      case 'PROGRAMS':
        return Trophy;
      default:
        return Award;
    }
  };

  const getCategoryRecords = (cat: any) => {
    if (!cat) return [];
    if (cat.records && cat.records.length > 0) return cat.records;

    if (cat.categoryCode === 'ISLAMIC' || cat.categoryCode === 'SCHOOL') {
      const records = (profile?.subjectWiseRecords || []).filter(
        (r: any) => r.categoryCode === cat.categoryCode || r.categoryName === cat.categoryName
      );
      if (records.length > 0) return records;
    }

    if (cat.categoryCode === 'PROGRAMS' || cat.categoryCode === 'LITERARY') {
      const records = (profile?.programmeWiseRecords || []).filter(
        (r: any) => r.categoryCode === cat.categoryCode || r.categoryName === cat.categoryName
      );
      if (records.length > 0) return records;
    }

    if (cat.categoryCode === 'CREATIVE_HUB' && creativeWorks.length > 0) {
      return creativeWorks.map((w) => ({
        id: w.id,
        title: w.title,
        name: w.title,
        subCategoryName: w.category?.name || 'Creative Submission',
        type: 'CREATIVE',
        publicationStatus: w.publicationStatus,
        rating: w.rating,
        percentage: w.percentage,
        obtainedScore: w.score ?? w.rating ?? w.percentage ?? 20,
        basePoints: w.score ?? 20,
        multiplier: 1.0,
        earnedPoints: w.score ?? 20,
        remarks: w.description || w.remarks,
        date: w.date || w.createdAt,
        publishedDate: w.date || w.createdAt,
        publishedMediaName: w.publishedMedia?.name || w.publishedMediaName || null,
      }));
    }

    if (cat.categoryCode === 'LIBRARY' && libraryRecords.length > 0) {
      return libraryRecords.map((lib) => ({
        id: lib.id,
        name: lib.readingPeriod || 'Reading Period Milestone',
        readingPeriod: lib.readingPeriod,
        booksRead: lib.booksRead,
        pagesRead: lib.pagesRead,
        type: 'LIBRARY',
        percentage: lib.readingScore,
        readingScore: lib.readingScore,
        obtainedScore: lib.readingScore || ((lib.booksRead || 0) * 20),
        basePoints: lib.readingScore || ((lib.booksRead || 0) * 20),
        multiplier: 1.0,
        earnedPoints: lib.readingScore || ((lib.booksRead || 0) * 20),
        remarks: lib.remarks,
        date: lib.createdAt,
      }));
    }

    return [];
  };

  const formatScore = (val: any) => {
    const num = typeof val === 'number' ? val : parseFloat(val);
    return isNaN(num) ? '0.00' : num.toFixed(2);
  };

  const formatClassNumber = (val?: string) => {
    if (!val) return '';
    return val.replace(/^(class|std|standard|grade)\s*/i, '').trim();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f8fafc] dark:bg-[#080e1e] text-slate-900 dark:text-slate-100 flex items-center justify-center p-4 transition-colors duration-300">
        <VideoLoader
          size="xl"
          text="Loading Student Performance Dossier..."
          subtext="Accessing SPR Academic Records & Points Ledger"
          showProgress={true}
        />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="min-h-screen bg-[#f8fafc] dark:bg-[#080e1e] text-slate-900 dark:text-slate-100 flex items-center justify-center p-4 transition-colors duration-300">
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 max-w-md w-full text-center space-y-4 border border-slate-200 dark:border-slate-800 shadow-xl animate-zoom-up">
          <div className="w-12 h-12 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto text-xl font-bold">
            !
          </div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">Student Record Not Found</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">{error || 'The requested student record could not be located in the SPR database.'}</p>
          <Link
            href="/"
            className="inline-block px-5 py-2.5 bg-blue-600 text-white rounded-xl text-xs font-bold shadow hover:bg-blue-700 transition"
          >
            ← Return to Home
          </Link>
        </div>
      </div>
    );
  }

  const student = profile.student;
  const overallSprScore = formatScore(profile.overallScore ?? profile.overallSPR);
  const numericScore = parseFloat(overallSprScore);

  const handleShareDossier = async () => {
    if (!student) return;
    const rank = profile.overallRank ?? profile.rank ?? 1;
    const scoreVal = typeof numericScore === 'number' && !isNaN(numericScore) ? numericScore : (profile.overallScore ?? profile.overallSPR ?? 0);
    await executeBrandedShare(
      {
        template: 'dossier',
        studentId,
        studentName: student.fullName,
        className: student.grade || student.class?.name || 'Excellence',
        division: student.division || 'A',
        sprId: student.admissionNo || student.sprStudentId || student.studentId || '',
        rank: typeof rank === 'number' ? rank : parseInt(String(rank), 10) || 1,
        overallScore: typeof scoreVal === 'number' ? scoreVal : parseFloat(String(scoreVal)) || 0,
        photoUrl: student.photoUrl || student.avatarUrl || '',
      },
      {
        onFallbackModal: (p) => {
          setSharePayload(p);
          setIsShareModalOpen(p ? true : false);
        },
      }
    );
  };

  const categoriesList = profile.categoryBreakdown || profile.categoryScores || [];
  const activeCategory =
    categoriesList.find((c: any) => c.categoryId === selectedCategoryId || c.categoryCode === selectedCategoryId) ||
    categoriesList[0];
  const activeRecords = getCategoryRecords(activeCategory);
  const ActiveIcon = getCategoryIcon(activeCategory?.categoryCode);
  const activeEarned = activeCategory?.earnedPoints ?? 0;

  // Dedicated Library calculations
  const libraryCategory = categoriesList.find((c: any) => c.categoryCode === 'LIBRARY');
  const libraryEarnedPoints = libraryCategory?.earnedPoints ?? (libraryRecords.reduce((acc, r) => acc + (r.readingScore || 0), 0));
  const libraryItems = getCategoryRecords(libraryCategory);

  const isExamCategory = (code?: string) => code === 'ISLAMIC' || code === 'SCHOOL';

  return (
    <div className="min-h-screen flex flex-col bg-[#f8fafc] dark:bg-[#080e1e] text-slate-900 dark:text-slate-100 font-sans print:p-0 print:bg-white transition-colors duration-300">
      {/* Global CSS for Strict A4 Print Studio Styling */}
      <style jsx global>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: ${printPageMode === 'SINGLE' ? '4mm 5mm 4mm 5mm' : '7mm 8mm 7mm 8mm'};
          }
          *, *::before, *::after {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          html, body {
            width: 100% !important;
            height: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            background: white !important;
            color: #0f172a !important;
            overflow: visible !important;
          }
          .print\\:hidden {
            display: none !important;
          }
          .scorecard-container {
            padding: 0 !important;
            margin: 0 auto !important;
            border: none !important;
            box-shadow: none !important;
            max-width: 100% !important;
            width: 100% !important;
            display: flex !important;
            flex-direction: column !important;
            box-sizing: border-box !important;
          }
          .page-break-avoid {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }

          /* Dynamic Print Studio Classes */
          ${!includeBanner ? '.print-banner-section { display: none !important; }' : ''}
          ${!includeRanks ? '.print-ranks-section { display: none !important; }' : ''}
          ${!includeCategorySummary ? '.print-category-summary-section { display: none !important; }' : ''}
          ${!includeLibraryCard ? '.print-library-section { display: none !important; }' : ''}
          ${!includeItemizedRecords ? '.print-itemized-section { display: none !important; }' : ''}
          ${!includeSignatures ? '.print-signatures-section { display: none !important; }' : ''}
          ${!includePoints ? '.print-hide-points { display: none !important; }' : ''}
          ${printPageMode === 'SINGLE' ? `
            .scorecard-container {
              transform: scale(0.96);
              transform-origin: top center;
            }
          ` : ''}
        }
      `}</style>

      {/* Main Dossier Content Body */}
      <main className="flex-1 w-full max-w-4xl mx-auto py-3 sm:py-6 px-2.5 sm:px-6 lg:px-8 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[calc(max(env(safe-area-inset-bottom,0px),0.75rem)+4.5rem)] sm:pb-12 print:p-0">
        <div className="w-full space-y-3 sm:space-y-4 print:space-y-0 print:m-0 print:p-0">
        {/* Navigation & Action Bar (Hidden on print) */}
        <div className="flex items-center justify-between print:hidden animate-slide-down">
          <Link
            href="/"
            className="inline-flex items-center space-x-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 bg-white dark:bg-slate-900 px-3.5 py-2 min-h-touch rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs transition hover:scale-105 active:scale-95 btn-interactive cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Standings</span>
          </Link>

          <div className="flex items-center space-x-2">
            <button
              onClick={handleShareDossier}
              className="inline-flex items-center space-x-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 px-3.5 py-2 min-h-touch rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs hover:bg-slate-50 dark:hover:bg-slate-800 transition hover:scale-105 active:scale-95 btn-interactive cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share</span>
            </button>

            {/* PRINT ICON ONLY BUTTON - PC only (hidden on mobile) */}
            <button
              onClick={() => setPrintModalOpen(true)}
              title="Print Official Scorecard"
              aria-label="Print Official Scorecard"
              className="hidden sm:inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 min-h-touch min-w-touch text-white bg-blue-600 rounded-xl shadow-md hover:bg-blue-700 transition hover:scale-105 active:scale-95 btn-interactive cursor-pointer"
            >
              <Printer className="w-4 h-4 text-amber-300" />
            </button>
            <MobileHeaderMenu />
          </div>
        </div>

        {/* Official Scorecard Paper Container */}
        <div className="scorecard-container bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden p-3 sm:p-8 space-y-2.5 sm:space-y-4 print:p-0 print:border-none print:shadow-none print:space-y-1.5 print:bg-white animate-zoom-up">
          {/* Top Header Banner Card */}
          <div className="print-banner-section relative rounded-xl sm:rounded-2xl bg-gradient-to-r from-blue-700 via-blue-800 to-indigo-900 text-white overflow-hidden p-2.5 sm:p-5 flex items-center justify-between shadow-md print:p-2.5 print:rounded-xl page-break-avoid">
            <div className="relative z-10 flex items-center space-x-2 sm:space-x-3 print:space-x-2.5">
              <div className="w-7 h-7 sm:w-11 sm:h-11 rounded-lg sm:rounded-xl bg-white p-1 flex items-center justify-center shrink-0 shadow print:w-8 print:h-8 print:rounded-lg">
                <OptimizedImage
                  src="/logo.png"
                  alt="Madin School of Excellence"
                  width={38}
                  height={38}
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <div className="text-[7.5px] sm:text-[10px] font-black uppercase tracking-widest text-amber-300 print:text-[8px]">
                  Madin School of Excellence
                </div>
                <h1 className="text-[11px] sm:text-lg font-black text-white tracking-tight leading-tight print:text-xs">
                  Student Performance Rate (SPR) Scorecard
                </h1>
                <div className="text-[8px] sm:text-xs text-blue-100/90 font-medium print:text-[8.5px]">
                  Academic &amp; Co-Curricular Comprehensive Evaluation Dossier
                </div>
              </div>
            </div>

            <div className="relative z-10 text-right">
              <div className="inline-flex items-center space-x-1 px-1.5 py-0.5 sm:px-2.5 sm:py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 text-[8px] sm:text-xs font-bold print:text-[8px] print:px-1.5 print:py-0">
                <CheckCircle2 className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 text-emerald-400 print:w-2.5 print:h-2.5" />
                <span>Certified Official Record</span>
              </div>
              <div className="text-[8px] sm:text-[10px] text-blue-200 mt-0.5 font-medium print:text-[8px]">
                Academic Year: {student?.academicYear?.name || '2025-2026'}
              </div>
            </div>

            {/* Subtle Watermark Decoration */}
            <div className="absolute -right-4 -bottom-4 w-20 h-20 sm:w-28 sm:h-28 opacity-10 pointer-events-none print:w-16 print:h-16">
              <Award className="w-full h-full text-white" />
            </div>
          </div>

          {/* Student Profile Overview Card */}
          <div className="print-banner-section bg-slate-50 dark:bg-slate-800/60 rounded-xl sm:rounded-2xl p-2.5 sm:p-5 border border-slate-200 dark:border-slate-700/80 flex flex-col sm:flex-row items-center sm:items-start space-y-2 sm:space-y-0 sm:space-x-4 print:p-2.5 print:rounded-xl print:space-x-3 page-break-avoid">
            <StudentAvatar
              photoUrl={student?.photoUrl}
              name={student?.fullName || 'Student'}
              size="xl"
              studentId={student?.sprStudentId || student?.studentId || studentId}
              className="w-12 h-12 sm:w-20 sm:h-20 print:w-12 print:h-12 shrink-0"
            />

            <div className="flex-1 text-center sm:text-left space-y-0.5 sm:space-y-1">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1 sm:gap-1.5">
                <span className="px-1.5 py-0.5 rounded-md bg-blue-100 dark:bg-blue-950/70 text-blue-950 dark:text-blue-300 border border-blue-300 dark:border-blue-800 text-[8.5px] sm:text-[10px] font-mono font-bold print:text-[8px] print:py-0 shadow-2xs">
                  {student?.sprStudentId ? `${student.sprStudentId}` : 'SPR ID'}
                </span>
                {student?.studentId && (
                  <span className="px-1.5 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-700/70 text-slate-800 dark:text-slate-300 text-[8.5px] sm:text-[10px] font-semibold print:text-[8px] print:py-0">
                    ADM: {student.studentId}
                  </span>
                )}
              </div>

              <h2 className="text-sm sm:text-2xl font-black text-slate-900 dark:text-white print:text-sm leading-tight truncate">{student?.fullName}</h2>
              <div className="text-[10px] sm:text-xs text-slate-600 dark:text-slate-400 font-medium print:text-[9.5px]">
                Class: <span className="font-bold text-slate-800 dark:text-slate-200">{formatClassNumber(student?.class?.name) || 'N/A'}{student?.division ? ` - ${student.division}` : ''}</span> • Roll No: <span className="font-bold text-slate-800 dark:text-slate-200">{student?.rollNo || 'N/A'}</span>
              </div>
              <div className="text-[10px] sm:text-xs text-slate-600 dark:text-slate-400 print:text-[9.5px]">
                School: <span className="font-bold text-slate-800 dark:text-slate-200">{student?.school?.name || 'Main Campus'}</span>
              </div>
            </div>

            {/* Total Score Badge */}
            <div className="w-full sm:w-auto text-center bg-blue-600 text-white px-3 py-1.5 sm:px-5 sm:py-3 rounded-lg sm:rounded-2xl shadow-md min-w-[100px] sm:min-w-[120px] print:py-1.5 print:px-3 print:rounded-xl print:min-w-[100px]">
              <div className="text-[7.5px] sm:text-[9px] uppercase font-bold text-blue-100 tracking-wider print:text-[7.5px]">TOTAL SPR POINTS</div>
              <div className="text-lg sm:text-3xl font-black text-white mt-0.5 print:text-base font-mono leading-tight">
                {formatPoints(profile.overallScore ?? profile.overallSPR)}
              </div>
              <div className="text-[7.5px] sm:text-[9.5px] text-blue-200 font-medium print:text-[8px]">
                {numericScore >= 400 ? 'Exceptional Performance' : numericScore >= 250 ? 'Outstanding Record' : 'Standard Evaluation'}
              </div>
            </div>
          </div>

          {/* Ranks & Position Metrics */}
          <div className="print-ranks-section grid grid-cols-3 gap-1.5 sm:gap-3 text-center print:gap-1.5 page-break-avoid">
            <div className="p-1.5 sm:p-3 rounded-lg sm:rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 print:p-1.5 print:rounded-lg">
              <div className="text-[9px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-medium print:text-[9px]">Class Rank</div>
              <div className="text-xs sm:text-xl font-black text-slate-900 dark:text-white mt-0.5 print:text-xs">
                #{profile.classRank || 1}{' '}
                <span className="text-[8.5px] sm:text-xs text-slate-400 dark:text-slate-500 font-normal print:text-[8.5px]">/ {profile.totalStudentsInClass || 1}</span>
              </div>
            </div>
            <div className="p-1.5 sm:p-3 rounded-lg sm:rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 print:p-1.5 print:rounded-lg">
              <div className="text-[9px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-medium print:text-[9px]">School Rank</div>
              <div className="text-xs sm:text-xl font-black text-slate-900 dark:text-white mt-0.5 print:text-xs">
                #{profile.schoolRank || 1}{' '}
                <span className="text-[8.5px] sm:text-xs text-slate-400 dark:text-slate-500 font-normal print:text-[8.5px]">/ {profile.totalStudentsInSchool || 1}</span>
              </div>
            </div>
            <div className="p-1.5 sm:p-3 rounded-lg sm:rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 print:p-1.5 print:rounded-lg">
              <div className="text-[9px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-medium print:text-[9px]">Overall Standing</div>
              <div className="text-xs sm:text-xl font-black text-blue-600 dark:text-blue-400 mt-0.5 print:text-xs">
                #{profile.overallRank ?? profile.rank ?? 1}{' '}
                <span className="text-[8.5px] sm:text-xs text-slate-400 dark:text-slate-500 font-normal print:text-[8.5px]">/ {profile.totalStudentsOverall || 1}</span>
              </div>
            </div>
          </div>

          {/* SECTION: CATEGORY SPR SUMMARY TABLE */}
          <div className="print-category-summary-section space-y-2 sm:space-y-3 print:space-y-1.5 page-break-avoid">
            <div className="flex items-center justify-between">
              <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center space-x-1.5 print:text-[10px]">
                <Layers className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-600 dark:text-blue-400" />
                <span>Cumulative Category Performance Summary</span>
              </h3>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 hidden sm:inline print:hidden font-medium">
                Click any category row to view itemized records below
              </span>
            </div>

            <div className="w-full rounded-2xl border border-slate-200 dark:border-slate-800 print:rounded-lg overflow-hidden shadow-xs">
              <table className="w-full table-fixed text-left text-xs print:text-[9.5px]">
                <colgroup>
                  <col className="w-[48%] sm:w-[50%]" />
                  <col className="w-[26%] sm:w-[25%]" />
                  <col className="w-[26%] sm:w-[25%]" />
                </colgroup>
                <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 uppercase tracking-tight font-bold text-[9px] sm:text-[10px]">
                  <tr>
                    <th className="py-2 px-2 sm:py-2.5 sm:px-3 print:py-1 print:px-2">Category</th>
                    <th className="py-2 px-1.5 sm:py-2.5 sm:px-3 print:py-1 print:px-2">
                      <span className="sm:hidden">Assessment</span>
                      <span className="hidden sm:inline">Assessment Records</span>
                    </th>
                    <th className="py-2 px-2 sm:py-2.5 sm:px-3 text-right print:py-1 print:px-2">
                      <span className="sm:hidden">Earned Pts</span>
                      <span className="hidden sm:inline">Earned SPR Points</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {categoriesList.map((cat: any) => {
                    const earned = typeof cat.earnedPoints === 'number' ? cat.earnedPoints : 0;
                    const isSelected =
                      (selectedCategoryId && cat.categoryId === selectedCategoryId) ||
                      cat.categoryCode === selectedCategoryId ||
                      (!selectedCategoryId && activeCategory?.categoryId === cat.categoryId);
                    const IconComp = getCategoryIcon(cat.categoryCode);

                    return (
                      <tr
                        key={cat.categoryId || cat.categoryCode}
                        onClick={() => setSelectedCategoryId(cat.categoryId || cat.categoryCode)}
                        className={`cursor-pointer transition-all duration-150 ${
                          isSelected
                            ? 'bg-blue-50/90 dark:bg-blue-950/40 font-semibold text-blue-950 dark:text-blue-200 ring-1 ring-inset ring-blue-300 dark:ring-blue-700'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-800 dark:text-slate-200'
                        }`}
                        title="Click to view assessment records below"
                      >
                        <td className="py-2 px-2 sm:py-2.5 sm:px-3 print:py-0.5 print:px-2">
                          <div className="flex items-center space-x-1.5 sm:space-x-2 min-w-0">
                            <div
                              className={`w-5 h-5 sm:w-6 sm:h-6 rounded-md sm:rounded-lg flex items-center justify-center shrink-0 print:hidden overflow-hidden ${
                                isSelected ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {cat.categoryCode === 'FIELD_COLLECTION' ? (
                                <OptimizedImage
                                  src="/field-collection-logo.png"
                                  alt="Field Collection"
                                  width={24}
                                  height={24}
                                  className="w-full h-full object-contain p-0.5 bg-white"
                                />
                              ) : (
                                <IconComp className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                              )}
                            </div>
                            <span className="font-bold text-[10.5px] sm:text-xs text-slate-900 dark:text-white truncate block leading-tight">
                              {cat.categoryName}
                            </span>
                          </div>
                        </td>
                        <td className="py-2 px-1.5 sm:py-2.5 sm:px-3 print:py-0.5 print:px-2 font-medium text-slate-700 dark:text-slate-300 font-mono text-[10px] sm:text-xs truncate">
                          {cat.rawInput || `${cat.recordsCount || 0} rec`}
                        </td>
                        <td className="py-2 px-2 sm:py-2.5 sm:px-3 print:py-0.5 print:px-2 text-right font-black text-blue-800 dark:text-blue-300 font-mono text-[10.5px] sm:text-xs whitespace-nowrap">
                          +{formatPoints(earned)} pts
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-slate-50 dark:bg-slate-800/70 font-bold border-t-2 border-slate-300 dark:border-slate-700">
                  <tr>
                    <td colSpan={2} className="py-2 px-2 sm:py-2.5 sm:px-3 text-slate-900 dark:text-white font-black uppercase text-[9.5px] sm:text-xs print:text-[9.5px] truncate">
                      TOTAL CUMULATIVE SPR POINTS
                    </td>
                    <td className="py-2 px-2 sm:py-2.5 sm:px-3 text-right font-black text-xs sm:text-sm text-blue-900 dark:text-blue-300 font-mono print:text-xs whitespace-nowrap">
                      {formatPoints(profile.overallScore ?? profile.overallSPR)} PTS
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* SECTION: CATEGORY ITEMIZED ASSESSMENT RECORDS */}
          {(() => {
            const renderCategoryBlock = (cat: any, isPrintOnly = false) => {
              if (!cat) return null;
              const records = getCategoryRecords(cat);
              const IconComp = getCategoryIcon(cat.categoryCode);
              const earned = cat.earnedPoints ?? 0;
              const isExam = isExamCategory(cat.categoryCode);
              const categoryAttendances = (profile?.monthlyAttendances || []).filter(
                (a: any) => a.categoryCode === cat.categoryCode
              );

              const groups: {
                key: string;
                title: string;
                records: any[];
                assessmentPct: number;
                totObt: number;
                totMax: number;
                groupEarnedPoints: number;
                actualMax: number;
              }[] = [];
              const map = new Map<string, { title: string; recs: any[] }>();

              records.forEach((r: any) => {
                const contextKey =
                  r.examName ||
                  r.termName ||
                  r.festName ||
                  r.programName ||
                  r.eventName ||
                  r.subCategoryName ||
                  r.categoryName ||
                  'General Assessment';
                const normKey = contextKey.trim().toLowerCase();
                if (!map.has(normKey)) map.set(normKey, { title: contextKey, recs: [] });
                map.get(normKey)!.recs.push(r);
              });

              map.forEach(({ title, recs }, normKey) => {
                const totObt = recs.reduce((acc, curr) => acc + (Number(curr.obtainedScore) || 0), 0);
                const totMax = recs.reduce((acc, curr) => acc + (Number(curr.maxScore) || 100), 0);
                const assessmentPct = totMax > 0 ? (totObt / totMax) * 100 : 0;
                const actualMax = recs[0]?.exam?.maxScore || (cat.categoryCode === 'SCHOOL' ? 130 : 100);
                const groupEarnedPoints = isExam
                  ? Number(((assessmentPct / 100) * actualMax).toFixed(2))
                  : recs.reduce(
                      (acc, curr) =>
                        acc +
                        (Number(curr.earnedPoints) ||
                          (Number(curr.obtainedScore) || 0) * (Number(curr.multiplier) || 1)),
                      0
                    );

                groups.push({
                  key: normKey,
                  title,
                  records: recs,
                  assessmentPct,
                  totObt,
                  totMax,
                  groupEarnedPoints,
                  actualMax,
                });
              });

              return (
                <div
                  key={cat.categoryId || cat.categoryCode}
                  className="print-itemized-section rounded-2xl border-2 border-blue-200/80 dark:border-slate-800 bg-gradient-to-b from-blue-50/40 via-white to-white dark:from-slate-900/80 dark:via-slate-900 dark:to-slate-900 p-3 sm:p-5 space-y-3.5 shadow-sm print:p-2.5 print:rounded-xl print:space-y-2 page-break-avoid"
                >
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-2.5 border-b border-blue-100 dark:border-slate-800">
                    <div className="flex items-center space-x-2.5">
                      <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shrink-0 print:w-7 print:h-7 print:rounded-lg overflow-hidden">
                        {cat.categoryCode === 'FIELD_COLLECTION' ? (
                          <OptimizedImage
                            src="/field-collection-logo.png"
                            alt="Field Collection"
                            width={40}
                            height={40}
                            className="w-full h-full object-contain p-0.5 bg-white"
                          />
                        ) : (
                          <IconComp className="w-4 h-4 sm:w-5 sm:h-5" />
                        )}
                      </div>
                      <div>
                        <div className="flex items-center space-x-1.5">
                          <h4 className="text-xs sm:text-base font-black text-slate-900 dark:text-white print:text-xs">
                            {cat.categoryName} Assessment Records
                          </h4>
                          <span className="px-1.5 py-0.5 rounded text-[9px] sm:text-[10px] font-bold bg-blue-100 dark:bg-blue-950/70 text-blue-900 dark:text-blue-300 border border-blue-200 dark:border-blue-800 font-mono print:text-[8px]">
                            {isExam ? 'Academic Evaluation' : cat.categoryCode === 'FIELD_COLLECTION' ? 'Direct Points Scoring' : 'Points & Weightage Scoring'}
                          </span>
                        </div>
                        <div className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-medium print:text-[8.5px]">
                          {isExam
                            ? 'Evaluated examinations and subject percentages'
                            : cat.categoryCode === 'FIELD_COLLECTION'
                            ? 'Direct points awarded for field collections, campaigns, and drives'
                            : 'Evaluated items showing exact score, prize positions, and level multipliers'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 self-end sm:self-center">
                      <div className="text-right bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 rounded-xl border border-emerald-200 dark:border-emerald-800 shadow-2xs print:px-2 print:py-0.5">
                        <div className="text-[8px] sm:text-[9px] uppercase font-bold text-emerald-800 dark:text-emerald-300 print:text-[7.5px]">Earned Points</div>
                        <div className="text-xs sm:text-base font-black text-emerald-700 dark:text-emerald-400 font-mono leading-none mt-0.5 print:text-xs">
                          +{formatPoints(earned)} pts
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Assessment / Context Grouped Box Accordions */}
                  <div className="space-y-2.5 print:space-y-1.5">
                    {records.length === 0 && categoryAttendances.length === 0 ? (
                      <div className="p-4 text-center rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                        <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          No assessment or attendance records logged yet for {cat.categoryName}.
                        </div>
                      </div>
                    ) : (
                      groups.map((group) => {
                        const isCollapsed = !isPrintOnly && !!collapsedAssessments[group.key];
                        return (
                          <div
                            key={group.key}
                            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-2xs print:rounded-lg"
                          >
                            <button
                              type="button"
                              onClick={() => !isPrintOnly && toggleAssessment(group.key)}
                              className="w-full flex items-center justify-between px-3.5 py-2.5 bg-gradient-to-r from-slate-50 via-blue-50/20 to-white dark:from-slate-800/80 dark:via-slate-800/40 dark:to-slate-900 print:bg-slate-50 text-left border-b border-slate-100 dark:border-slate-800 print:py-1.5 print:px-2.5 cursor-pointer"
                            >
                              <div className="flex items-center space-x-2">
                                <div className="w-6 h-6 rounded-lg bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 flex items-center justify-center font-bold text-xs shrink-0 print:w-5 print:h-5">
                                  <Calendar className="w-3 h-3 text-blue-700 dark:text-blue-400" />
                                </div>
                                <div>
                                  <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white print:text-[10px]">
                                    {group.title}
                                  </div>
                                  <div className="text-[9.5px] text-slate-500 dark:text-slate-400 font-medium print:text-[8px]">
                                    {group.records.length} {group.records.length === 1 ? 'Entry' : 'Entries'}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center space-x-2">
                                {isExam ? (
                                  <span
                                    className={`px-2 py-0.5 rounded-md font-mono font-bold text-[10px] sm:text-[11px] print:text-[9px] ${
                                      group.assessmentPct >= 85
                                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                        : group.assessmentPct >= 70
                                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                                    }`}
                                  >
                                    {group.assessmentPct.toFixed(1)}%
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-md font-mono font-bold text-[10px] sm:text-[11px] print:text-[9px] bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                    +{formatPoints(group.groupEarnedPoints)} pts
                                  </span>
                                )}
                                {!isPrintOnly && (
                                  <ChevronRight
                                    className={`w-3.5 h-3.5 text-slate-400 dark:text-slate-500 transition-transform duration-200 print:hidden ${
                                      !isCollapsed ? 'rotate-90 text-blue-600 dark:text-blue-400' : ''
                                    }`}
                                  />
                                )}
                              </div>
                            </button>

                            <div className={`${isCollapsed ? 'hidden' : 'block'}`}>
                              <div className="table-responsive-wrapper">
                                <table className="w-full text-left text-xs print:text-[9px]">
                                <thead className="bg-slate-50/70 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold text-[9.5px] print:text-[8px]">
                                  {isExam ? (
                                    <tr>
                                      <th className="py-1.5 px-3 print:py-1 print:px-2">Subject / Exam Detail</th>
                                      <th className="py-1.5 px-3 text-right print:py-1 print:px-2">Percentage</th>
                                    </tr>
                                  ) : (
                                    <tr>
                                      <th className="py-1.5 px-3 print:py-1 print:px-2">Item / Activity</th>
                                      <th className="py-1.5 px-3 text-right print:py-1 print:px-2">Earned Points</th>
                                    </tr>
                                  )}
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 bg-white dark:bg-slate-900">
                                  {group.records.map((r: any, rIdx: number) => {
                                    const recordPct =
                                      typeof r.percentage === 'number' ? r.percentage : parseFloat(r.percentage || '0');
                                    const displayName =
                                      r.subjectName ||
                                      r.competitionName ||
                                      r.literaryCompetitionName ||
                                      r.title ||
                                      r.readingPeriod ||
                                      r.name ||
                                      'Assessment Record';

                                    const detailParts: string[] = [];
                                    if (r.taskId) detailParts.push(`Task ID: ${r.taskId}`);
                                    if (r.awardedAmount) detailParts.push(`Cash Reward: ₹${Number(r.awardedAmount).toFixed(2)}`);
                                    if (r.institutionName) detailParts.push(r.institutionName);
                                    if (r.boardName) detailParts.push(r.boardName);
                                    if (r.levelName) detailParts.push(`Level: ${r.levelName}`);
                                    if (r.position) detailParts.push(`Position: ${r.position}`);
                                    if (r.grade) detailParts.push(`Grade: ${r.grade}`);
                                    if (r.booksRead !== undefined) detailParts.push(`${r.booksRead} Books Read`);
                                    if (r.publishedMediaName) detailParts.push(`Media: ${r.publishedMediaName}`);
                                    if (r.publicationStatus) detailParts.push(`Status: ${r.publicationStatus}`);
                                    if (r.publishedDate || (cat.categoryCode === 'CREATIVE_HUB' && (r.date || r.createdAt))) {
                                      try {
                                        const rawDate = r.publishedDate || r.date || r.createdAt;
                                        const d = new Date(rawDate);
                                        if (!isNaN(d.getTime())) {
                                          const formatted = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
                                          detailParts.push(`Published: ${formatted}`);
                                        }
                                      } catch {}
                                    } else if (r.date && cat.categoryCode !== 'ISLAMIC' && cat.categoryCode !== 'SCHOOL') {
                                      try {
                                        const d = new Date(r.date);
                                        if (!isNaN(d.getTime())) {
                                          const formatted = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
                                          detailParts.push(`Date: ${formatted}`);
                                        }
                                      } catch {}
                                    }
                                    if (r.remarks && !r.remarks.includes(displayName)) detailParts.push(r.remarks);

                                    const extraDetail = detailParts.join(' • ');

                                    const baseScore =
                                      typeof r.basePoints === 'number' ? r.basePoints : r.obtainedScore || 0;
                                    const mult =
                                      typeof r.multiplier === 'number' && r.multiplier > 0 ? r.multiplier : 1.0;
                                    const earnedPts =
                                      typeof r.earnedPoints === 'number' ? r.earnedPoints : baseScore * mult;

                                    return (
                                      <tr key={r.id || rIdx} className="hover:bg-blue-50/30 dark:hover:bg-blue-950/20 transition">
                                        <td className="py-2 px-3 print:py-1 print:px-2">
                                          <div className="space-y-0.5">
                                            <div className="font-bold text-slate-900 dark:text-white text-xs print:text-[9px]">
                                              {displayName}
                                            </div>
                                            {extraDetail && (
                                              <div className="text-[9.5px] text-slate-500 dark:text-slate-400 font-medium print:text-[8px]">
                                                {extraDetail}
                                              </div>
                                            )}
                                          </div>
                                        </td>

                                        {isExam ? (
                                          <td className="py-2 px-3 text-right print:py-1 print:px-2">
                                            <span
                                              className={`px-2 py-0.5 rounded font-mono font-extrabold text-xs print:text-[8.5px] inline-block ${
                                                recordPct >= 85
                                                  ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                                  : recordPct >= 70
                                                  ? 'bg-blue-100 dark:bg-blue-950/70 text-blue-900 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                                                  : recordPct >= 50
                                                  ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                                              }`}
                                            >
                                              {recordPct.toFixed(1)}%
                                            </span>
                                          </td>
                                        ) : (
                                          <td className="py-2 px-3 text-right font-mono font-black text-emerald-700 dark:text-emerald-400 print:py-1 print:px-2 whitespace-nowrap">
                                            +{formatPoints(earnedPts)} pts
                                          </td>
                                        )}
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}

                    {/* Attendance Subsection for Islamic Studies & School Studies */}
                    {(cat.categoryCode === 'ISLAMIC' || cat.categoryCode === 'SCHOOL') && categoryAttendances.length > 0 && (
                      <div className="mt-3.5 pt-3.5 border-t border-blue-100 dark:border-slate-800 space-y-2.5 print:mt-2 print:pt-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            <div className="w-6 h-6 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 flex items-center justify-center shrink-0">
                              <Calendar className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                            </div>
                            <div>
                              <h5 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-1.5">
                                <span>Monthly Attendance</span>
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-semibold bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-mono">
                                  {categoryAttendances.length} Record{categoryAttendances.length > 1 ? 's' : ''}
                                </span>
                              </h5>
                              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                                Official monthly attendance records and earned points (out of 20 per month) for {cat.categoryName}
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Responsive Mobile Attendance Cards (Ensures everything fits mobile screen perfectly) */}
                        <div className="sm:hidden space-y-2 print:hidden">
                          {categoryAttendances.map((att: any) => {
                            const pts =
                              typeof att.points === 'number'
                                ? att.points
                                : Number(((att.percentage / 100) * 20).toFixed(2));
                            return (
                              <div
                                key={att.id}
                                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-2xs space-y-2"
                              >
                                <div className="flex items-center justify-between">
                                  <div className="font-bold text-xs text-slate-900 dark:text-white flex items-center space-x-1.5">
                                    <span>{att.monthName}</span>
                                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-normal">
                                      {att.year} {att.calendarType === 'HIJRI' ? 'AH' : ''}
                                    </span>
                                  </div>
                                  <span
                                    className={`px-2 py-0.5 rounded-md font-mono font-extrabold text-[11px] inline-block ${
                                      att.percentage >= 85
                                        ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                        : att.percentage >= 70
                                        ? 'bg-blue-100 dark:bg-blue-950/70 text-blue-900 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                                        : att.percentage >= 50
                                        ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                                        : 'bg-rose-100 dark:bg-rose-950/70 text-rose-900 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                                    }`}
                                  >
                                    {att.percentage.toFixed(1)}%
                                  </span>
                                </div>
                                <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 pt-0.5 border-t border-slate-100 dark:border-slate-800">
                                  <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                                    {att.calendarType === 'HIJRI' ? 'Hijri Calendar' : 'English Calendar'}
                                  </span>
                                  <span className="font-mono font-black text-blue-700 dark:text-blue-400 text-xs">
                                    +{pts.toFixed(2)}{' '}
                                    <span className="text-[10px] text-slate-500 font-medium">/ 20 pts</span>
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Desktop & Print Table Layout */}
                        <div className="hidden sm:block print:block rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs">
                          <table className="w-full text-left text-xs print:text-[9px]">
                            <thead className="bg-slate-50/70 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold text-[9.5px] print:text-[8px]">
                              <tr>
                                <th className="py-2 px-3 print:py-1 print:px-2">Month</th>
                                <th className="py-2 px-3 print:py-1 print:px-2">Year / Calendar</th>
                                <th className="py-2 px-3 text-center print:py-1 print:px-2">Attendance %</th>
                                <th className="py-2 px-3 text-right print:py-1 print:px-2">Points (out of 20)</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 bg-white dark:bg-slate-900 font-sans">
                              {categoryAttendances.map((att: any) => {
                                const pts =
                                  typeof att.points === 'number'
                                    ? att.points
                                    : Number(((att.percentage / 100) * 20).toFixed(2));
                                return (
                                  <tr key={att.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition">
                                    <td className="py-2.5 px-3 print:py-1 print:px-2 font-bold text-slate-900 dark:text-white">
                                      {att.monthName}
                                    </td>
                                    <td className="py-2.5 px-3 print:py-1 print:px-2 text-slate-600 dark:text-slate-300 font-medium">
                                      <span>{att.year} {att.calendarType === 'HIJRI' ? 'AH' : ''}</span>
                                      <span className="ml-1.5 px-1.5 py-0.5 rounded text-[9px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                                        {att.calendarType === 'HIJRI' ? 'Hijri' : 'English'}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-3 text-center print:py-1 print:px-2">
                                      <span
                                        className={`px-2.5 py-1 rounded-md font-mono font-extrabold text-xs print:text-[8.5px] inline-block ${
                                          att.percentage >= 85
                                            ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                            : att.percentage >= 70
                                            ? 'bg-blue-100 dark:bg-blue-950/70 text-blue-900 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                                            : att.percentage >= 50
                                            ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                                            : 'bg-rose-100 dark:bg-rose-950/70 text-rose-900 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                                        }`}
                                      >
                                        {att.percentage.toFixed(1)}%
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-3 text-right print:py-1 print:px-2">
                                      <span className="px-2.5 py-1 rounded-md font-mono font-black text-xs print:text-[8.5px] inline-block bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                                        +{pts.toFixed(2)}{' '}
                                        <span className="text-[10px] print:text-[7.5px] text-blue-700/80 dark:text-blue-400 font-bold">/ 20 pts</span>
                                      </span>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            };

            return (
              <>
                {/* Interactive Screen View: Active Tab */}
                <div className="print:hidden">
                  {activeCategory && renderCategoryBlock(activeCategory, false)}
                </div>

                {/* Certified Printout View: All Selected Categories in Multi-Page Mode */}
                <div className="hidden print:block space-y-3">
                  {categoriesList
                    .filter((cat: any) => selectedPrintCategories[cat.categoryId || cat.categoryCode] !== false)
                    .map((cat: any) => renderCategoryBlock(cat, true))}
                </div>
              </>
            );
          })()}

          {/* Official Verification Signatures & Stamp Block */}
          <div className="print-signatures-section pt-4 border-t border-slate-200 space-y-3 print:pt-2 print:space-y-1.5 page-break-avoid">
            <div className="hidden print:grid grid-cols-3 gap-4 pt-4 pb-1 text-center">
              <div className="space-y-6">
                <div className="h-6"></div>
                <div className="border-t border-slate-400 pt-1 text-[8.5px] font-bold text-slate-800 uppercase tracking-wider">
                  Class Teacher
                </div>
              </div>
              <div className="space-y-6">
                <div className="h-6"></div>
                <div className="border-t border-slate-400 pt-1 text-[8.5px] font-bold text-slate-800 uppercase tracking-wider">
                  Controller of Exams
                </div>
              </div>
              <div className="space-y-6">
                <div className="h-6"></div>
                <div className="border-t border-slate-400 pt-1 text-[8.5px] font-bold text-slate-800 uppercase tracking-wider">
                  Principal &amp; Seal
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-2 print:pt-1 print:gap-0 print:border-t print:mt-auto">
              <div>
                <div className="font-bold text-slate-800 text-xs print:text-[9px]">Students Performance Rate (SPR) System</div>
                <div className="text-[11px] print:text-[8px]">Madin School of Excellence • Malappuram, Kerala</div>
              </div>

              <div className="text-center sm:text-right text-[10px] text-slate-400 print:text-[8px]">
                <div>Official Certified Academic &amp; Co-Curricular Dossier</div>
                <div>Printed Date: {new Date().toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>

      {/* ========================================================================= */}
      {/* ADVANCED A4 PRINT STUDIO & SCORECARD CUSTOMIZER MODAL */}
      {/* ========================================================================= */}
      {printModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-md animate-fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-2xl w-full overflow-hidden flex flex-col max-h-[92vh] animate-zoom-up">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-gradient-to-r from-blue-700 via-blue-800 to-indigo-900 text-white flex items-center justify-between shadow-md">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center border border-white/20">
                  <Printer className="w-5 h-5 text-amber-300" />
                </div>
                <div>
                  <h3 className="text-base font-black text-white tracking-tight">
                    Official A4 Scorecard Print Studio
                  </h3>
                  <p className="text-xs text-blue-100">
                    Customize sections, categories, and detail level before generating A4 printout
                  </p>
                </div>
              </div>
              <button
                onClick={() => setPrintModalOpen(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="p-6 overflow-y-auto space-y-6 divide-y divide-slate-100 dark:divide-slate-800/80">
              {/* Preset Selection Buttons */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider block">
                  1. Choose Print Preset
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handlePresetChange('OFFICIAL')}
                    className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                      printPreset === 'OFFICIAL'
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 dark:border-blue-500 ring-2 ring-blue-500/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40'
                    }`}
                  >
                    <div className="font-black text-xs text-slate-900 dark:text-white">Official Full Dossier</div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">All categories, items &amp; signatures</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handlePresetChange('COMPACT')}
                    className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                      printPreset === 'COMPACT'
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 dark:border-blue-500 ring-2 ring-blue-500/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40'
                    }`}
                  >
                    <div className="font-black text-xs text-slate-900 dark:text-white">1-Page Summary</div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">Compact overview fit on 1 sheet</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPrintPreset('CUSTOM')}
                    className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                      printPreset === 'CUSTOM'
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 dark:border-blue-500 ring-2 ring-blue-500/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40'
                    }`}
                  >
                    <div className="font-black text-xs text-slate-900 dark:text-white">Custom Selection</div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">Pick specific sections below</div>
                  </button>
                </div>
              </div>

              {/* Section Customization Toggles */}
              <div className="pt-4 space-y-3">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider block">
                  2. Document Sections
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition cursor-pointer">
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">Student Profile &amp; Banner</div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400">Name, SPR ID, Class, Photo</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={includeBanner}
                      onChange={(e) => {
                        setIncludeBanner(e.target.checked);
                        setPrintPreset('CUSTOM');
                      }}
                      className="w-4 h-4 text-blue-600 rounded"
                    />
                  </label>

                  <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition cursor-pointer">
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">Ranks &amp; Standings</div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400">Class, School, Overall Ranks</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={includeRanks}
                      onChange={(e) => {
                        setIncludeRanks(e.target.checked);
                        setPrintPreset('CUSTOM');
                      }}
                      className="w-4 h-4 text-blue-600 rounded"
                    />
                  </label>

                  <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition cursor-pointer">
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">Category Breakdown Table</div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400">Summary table of all categories</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={includeCategorySummary}
                      onChange={(e) => {
                        setIncludeCategorySummary(e.target.checked);
                        setPrintPreset('CUSTOM');
                      }}
                      className="w-4 h-4 text-blue-600 rounded"
                    />
                  </label>

                  <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition cursor-pointer">
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">Itemized Subject &amp; Record Lists</div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400">Individual exam &amp; activity tables</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={includeItemizedRecords}
                      onChange={(e) => {
                        setIncludeItemizedRecords(e.target.checked);
                        setPrintPreset('CUSTOM');
                      }}
                      className="w-4 h-4 text-blue-600 rounded"
                    />
                  </label>

                  <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition cursor-pointer">
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">Official Signatures &amp; Seal</div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400">Teacher, Controller &amp; Principal</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={includeSignatures}
                      onChange={(e) => {
                        setIncludeSignatures(e.target.checked);
                        setPrintPreset('CUSTOM');
                      }}
                      className="w-4 h-4 text-blue-600 rounded"
                    />
                  </label>
                </div>
              </div>

              {/* Category Filter Selection */}
              {includeItemizedRecords && (
                <div className="pt-4 space-y-2">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider block">
                    3. Categories to Include in Printout
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {categoriesList.map((cat: any) => {
                      const id = cat.categoryId || cat.categoryCode;
                      const isChecked = selectedPrintCategories[id] !== false;

                      return (
                        <label
                          key={id}
                          className="flex items-center space-x-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => {
                              setSelectedPrintCategories((prev) => ({
                                ...prev,
                                [id]: e.target.checked,
                              }));
                              setPrintPreset('CUSTOM');
                            }}
                            className="w-3.5 h-3.5 text-blue-600 rounded"
                          />
                          <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">{cat.categoryName}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Detail & Layout Mode */}
              <div className="pt-4 space-y-3">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider block">
                  4. Detail &amp; Layout Options
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">Scoring Format</div>
                    <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700">
                      <button
                        type="button"
                        onClick={() => setIncludePoints(true)}
                        className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                          includePoints ? 'bg-white dark:bg-slate-700 text-blue-800 dark:text-blue-200 shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Detailed (With Points)
                      </button>
                      <button
                        type="button"
                        onClick={() => setIncludePoints(false)}
                        className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                          !includePoints ? 'bg-white dark:bg-slate-700 text-blue-800 dark:text-blue-200 shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Clean (Certificate)
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">Page Layout Fitting</div>
                    <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700">
                      <button
                        type="button"
                        onClick={() => setPrintPageMode('SINGLE')}
                        className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                          printPageMode === 'SINGLE' ? 'bg-white dark:bg-slate-700 text-blue-800 dark:text-blue-200 shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Strict 1-Page A4
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrintPageMode('MULTI')}
                        className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                          printPageMode === 'MULTI' ? 'bg-white dark:bg-slate-700 text-blue-800 dark:text-blue-200 shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Continuous Multi-Page
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer Actions */}
            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900/80 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setPrintModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleTriggerPrint}
                className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md transition hover:scale-105 active:scale-95 flex items-center space-x-2 cursor-pointer"
              >
                <Printer className="w-4 h-4 text-amber-300" />
                <span>Print Official A4 Scorecard</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Branded Sharing Modal */}
      <BrandedShareModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        payload={sharePayload}
      />

      {/* Permanent Public Footer */}
      <PublicFooter />
    </div>
  );
}
