'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import OptimizedImage from '@/components/ui/OptimizedImage';
import { useRouter } from 'next/navigation';
import {
  Search,
  Award,
  BookOpen,
  GraduationCap,
  Trophy,
  Sparkles,
  Feather,
  Library,
  Layers,
  CheckCircle2,
  X,
  Flag,
  ArrowRight,
  Megaphone,
  Home,
  Clock,
  Calendar,
  Lock,
  Loader2,
  Zap,
  Sliders,
} from 'lucide-react';
import StudentAvatar from '@/components/ui/StudentAvatar';
import StudentReportModal from '@/components/modals/StudentReportModal';
import NewsDetailModal from '@/components/modals/NewsDetailModal';
import ItemLeaderboardModal from '@/components/modals/ItemLeaderboardModal';
import VideoLoader from '@/components/ui/VideoLoader';
import PublicFooter from '@/components/layout/PublicFooter';
import MosqueScrollHero from '@/components/home/MosqueScrollHero';
import ScrollReveal from '@/components/home/ScrollReveal';
import FirstVisitNotificationCard from '@/components/notifications/FirstVisitNotificationCard';
import MobileHeaderMenu from '@/components/layout/MobileHeaderMenu';
import HomepageTextNotification, { TextNotificationData } from '@/components/notifications/HomepageTextNotification';
import { getAcademicMasterData } from '@/lib/academic-client';
import { fetchWithDedupe, invalidateClientCache } from '@/lib/client-cache';
import CustomSelect from '@/components/ui/CustomSelect';
import { useAppBootstrap } from '@/context/AppBootstrapContext';
import { useTheme } from '@/context/ThemeContext';
import { useLeaderboardAnimation } from '@/hooks/useLeaderboardAnimation';
import { ActiveLeaderboardSettings } from '@/types';

// Global module-level client memory caches for instant 0ms loading
const homeLeaderboardMemory = new Map<string, any[]>();
const homeActiveLeaderboardMemory = new Map<string, any[]>();
const homeStudentProfileMemory = new Map<string, any>();

export default function PublicHomePage() {
  const router = useRouter();
  const {
    overviewLeaderboard: bootstrapLeaderboard,
    categories: bootstrapCategories,
    academicData: bootstrapAcademic,
    news: bootstrapNews,
    isBootstrapped,
  } = useAppBootstrap();

  const [categories, setCategories] = useState<any[]>(() =>
    bootstrapCategories.length > 0 ? bootstrapCategories : bootstrapAcademic?.categories || []
  );
  const [schools, setSchools] = useState<any[]>(() => bootstrapAcademic?.schools || []);
  const [classes, setClasses] = useState<any[]>(() => bootstrapAcademic?.classes || []);
  const [leaderboard, setLeaderboard] = useState<any[]>(() =>
    bootstrapLeaderboard.length > 0 ? bootstrapLeaderboard : homeLeaderboardMemory.get('overview') || []
  );
  const [newsUpdates, setNewsUpdates] = useState<any[]>(() =>
    bootstrapNews.length > 0 ? bootstrapNews.slice(0, 3) : []
  );
  const [activeNotifications, setActiveNotifications] = useState<TextNotificationData[]>([]);

  // Active Leaderboard State
  const [leaderboardTab, setLeaderboardTab] = useState<'OVERALL' | 'ACTIVE'>('OVERALL');
  const [activeLeaderboardData, setActiveLeaderboardData] = useState<any[]>([]);
  const [loadingActiveLeaderboard, setLoadingActiveLeaderboard] = useState(false);
  const [activeSettings, setActiveSettings] = useState<ActiveLeaderboardSettings | null>(null);
  const [currentUser, setCurrentUser] = useState<any | null>(null);
  const [currentStudent, setCurrentStudent] = useState<any | null>(null);
  const isAdmin = currentUser?.role === 'ADMIN' || currentUser?.role === 'SUPER_ADMIN';

  // Fetch active text notifications on fresh application launch (session-guarded)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const alreadyShown = sessionStorage.getItem('spr_app_launch_notifications_shown');
      if (alreadyShown) {
        return;
      }
    }

    fetchWithDedupe<{ notifications: TextNotificationData[] }>('/api/notifications')
      .then((data) => {
        if (data && Array.isArray(data.notifications) && data.notifications.length > 0) {
          setActiveNotifications(data.notifications);
          if (typeof window !== 'undefined') {
            sessionStorage.setItem('spr_app_launch_notifications_shown', 'true');
          }
        }
      })
      .catch((err) => {
        console.warn('Failed to load text notifications:', err);
      });
  }, []);
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(
    () => bootstrapLeaderboard.length === 0 && !homeLeaderboardMemory.has('overview')
  );
  const [scrolled, setScrolled] = useState(false);
  const [heroProgress, setHeroProgress] = useState(0);
  const [heroCompleted, setHeroCompleted] = useState(false);

  const handleHeroProgress = useCallback((p: number) => {
    setHeroProgress(p);
  }, []);

  const handleHeroReachEnd = useCallback((reached: boolean) => {
    setHeroCompleted(reached);
  }, []);

  const pastHero = heroProgress >= 0.9;

  // Sync state when bootstrap loads data
  useEffect(() => {
    if (bootstrapLeaderboard.length > 0 && !selectedClass) {
      setLeaderboard(bootstrapLeaderboard);
      setLoadingLeaderboard(false);
      homeLeaderboardMemory.set('overview', bootstrapLeaderboard);
    }
  }, [bootstrapLeaderboard]);

  useEffect(() => {
    if (bootstrapCategories.length > 0) {
      setCategories(bootstrapCategories);
    } else if (bootstrapAcademic?.categories) {
      setCategories(bootstrapAcademic.categories);
    }
    if (bootstrapAcademic?.classes) setClasses(bootstrapAcademic.classes);
    if (bootstrapAcademic?.schools) setSchools(bootstrapAcademic.schools);
  }, [bootstrapCategories, bootstrapAcademic]);

  useEffect(() => {
    if (bootstrapNews.length > 0) {
      setNewsUpdates(bootstrapNews.slice(0, 3));
    }
  }, [bootstrapNews]);

  // Search, modal and filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchItems, setSearchItems] = useState<any[]>([]);
  const [selectedItemLeaderboard, setSelectedItemLeaderboard] = useState<any | null>(null);
  const [itemLeaderboardModalOpen, setItemLeaderboardModalOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [headerSearchVisible, setHeaderSearchVisible] = useState(false);
  const [showHeaderSearchDropdown, setShowHeaderSearchDropdown] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [mobileHeaderSearchActive, setMobileHeaderSearchActive] = useState(false);
  const mobileHeaderSearchInputRef = useRef<HTMLInputElement>(null);
  const [tableSearch, setTableSearch] = useState('');
  const [selectedClass, setSelectedClass] = useState<string>('');
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [studentProfile, setStudentProfile] = useState<any | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [modalCalcTab, setModalCalcTab] = useState<'OVERALL' | 'SUBJECTS' | 'PROGRAMMES' | 'RAW'>('OVERALL');
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportingStudent, setReportingStudent] = useState<any | null>(null);
  const [selectedNews, setSelectedNews] = useState<any | null>(null);

  // Dark/Light Theme Support & Secret Triple-Click on Imaginary Box
  const { theme, isDark, toggleTheme } = useTheme();
  const secretClickCountRef = useRef(0);
  const secretClickTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [themeNotification, setThemeNotification] = useState<{ visible: boolean; mode: 'dark' | 'light' }>({
    visible: false,
    mode: 'light',
  });

  const handleSecretBoxTripleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    secretClickCountRef.current += 1;

    if (secretClickTimerRef.current) {
      clearTimeout(secretClickTimerRef.current);
    }

    if (secretClickCountRef.current >= 3) {
      secretClickCountRef.current = 0;
      const targetMode = isDark ? 'light' : 'dark';
      toggleTheme();
      setThemeNotification({ visible: true, mode: targetMode });
      setTimeout(() => {
        setThemeNotification((prev) => ({ ...prev, visible: false }));
      }, 1600);
    } else {
      secretClickTimerRef.current = setTimeout(() => {
        secretClickCountRef.current = 0;
      }, 1200);
    }
  };

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const headerSearchContainerRef = useRef<HTMLDivElement>(null);
  const headerSearchInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);

  // Track scroll position for header blur effect and animated search bar transition
  useEffect(() => {
    const handleScroll = () => {
      const scrollY = window.scrollY;
      setScrolled(scrollY > 20);

      const isVisible = heroCompleted;

      setHeaderSearchVisible((prev) => {
        if (prev !== isVisible) {
          // If search active with query, transfer dropdown visibility smoothly
          if (searchQuery.trim()) {
            if (isVisible) {
              setShowSearchDropdown(false);
              setShowHeaderSearchDropdown(true);
            } else {
              setShowHeaderSearchDropdown(false);
              setShowSearchDropdown(true);
            }
          }
        }
        return isVisible;
      });
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, [searchQuery, heroCompleted]);

  // Fetch Latest Updates: prioritize bootstrap, avoid duplicate network calls
  useEffect(() => {
    if (bootstrapNews.length > 0) {
      setNewsUpdates(bootstrapNews.slice(0, 3));
      return;
    }
    if (isBootstrapped) {
      fetchWithDedupe('/api/news')
        .then((data) => {
          if (data && data.news) setNewsUpdates(data.news.slice(0, 3));
        })
        .catch((err) => console.error('Error fetching homepage news:', err));
    }
  }, [bootstrapNews, isBootstrapped]);

  // Click outside to close search dropdowns (both hero and header)
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchContainerRef.current && !searchContainerRef.current.contains(target)) {
        setShowSearchDropdown(false);
      }
      if (headerSearchContainerRef.current && !headerSearchContainerRef.current.contains(target)) {
        setShowHeaderSearchDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Fetch initial master data if not in bootstrap
  useEffect(() => {
    if (categories.length > 0 && classes.length > 0) return;
    getAcademicMasterData()
      .then((data) => {
        if (data.categories) setCategories(data.categories);
        if (data.classes) setClasses(data.classes);
        if (data.schools) setSchools(data.schools);
      })
      .catch((err) => console.error('Error fetching academic master data:', err));
  }, []);

  // Fetch Overall SPR leaderboard (with instant cache for default & filtered class views)
  useEffect(() => {
    const params = new URLSearchParams();
    if (selectedClass) params.append('classId', selectedClass);
    const cacheKey = params.toString() || 'overview';

    // If overview and we have bootstrap data, use it immediately
    if (!selectedClass && bootstrapLeaderboard.length > 0) {
      setLeaderboard(bootstrapLeaderboard);
      setLoadingLeaderboard(false);
      return;
    }

    // If overview and bootstrap is still running, wait for bootstrap instead of issuing duplicate network request
    if (!selectedClass && !isBootstrapped) {
      setLoadingLeaderboard(true);
      return;
    }

    const cached = homeLeaderboardMemory.get(cacheKey);
    if (cached) {
      setLeaderboard(cached);
      setLoadingLeaderboard(false);
    } else {
      setLoadingLeaderboard(true);
    }

    fetchWithDedupe(`/api/leaderboard${params.toString() ? '?' + params.toString() : ''}`, {
      ttl: 5 * 60 * 1000,
    })
      .then((data) => {
        if (data && data.leaderboard) {
          homeLeaderboardMemory.set(cacheKey, data.leaderboard);
          setLeaderboard(data.leaderboard);
        }
      })
      .catch((err) => console.error('Error fetching leaderboard:', err))
      .finally(() => setLoadingLeaderboard(false));
  }, [selectedClass, bootstrapLeaderboard, isBootstrapped]);

  // Fetch current user, student session, and active leaderboard settings on mount
  useEffect(() => {
    fetch('/api/auth/me')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.user) setCurrentUser(data.user);
      })
      .catch(() => {});

    fetch('/api/student/auth/me', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.student) setCurrentStudent(data.student);
      })
      .catch(() => {});

    fetchWithDedupe<{ settings: ActiveLeaderboardSettings }>('/api/admin/active-leaderboard-settings')
      .then((data) => {
        if (data?.settings) setActiveSettings(data.settings);
      })
      .catch(() => {});
  }, []);

  // Function to fetch active leaderboard
  const fetchActiveStandings = useCallback((fresh = false) => {
    const params = new URLSearchParams();
    params.append('mode', 'active');
    if (selectedClass) params.append('classId', selectedClass);
    if (fresh) params.append('fresh', 'true');
    const cacheKey = `active_${params.toString()}`;

    if (!fresh) {
      const cached = homeActiveLeaderboardMemory.get(cacheKey);
      if (cached) {
        setActiveLeaderboardData(cached);
        setLoadingActiveLeaderboard(false);
        return;
      }
    }

    setLoadingActiveLeaderboard(true);
    fetchWithDedupe<{ leaderboard: any[]; activeSettings?: ActiveLeaderboardSettings }>(
      `/api/leaderboard?${params.toString()}`,
      { ttl: 2 * 60 * 1000 }
    )
      .then((data) => {
        if (data && data.leaderboard) {
          homeActiveLeaderboardMemory.set(cacheKey, data.leaderboard);
          setActiveLeaderboardData(data.leaderboard);
          if (data.activeSettings) {
            setActiveSettings(data.activeSettings);
          }
        }
      })
      .catch((err) => console.error('Error fetching active leaderboard:', err))
      .finally(() => setLoadingActiveLeaderboard(false));
  }, [selectedClass]);

  // Fetch Active Leaderboard when active tab is selected or class changes
  useEffect(() => {
    if (leaderboardTab === 'ACTIVE') {
      fetchActiveStandings();
    }
  }, [leaderboardTab, fetchActiveStandings]);

  // Global search debouncing (search by Name, ID, Class, School, Programmes, Competitions, Exams)
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setSearchItems([]);
      setShowSearchDropdown(false);
      setShowHeaderSearchDropdown(false);
      setSearching(false);
      setHasSearched(false);
      return;
    }

    setSearching(true);
    setHasSearched(false);
    if (headerSearchVisible) {
      setShowHeaderSearchDropdown(true);
    } else {
      setShowSearchDropdown(true);
    }

    let isCurrent = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      fetch(`/api/public/search?q=${encodeURIComponent(trimmed)}`, { signal: controller.signal })
        .then((res) => res.json())
        .then((data) => {
          if (!isCurrent) return;
          setSearchResults(data.students || []);
          setSearchItems((data.items || []).filter((item: any) => (item.participantCount || 0) > 0));
          setSearching(false);
          setHasSearched(true);
          if (headerSearchVisible) {
            setShowHeaderSearchDropdown(true);
          } else {
            setShowSearchDropdown(true);
          }
        })
        .catch((err) => {
          if (!isCurrent || err.name === 'AbortError') return;
          console.error(err);
          setSearching(false);
          setHasSearched(true);
        });
    }, 180);

    return () => {
      isCurrent = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [searchQuery, headerSearchVisible]);

  // Click on a Programme / Exam item from search
  const handleItemClick = (item: any) => {
    setSelectedItemLeaderboard(item);
    setItemLeaderboardModalOpen(true);
    setShowSearchDropdown(false);
    setShowHeaderSearchDropdown(false);
    setMobileSearchOpen(false);
  };

  // Direct Navigation to Student Profile
  const handleStudentClick = (studentId: string) => {
    if (!studentId) return;
    setShowSearchDropdown(false);
    setShowHeaderSearchDropdown(false);
    router.push(`/student/${studentId}`);
  };

  // Open Student Modal Dossier with 0ms instantaneous cache
  const openStudentDossier = (studentId: string) => {
    if (!studentId) return;
    setSelectedStudentId(studentId);
    setShowSearchDropdown(false);

    const cached = homeStudentProfileMemory.get(studentId);
    if (cached) {
      setStudentProfile(cached);
      setLoadingProfile(false);
    } else {
      setLoadingProfile(true);
    }

    fetch(`/api/public/student/${studentId}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.profile) {
          const profileData = {
            ...data.profile,
            creativeWorks: data.creativeWorks || [],
            libraryRecords: data.libraryRecords || [],
          };
          homeStudentProfileMemory.set(studentId, profileData);
          setStudentProfile(profileData);
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoadingProfile(false));
  };

  const closeStudentDossier = () => {
    setSelectedStudentId(null);
    setStudentProfile(null);
  };

  const openReportModal = (e: React.MouseEvent, st: any) => {
    e.stopPropagation();
    if (!st) return;

    const studentObj = st.student || st;
    const studentName =
      studentObj.fullName ||
      studentObj.studentName ||
      studentObj.name ||
      st.fullName ||
      st.studentName ||
      st.name ||
      '';
    const studentId =
      studentObj.studentId ||
      studentObj.studentCode ||
      studentObj.studentIdCode ||
      studentObj.id ||
      st.studentId ||
      st.id ||
      '';
    const rawClass =
      studentObj.class?.name ||
      studentObj.className ||
      st.class?.name ||
      st.className ||
      '';
    const rankVal = st.rank ?? studentObj.rank ?? st.classRank ?? studentObj.classRank ?? null;
    const sprVal =
      st.overallScore ??
      st.overallSPR ??
      st.spr ??
      studentObj.overallScore ??
      studentObj.overallSPR ??
      studentObj.spr ??
      null;

    setReportingStudent({
      id: studentId,
      studentId: studentId,
      name: studentName,
      className: formatClassNumber(rawClass) || rawClass || '',
      rank: rankVal,
      spr: sprVal !== null && sprVal !== undefined ? formatScore(sprVal) : undefined,
    });
    setReportModalOpen(true);
  };

  const formatScore = (val: any) => {
    const num = typeof val === 'number' ? val : parseFloat(val);
    if (isNaN(num)) return '0';
    if (Number.isInteger(num)) return num.toLocaleString('en-US');
    const fixed = Number(num.toFixed(2));
    return fixed.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  };

  // Format Class to show ONLY number (e.g., "Class 8" -> "8", "Class 10" -> "10")
  const formatClassNumber = (val?: string) => {
    if (!val) return '';
    return val.replace(/^(class|std|standard|grade)\s*/i, '').trim();
  };

  // Active vs Overall Source
  const currentLeaderboardSource = leaderboardTab === 'ACTIVE' ? activeLeaderboardData : leaderboard;
  const isLoadingCurrentLeaderboard = leaderboardTab === 'ACTIVE' ? loadingActiveLeaderboard : loadingLeaderboard;

  // Filtered leaderboard list with multi-term support
  const filteredLeaderboard = currentLeaderboardSource.filter((item) => {
    if (!tableSearch.trim()) return true;
    const q = tableSearch.toLowerCase().trim();
    const terms = q.split(/\s+/).filter(Boolean);
    const sName = (item.studentName || item.name || '').toLowerCase();
    const cName = (item.className || '').toLowerCase();
    const sCode = (item.studentCode || item.studentIdCode || item.studentId || '').toLowerCase();
    const sprId = (item.sprStudentId || '').toLowerCase();
    const schName = (item.schoolName || '').toLowerCase();
    const div = (item.division || '').toLowerCase();

    return terms.every((t) => {
      if (
        sName.includes(t) ||
        cName.includes(t) ||
        sCode.includes(t) ||
        sprId.includes(t) ||
        schName.includes(t) ||
        div.includes(t)
      ) {
        return true;
      }

      const sprMatch = t.match(/^spr-?(\d+)$/i);
      if (sprMatch) {
        const formatted = `spr${String(parseInt(sprMatch[1], 10)).padStart(4, '0')}`;
        if (sprId === formatted || sprId.includes(formatted)) return true;
      }

      return false;
    });
  });

  // 3-second dynamic animated leaderboard for all leaderboard openings
  const homeLeaderboardKey = `${leaderboardTab}_${selectedClass || 'ALL'}`;
  const { animatedEntries } = useLeaderboardAnimation(filteredLeaderboard, false, homeLeaderboardKey);

  // Top 15 on homepage overview
  const displayedLeaderboard = animatedEntries.slice(0, 15);
  const top3 = animatedEntries.slice(0, 3);

  // Scroll-driven row reveal observer for leaderboard
  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('scroll-reveal-visible');
          }
        });
      },
      { rootMargin: '0px 0px -25px 0px', threshold: 0.05 }
    );

    const targets = document.querySelectorAll('.scroll-reveal-target');
    targets.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, [displayedLeaderboard, isLoadingCurrentLeaderboard]);

  // Shared Search Dropdown content renderer for Hero, Header, and Mobile search bars
  const renderSearchDropdownContent = (closeDropdown: () => void) => {
    if (searching || !hasSearched) {
      return (
        <div className="py-7 px-4 flex flex-col items-center justify-center space-y-2 text-center bg-[#091E38]">
          <Loader2 className="w-6 h-6 text-amber-400 animate-spin" />
          <div className="text-xs font-bold text-slate-100">
            Searching programmes, exams & students...
          </div>
          <div className="text-[10.5px] text-sky-200/60 font-medium">
            Accessing SPR Registry
          </div>
        </div>
      );
    }

    if (searchItems.length > 0 || searchResults.length > 0) {
      return (
        <>
          {/* Section 1: Programmes, Competitions & Exams */}
          {searchItems.length > 0 && (
            <div>
              <div className="p-2.5 bg-gradient-to-r from-amber-500/20 via-amber-500/10 to-transparent border-b border-amber-300/20 flex items-center justify-between text-[11px] text-amber-200 font-bold">
                <span className="flex items-center space-x-1.5">
                  <Trophy className="w-3.5 h-3.5 text-amber-400" />
                  <span>Evaluated Leaderboards ({searchItems.length})</span>
                </span>
                <span className="text-[10px] text-amber-300/80 font-medium">Click to view leaderboard</span>
              </div>
              <div className="divide-y divide-white/10 bg-[#091E38]">
                {searchItems.map((item) => (
                  <button
                    key={`d-${item.type}-${item.id || item.name}`}
                    onClick={() => {
                      closeDropdown();
                      handleItemClick(item);
                    }}
                    className="w-full px-3.5 py-2.5 text-left bg-[#091E38] hover:bg-[#102E52] flex items-center justify-between group transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 pr-3">
                      <div className="text-xs font-bold text-slate-100 group-hover:text-amber-300 transition-colors truncate flex items-center space-x-1.5">
                        <span>{item.name}</span>
                      </div>
                      <div className="text-[10px] text-sky-200/70 font-medium truncate flex items-center space-x-1.5 mt-0.5">
                        {item.parentName && (
                          <span className="bg-white/10 px-1.5 py-0.2 rounded text-slate-200 font-semibold">
                            {item.parentName}
                          </span>
                        )}
                        <span>• {item.categoryName}</span>
                        {item.participantCount > 0 && (
                          <span className="text-sky-300 font-bold">
                            • {item.participantCount} evaluated
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-amber-400/15 border border-amber-300/35 text-amber-200 text-xs font-bold shadow-2xs group-hover:bg-amber-400 group-hover:text-slate-950 transition">
                      <span>Leaderboard</span>
                      <ArrowRight className="w-3 h-3 ml-0.5" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Section 2: Students */}
          {searchResults.length > 0 && (
            <div>
              <div className="p-2.5 bg-[#0C2545] border-b border-white/10 flex items-center justify-between text-[11px] text-sky-200/75 font-bold">
                <span>Found {searchResults.length} Students</span>
                <button
                  onClick={closeDropdown}
                  className="text-sky-200/60 hover:text-white p-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="divide-y divide-white/10 bg-[#091E38]">
                {searchResults.map((st) => (
                  <button
                    key={st.id}
                    onClick={() => {
                      closeDropdown();
                      handleStudentClick(st.id);
                    }}
                    className="w-full px-3.5 py-2.5 text-left bg-[#091E38] hover:bg-[#102E52] flex items-center justify-between group transition-colors duration-150 cursor-pointer"
                  >
                    <div className="flex items-center space-x-2.5 min-w-0">
                      <StudentAvatar photoUrl={st.photoUrl} name={st.fullName} size="sm" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-100 group-hover:text-amber-300 transition-colors truncate">
                          {st.fullName}
                        </div>
                        <div className="text-[10px] text-sky-200/70 font-medium truncate flex items-center space-x-1 mt-0.5">
                          <span className="font-mono font-bold text-amber-200 bg-amber-400/15 px-1.5 py-0.2 rounded border border-amber-300/30 text-[9.5px]">
                            {st.sprStudentId || st.studentId}
                          </span>
                          <span>• Standard {formatClassNumber(st.className)} {st.division ? `(${st.division})` : ''} {st.schoolName ? `• ${st.schoolName}` : ''}</span>
                        </div>
                      </div>
                    </div>
                    <div className="w-6 h-6 rounded-lg bg-sky-400/15 text-sky-300 flex items-center justify-center group-hover:bg-amber-400 group-hover:text-slate-950 transition shadow-2xs shrink-0 ml-2">
                      <Trophy className="w-3 h-3" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      );
    }

    return (
      <div className="py-6 px-4 text-center text-xs text-sky-200/70 bg-[#091E38]">
        <p>No programmes, exams or students found for &ldquo;<span className="font-semibold text-white">{searchQuery}</span>&rdquo;</p>
        <p className="text-[11px] text-sky-200/50 mt-1">Try searching by student name, ID code (e.g. MSOE), or programme name (e.g. HS Essay, Elocution).</p>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] dark:bg-[#080e1e] sm:bg-[#072E55] sm:dark:bg-[#05182E] text-slate-900 dark:text-slate-100 sm:text-slate-100 flex flex-col selection:bg-blue-600 sm:selection:bg-amber-400 selection:text-white sm:selection:text-slate-950 antialiased transition-colors duration-300">
      {/* Secret Toast Indicator upon successful 3-click trigger */}
      {themeNotification.visible && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 pointer-events-none animate-slide-down">
          <div className="px-4 py-2 rounded-full bg-slate-900/95 dark:bg-slate-100/95 text-white dark:text-slate-900 shadow-2xl backdrop-blur-md text-xs font-black flex items-center space-x-2 border border-white/20 dark:border-slate-800/20">
            <span className="text-sm">{themeNotification.mode === 'dark' ? '🌙' : '☀️'}</span>
            <span>{themeNotification.mode === 'dark' ? 'Dark Mode Activated' : 'Light Mode Activated'}</span>
          </div>
        </div>
      )}

      {/* Mobile: Previous Sticky Light/Dark Header | PC: Fixed Translucent Twilight Glass Header */}
      <header
        className={`sticky sm:fixed top-0 left-0 right-0 z-40 transition-all duration-300 sm:duration-500 backdrop-blur-md border-b print:hidden pt-[max(0.6rem,env(safe-area-inset-top))] ${
          pastHero
            ? 'py-2 sm:py-2.5 bg-white/25 dark:bg-slate-950/60 border-white/30 dark:border-slate-800/40 sm:bg-[#061830]/85 sm:dark:bg-[#061830]/85 sm:border-amber-300/20 sm:shadow-xl sm:shadow-black/30'
            : scrolled
            ? 'py-2 sm:py-3 bg-white/25 dark:bg-slate-950/60 border-white/30 dark:border-slate-800/40 sm:bg-[#061A30]/35 sm:dark:bg-[#061A30]/35 sm:border-white/15'
            : 'py-2.5 sm:py-3.5 bg-white/15 dark:bg-slate-950/35 border-white/30 dark:border-slate-800/40 sm:bg-[#061A30]/20 sm:dark:bg-[#061A30]/20 sm:border-white/10'
        }`}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
          {mobileHeaderSearchActive ? (
            /* Mobile In-Header Full-Width Search Input Bar (Logo & App Name disappear) */
            <div className="sm:hidden flex-1 flex items-center space-x-2 animate-fade-in w-full">
              <div className="flex-1 relative bg-white/95 dark:bg-slate-900/95 rounded-xl border border-blue-500/80 px-2.5 py-1.5 flex items-center shadow-sm">
                <Search className="w-4 h-4 text-blue-600 dark:text-blue-400 mr-2 shrink-0" />
                <input
                  ref={mobileHeaderSearchInputRef}
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search student, exam, or programme..."
                  className="w-full text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 bg-transparent outline-none font-semibold"
                />
                {searching && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600 mr-1.5 shrink-0" />
                )}
                {searchQuery && (
                  <button
                    onClick={() => {
                      setSearchQuery('');
                      setSearchResults([]);
                      setSearchItems([]);
                    }}
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                onClick={() => {
                  setMobileHeaderSearchActive(false);
                  setSearchQuery('');
                  setSearchResults([]);
                  setSearchItems([]);
                }}
                className="px-2 py-1 text-xs font-bold text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 shrink-0"
              >
                Cancel
              </button>
            </div>
          ) : (
            <>
              {/* Logo & Mobile Branding (EXCELLENCE) */}
              <Link href="/" className="flex items-center space-x-2.5 sm:space-x-3 group shrink-0">
                <div className="w-9 h-9 sm:w-11 sm:h-11 flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105">
                  <OptimizedImage
                    src="/logo.png"
                    alt="School of Excellence"
                    width={44}
                    height={44}
                    className="w-full h-full object-contain drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)]"
                    priority
                  />
                </div>
                <div>
                  {/* Desktop Branding */}
                  <div className="hidden sm:block">
                    <h1 className="text-base sm:text-lg font-black tracking-tight text-white leading-tight drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)]">
                      MADIN SCHOOL OF EXCELLENCE
                    </h1>
                    <div className="text-[11px] font-bold text-amber-300 tracking-wider uppercase flex items-center space-x-1.5 mt-0.5 drop-shadow-xs">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      <span>SPR Evaluation Platform</span>
                    </div>
                  </div>

                  {/* Clean Mobile Branding: EXCELLENCE (Previous Style) */}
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

              {/* Animated Header Search Bar (Revealed smoothly in header center on scroll) */}
              <div
                ref={headerSearchContainerRef}
                className={`hidden sm:flex flex-1 max-w-sm md:max-w-md lg:max-w-lg mx-2 sm:mx-4 relative z-30 transition-all duration-300 ease-out origin-center ${
                  headerSearchVisible
                    ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
                    : 'opacity-0 scale-95 -translate-y-2 pointer-events-none'
                }`}
              >
                <div className="w-full relative bg-[#0B2647]/90 rounded-xl shadow-md border border-sky-200/20 focus-within:border-amber-400/80 focus-within:ring-2 focus-within:ring-amber-400/20 transition-all px-3 py-1.5 flex items-center">
                  <Search className="w-4 h-4 text-sky-200/70 mr-2 shrink-0" />
                  <input
                    ref={headerSearchInputRef}
                    type="text"
                    value={searchQuery}
                    onFocus={() => {
                      if (searchQuery.trim()) setShowHeaderSearchDropdown(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setShowHeaderSearchDropdown(false);
                      if (e.key === 'Enter' && searchResults.length > 0) {
                        handleStudentClick(searchResults[0].id);
                      }
                    }}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search student, programme or exam..."
                    className="w-full text-xs text-white placeholder-sky-200/55 bg-transparent outline-none font-semibold"
                  />
                  {searching && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400 mr-2 shrink-0" />
                  )}
                  {searchQuery && (
                    <button
                      onClick={() => {
                        setSearchQuery('');
                        setSearchResults([]);
                        setSearchItems([]);
                        setShowHeaderSearchDropdown(false);
                      }}
                      className="p-1 text-sky-200/70 hover:text-white mr-1 rounded-full hover:bg-white/10"
                      title="Clear search"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Completely Opaque Search Dropdown for Header Search */}
                {showHeaderSearchDropdown && searchQuery.trim().length >= 1 && (
                  <div className="absolute left-0 right-0 top-full mt-2 bg-[#091E38] rounded-2xl shadow-2xl border border-sky-200/20 overflow-hidden z-[100] max-h-96 overflow-y-auto animate-slide-up divide-y divide-white/10">
                    {renderSearchDropdownContent(() => setShowHeaderSearchDropdown(false))}
                  </div>
                )}
              </div>

              {/* Header Action Icons */}
              <div className="flex items-center space-x-2 shrink-0">
                <Link
                  href="/updates"
                  className="hidden sm:flex w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-[#0B2647]/50 hover:bg-[#133A68]/80 text-amber-300 items-center justify-center transition-all duration-200 hover:scale-110 active:scale-95 shadow-xs border border-white/15 btn-interactive backdrop-blur-sm"
                  title="Official News & Announcements"
                  aria-label="Updates"
                >
                  <Megaphone className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300" />
                </Link>
                {/* Search icon triggers in-header search on mobile */}
                <button
                  onClick={() => {
                    if (headerSearchVisible && headerSearchInputRef.current && window.innerWidth >= 640) {
                      headerSearchInputRef.current.focus();
                    } else {
                      setMobileHeaderSearchActive(true);
                      setTimeout(() => mobileHeaderSearchInputRef.current?.focus(), 50);
                    }
                  }}
                  className={`w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-white/90 dark:bg-slate-900/90 hover:bg-blue-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 sm:bg-[#0B2647]/50 sm:hover:bg-[#133A68]/80 sm:text-sky-100 sm:hover:text-amber-300 flex items-center justify-center transition-all duration-200 hover:scale-110 active:scale-95 shadow-xs border border-transparent dark:border-slate-800 sm:border-white/15 btn-interactive sm:backdrop-blur-sm ${
                    headerSearchVisible ? 'sm:hidden' : ''
                  }`}
                  title="Search Students & Programs"
                  aria-label="Search"
                >
                  <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>
                <Link
                  href="/leaderboard"
                  className="hidden sm:flex w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-[#0B2647]/50 hover:bg-[#133A68]/80 text-amber-300 items-center justify-center transition-all duration-200 hover:scale-110 active:scale-95 shadow-xs border border-white/15 btn-interactive backdrop-blur-sm"
                  title="Open Full Standings"
                  aria-label="Leaderboard"
                >
                  <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300" />
                </Link>
                <Link
                  href="/categories"
                  className="hidden sm:flex w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-[#0B2647]/50 hover:bg-[#133A68]/80 text-sky-300 items-center justify-center transition-all duration-200 hover:scale-110 active:scale-95 shadow-xs border border-white/15 btn-interactive backdrop-blur-sm"
                  title="Evaluation Categories & Wings"
                  aria-label="Categories"
                >
                  <Layers className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-300" />
                </Link>
                <Link
                  href={currentStudent ? '/student/dashboard' : '/student/login'}
                  className="hidden sm:flex w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-[#0B2647]/50 hover:bg-[#133A68]/80 text-emerald-300 items-center justify-center transition-all duration-200 hover:scale-110 active:scale-95 shadow-xs border border-white/15 btn-interactive backdrop-blur-sm"
                  title={
                    currentStudent
                      ? `My Student Dashboard (${currentStudent.fullName || currentStudent.sprStudentId})`
                      : 'Student Portal (Earnings & Wallet)'
                  }
                  aria-label={currentStudent ? 'My Student Dashboard' : 'Student Portal'}
                >
                  <GraduationCap className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-300" />
                </Link>
                <MobileHeaderMenu buttonClassName="sm:!bg-[#0B2647]/50 sm:hover:!bg-[#133A68]/80 sm:!border sm:!border-white/15 sm:!text-white sm:[&_svg]:!text-white sm:backdrop-blur-sm" />
              </div>
            </>
          )}
        </div>
      </header>

      {/* Mobile In-Header Search Results Dropdown */}
      {mobileHeaderSearchActive && searchQuery.trim().length >= 1 && (
        <div className="sm:hidden fixed left-3 right-3 top-14 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden z-[120] max-h-[75vh] overflow-y-auto animate-slide-up divide-y divide-slate-100 dark:divide-slate-800">
          {renderSearchDropdownContent(() => {
            setMobileHeaderSearchActive(false);
          })}
        </div>
      )}

      {/* Mobile Search Modal Overlay */}
      {mobileSearchOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-start justify-center p-4 pt-16 sm:hidden animate-fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md p-4 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-3 animate-scale-in">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center space-x-2 text-slate-800 dark:text-slate-200">
                <Search className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span className="text-xs font-bold uppercase tracking-wider">Search SPR Students</span>
              </div>
              <button
                onClick={() => {
                  setMobileSearchOpen(false);
                  setSearchQuery('');
                }}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 p-1 flex items-center focus-within:ring-2 focus-within:ring-blue-600">
              <Search className="w-4 h-4 text-slate-400 ml-2.5 shrink-0" />
              <input
                ref={mobileSearchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Enter student name, ID (e.g. MSOE, SPR), or class..."
                className="w-full px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 bg-transparent outline-none font-semibold placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
              {searchQuery && (
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSearchResults([]);
                  }}
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 mr-1.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Results List */}
            {searching ? (
              <div className="py-6 flex items-center justify-center">
                <VideoLoader size="sm" text="Searching registry..." />
              </div>
            ) : (searchItems.length > 0 || searchResults.length > 0) ? (
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
                {/* Programmes, Competitions & Exams */}
                {searchItems.length > 0 && (
                  <div className="border-b border-slate-100 dark:border-slate-800">
                    <div className="p-2 bg-gradient-to-r from-amber-50 to-orange-50 dark:from-slate-800 dark:to-amber-950/30 text-[10.5px] font-bold text-amber-900 dark:text-amber-300 flex items-center justify-between">
                      <span className="flex items-center space-x-1">
                        <Trophy className="w-3 h-3 text-amber-600" />
                        <span>Evaluated Leaderboards ({searchItems.length})</span>
                      </span>
                      <span className="text-[9.5px] text-amber-700 dark:text-amber-400">View Rankings</span>
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {searchItems.map((item) => (
                        <button
                          key={`m-${item.type}-${item.id || item.name}`}
                          onClick={() => handleItemClick(item)}
                          className="w-full p-2.5 text-left hover:bg-amber-50/70 dark:hover:bg-slate-800/80 flex items-center justify-between transition"
                        >
                          <div className="min-w-0 pr-2">
                            <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                              {item.name}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {item.parentName ? `${item.parentName} • ` : ''}{item.categoryName}
                              {item.participantCount > 0 ? ` • ${item.participantCount} evaluated` : ''}
                            </div>
                          </div>
                          <span className="shrink-0 px-2 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 font-bold text-[10px] border border-amber-300 dark:border-amber-700">
                            Leaderboard
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Students */}
                {searchResults.length > 0 && (
                  <div>
                    {searchItems.length > 0 && (
                      <div className="p-2 bg-slate-50 dark:bg-slate-800/80 text-[10.5px] font-bold text-slate-600 dark:text-slate-300">
                        Students ({searchResults.length})
                      </div>
                    )}
                    {searchResults.map((st) => (
                      <button
                        key={st.id}
                        onClick={() => {
                          setMobileSearchOpen(false);
                          handleStudentClick(st.id);
                        }}
                        className="w-full p-2.5 text-left hover:bg-blue-50/80 dark:hover:bg-slate-800/80 flex items-center justify-between transition"
                      >
                        <div className="flex items-center space-x-2.5 min-w-0">
                          <StudentAvatar photoUrl={st.photoUrl} name={st.fullName} size="sm" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">{st.fullName}</div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium truncate flex items-center space-x-1 mt-0.5">
                              <span className="font-mono font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/70 px-1 py-0.2 rounded border border-blue-200 dark:border-blue-800 text-[9px]">
                                {st.sprStudentId || st.studentId}
                              </span>
                              <span>• Standard {formatClassNumber(st.className)}</span>
                            </div>
                          </div>
                        </div>
                        <div className="w-6 h-6 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 ml-2">
                          <Trophy className="w-3 h-3" />
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : searchQuery.trim() ? (
              <div className="py-4 text-center text-xs text-slate-400">
                No programmes, exams, or students found matching &quot;{searchQuery}&quot;
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* MOBILE ONLY: Previous Hero Layout with New Mosque Photo (No Scroll Frame Animation) */}
      <section className="sm:hidden relative overflow-hidden pt-8 pb-6 print:hidden">
        {/* Secret Imaginary Box for Theme Toggle (Click 3 times to switch Dark/Light mode) */}
        <div
          onClick={handleSecretBoxTripleClick}
          className="absolute top-0 left-0 w-[34%] h-[68%] z-25 cursor-default select-none pointer-events-auto"
          aria-hidden="true"
        />

        {/* New Mosque Background Photo */}
        <div
          className="absolute inset-0 overflow-hidden opacity-100 pointer-events-none select-none transition-opacity duration-500"
          style={{ height: '90%' }}
        >
          <img
            src="/mobile-hero-bg.jpg"
            alt=""
            aria-hidden="true"
            className="w-full h-full object-cover object-center"
          />
        </div>
        {/* Dark shade overlay so mobile hero text stays sharp and legible over the mosque */}
        <div
          className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/50 to-black/60 dark:from-black/60 dark:via-black/55 dark:to-black/70 pointer-events-none transition-colors duration-500"
          style={{ height: '90%' }}
        />
        {/* Soft Transparent Gradient blending into light/dark page backgrounds at bottom */}
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent via-68% to-[#f8fafc] dark:from-transparent dark:via-[#080e1e]/25 dark:via-68% dark:to-[#080e1e] pointer-events-none transition-colors duration-500" />
        <div className="absolute bottom-0 left-0 right-0 h-20 bg-gradient-to-t from-[#f8fafc] to-transparent dark:from-[#080e1e] dark:to-transparent pointer-events-none transition-colors duration-500" />

        <div className="relative max-w-7xl mx-auto px-4">
          <div className="max-w-4xl mx-auto text-center space-y-3 pb-4">
            {/* Active Text Notifications - Mobile View */}
            {activeNotifications.length > 0 && (
              <div className="mb-3 w-full max-w-md mx-auto z-40 flex flex-col space-y-2.5">
                {activeNotifications.map((notif, idx) => (
                  <div
                    key={notif.id}
                    style={{ animationDelay: `${idx * 120}ms` }}
                  >
                    <HomepageTextNotification
                      notification={notif}
                      onClose={() =>
                        setActiveNotifications((prev) => prev.filter((n) => n.id !== notif.id))
                      }
                    />
                  </div>
                ))}
              </div>
            )}

            <div className="max-w-3xl mx-auto space-y-2">
              <h2 className="text-xl font-black text-white tracking-tight leading-snug drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)] animate-slide-up">
                Elevating Potential Through{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 drop-shadow-[0_2px_8px_rgba(0,0,0,0.75)]">
                  Holistic Performance Analytics
                </span>
              </h2>

              <p className="text-[11px] text-white/95 max-w-xl mx-auto leading-relaxed font-semibold animate-slide-up delay-100 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
                A comprehensive, multi-dimensional evaluation benchmark uniting Islamic education, academic excellence, leadership, creative arts, and literacy.
              </p>
            </div>

            {/* Quick Counters */}
            <div className="pt-1 grid grid-cols-2 gap-2 max-w-xs mx-auto relative z-10">
              <div className="p-2 bg-white/95 dark:bg-slate-900/90 backdrop-blur-sm rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-sm animate-slide-left delay-200 card-interactive flex flex-col items-center justify-center text-center">
                <div className="text-base font-black text-blue-600 dark:text-blue-400 flex items-center justify-center space-x-1.5 text-center">
                  {loadingLeaderboard ? (
                    <span className="inline-flex items-center space-x-1 text-xs font-bold text-blue-600 dark:text-blue-400 animate-pulse">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400 animate-ping inline-block mr-1"></span>
                      <span>Calculating...</span>
                    </span>
                  ) : (
                    <span>{leaderboard.length}</span>
                  )}
                </div>
                <div className="text-[10px] font-semibold text-slate-600 dark:text-slate-400 mt-0.5 text-center">Evaluated Students</div>
              </div>
              <div className="p-2 bg-white/95 dark:bg-slate-900/90 backdrop-blur-sm rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-sm animate-slide-right delay-200 card-interactive flex flex-col items-center justify-center text-center">
                <div className="text-base font-black text-indigo-600 dark:text-indigo-400 text-center">9 Wings</div>
                <div className="text-[10px] font-semibold text-slate-600 dark:text-slate-400 mt-0.5 text-center">Curricular & Co-curricular</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PC ONLY: Full-Viewport Scroll-Scrubbed Mosque Opening (All 55 Frames: frame-001 -> frame-055) */}
      <MosqueScrollHero
        onProgressChange={handleHeroProgress}
        onReachEnd={handleHeroReachEnd}
      >
        {/* Secret Imaginary Box for Theme Toggle (Click 3 times to switch Dark/Light mode) */}
        <div
          onClick={handleSecretBoxTripleClick}
          className="absolute top-0 left-0 w-[26%] sm:w-[22%] h-[42%] z-10 cursor-default select-none pointer-events-auto"
          aria-hidden="true"
        />

        <div className="relative w-full max-w-4xl mx-auto text-center space-y-4 sm:space-y-5 z-20">
          {/* Active Text Notifications - PC & Mobile */}
          {activeNotifications.length > 0 && (
            <div className="flex flex-col space-y-2.5 max-w-md sm:max-w-xl mx-auto z-40">
              {activeNotifications.map((notif, idx) => (
                <div
                  key={notif.id}
                  style={{ animationDelay: `${idx * 120}ms` }}
                >
                  <HomepageTextNotification
                    notification={notif}
                    onClose={() =>
                      setActiveNotifications((prev) => prev.filter((n) => n.id !== notif.id))
                    }
                  />
                </div>
              ))}
            </div>
          )}

          {/* Starting Hero Components (Displayed right over Frame 001 with black shade) */}
          <div id="search-section" className="space-y-4 sm:space-y-5">
            <p className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.26em] text-amber-200/95 drop-shadow-[0_2px_10px_rgba(0,0,0,0.7)]">
              Ma&apos;din School of Excellence
            </p>

            <div className="max-w-3xl mx-auto space-y-2.5 sm:space-y-3">
              <h2 className="text-2xl sm:text-4xl lg:text-[3.3rem] font-black text-white tracking-tight leading-[1.12] drop-shadow-[0_4px_18px_rgba(0,0,0,0.65)]">
                Elevating Potential Through <br className="hidden sm:inline" />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-amber-400 to-yellow-500">
                  Holistic Performance Analytics
                </span>
              </h2>

              <p className="text-xs sm:text-base text-slate-100/95 max-w-xl mx-auto leading-relaxed font-medium drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]">
                A comprehensive, multi-dimensional evaluation benchmark uniting Islamic education, academic excellence, leadership, creative arts, and literacy.
              </p>
            </div>

            {/* Quick Student Search Box (Desktop Only; on mobile accessed via Header search icon) */}
            <div ref={searchContainerRef} className="hidden sm:block pt-1 max-w-2xl mx-auto relative z-40 text-left">
              <div className="relative bg-[#07192F]/82 backdrop-blur-xl rounded-2xl shadow-2xl shadow-black/40 border border-white/25 focus-within:border-amber-400/85 focus-within:ring-4 focus-within:ring-amber-400/20 transition-all p-1.5 sm:p-2 flex items-center">
                <Search className="w-4 h-4 sm:w-5 sm:h-5 text-amber-300 ml-2.5 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onFocus={() => {
                    if (searchQuery.trim()) setShowSearchDropdown(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setShowSearchDropdown(false);
                    if (e.key === 'Enter' && searchResults.length > 0) {
                      handleStudentClick(searchResults[0].id);
                    }
                  }}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search student, programme (e.g. HS Essay, Elocution), or exam..."
                  className="w-full px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm text-white placeholder-slate-300/75 bg-transparent outline-none font-semibold"
                />
                {searching && (
                  <div className="w-4 h-4 border-2 border-amber-400 border-t-transparent rounded-full animate-spin mr-3 shrink-0" />
                )}
                {searchQuery && (
                  <button
                    onClick={() => {
                      setSearchQuery('');
                      setSearchResults([]);
                      setSearchItems([]);
                      setShowSearchDropdown(false);
                    }}
                    className="p-1 text-slate-300 hover:text-white mr-2 rounded-full hover:bg-white/10"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Completely Opaque Isolated Search Dropdown (z-[100]) */}
              {showSearchDropdown && searchQuery.trim().length >= 1 && (
                <div className="absolute left-0 right-0 top-full mt-2 bg-[#091E38] rounded-2xl shadow-2xl border border-sky-200/25 overflow-hidden z-[100] max-h-[38vh] sm:max-h-72 overflow-y-auto animate-slide-up divide-y divide-white/10">
                  {renderSearchDropdownContent(() => setShowSearchDropdown(false))}
                </div>
              )}
            </div>

            {/* Quick Counters */}
            <div className="pt-1 grid grid-cols-2 gap-3 sm:gap-4 max-w-xs sm:max-w-md mx-auto relative z-10">
              <div className="p-3 sm:p-4 bg-[#07192F]/75 backdrop-blur-xl rounded-2xl border border-white/20 shadow-xl shadow-black/30 card-interactive flex flex-col items-center justify-center text-center">
                <div className="text-lg sm:text-2xl font-black text-amber-300 flex items-center justify-center space-x-1.5 text-center">
                  {loadingLeaderboard ? (
                    <span className="inline-flex items-center space-x-1 text-xs font-bold text-amber-300 animate-pulse">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-300 animate-ping inline-block mr-1"></span>
                      <span>Calculating...</span>
                    </span>
                  ) : (
                    <span>{leaderboard.length}</span>
                  )}
                </div>
                <div className="text-[10px] sm:text-xs font-semibold text-slate-100/80 mt-0.5 text-center">Evaluated Students</div>
              </div>
              <div className="p-3 sm:p-4 bg-[#07192F]/75 backdrop-blur-xl rounded-2xl border border-white/20 shadow-xl shadow-black/30 card-interactive flex flex-col items-center justify-center text-center">
                <div className="text-lg sm:text-2xl font-black text-sky-300 text-center">9 Wings</div>
                <div className="text-[10px] sm:text-xs font-semibold text-slate-100/80 mt-0.5 text-center">Curricular & Co-curricular</div>
              </div>
            </div>
          </div>
        </div>
      </MosqueScrollHero>

      {/* Mobile: Previous Light/Dark Background | PC: Seamless Twilight Sapphire & Mosque Gold Content Flow */}
      <div className="relative flex-1 bg-transparent sm:bg-gradient-to-b sm:from-[#0E3D6B] sm:via-[#092445] sm:via-25% sm:to-[#051424] sm:dark:from-[#0E3D6B] sm:dark:via-[#071930] sm:dark:to-[#030A14] text-slate-900 dark:text-slate-100 sm:text-slate-100 overflow-x-clip print:hidden pt-0 sm:pt-10">
        {/* Soft Ambient Golden Dome & Celestial Sapphire Glows (PC Only) */}
        <div
          className="hidden sm:block absolute top-8 left-1/2 -translate-x-1/2 w-[900px] h-[340px] rounded-full bg-amber-400/[0.08] blur-[120px] pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="hidden sm:block absolute top-[38%] -left-48 w-[520px] h-[520px] rounded-full bg-sky-400/[0.08] blur-[130px] pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="hidden sm:block absolute bottom-40 -right-40 w-[480px] h-[480px] rounded-full bg-amber-300/[0.06] blur-[120px] pointer-events-none"
          aria-hidden="true"
        />

        {/* Loading Process Video Container (uses new transparent logo progress video) */}
        {isLoadingCurrentLeaderboard && (
          <ScrollReveal unlocked={heroCompleted} immediate delay={40} direction="scale">
            <div className="py-4 sm:py-6 px-4 relative z-10 flex justify-center">
              <div className="sm:hidden bg-white/95 dark:bg-slate-900/90 backdrop-blur-sm rounded-3xl p-5 border border-slate-200/90 dark:border-slate-800 shadow-md max-w-sm w-full flex flex-col items-center justify-center text-center">
                <VideoLoader
                  size="lg"
                  text={leaderboardTab === 'ACTIVE' ? 'Loading Active Live Standings...' : 'Loading SPR Live Standings...'}
                  subtext="Accessing Student Performance Registry"
                />
              </div>
              <div className="hidden sm:flex dark bg-[#0A203B]/80 backdrop-blur-xl rounded-3xl p-8 border border-amber-300/20 shadow-2xl shadow-black/30 max-w-sm w-full flex-col items-center justify-center text-center">
                <VideoLoader
                  size="lg"
                  text={leaderboardTab === 'ACTIVE' ? 'Loading Active Live Standings...' : 'Loading SPR Live Standings...'}
                  subtext="Accessing Student Performance Registry"
                />
              </div>
            </div>
          </ScrollReveal>
        )}

        {/* Section 1 (After Zoom on PC / Immediately on Mobile): Top 3 Institutional Podium Showcase */}
        {!isLoadingCurrentLeaderboard && top3.length >= 3 && (
          <ScrollReveal unlocked={heroCompleted} immediate delay={40} direction="up">
            <section className="mt-2 sm:mt-0 py-4 sm:py-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full relative z-10">
              <div className="text-center mb-5 sm:mb-8">
                <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-blue-800 dark:text-blue-300 bg-blue-50/90 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800/80 sm:text-amber-200 sm:dark:text-amber-200 sm:bg-amber-400/12 sm:dark:bg-amber-400/12 px-3 sm:px-3.5 py-1 rounded-full sm:border-amber-300/30 sm:dark:border-amber-300/30 shadow-2xs">
                  {leaderboardTab === 'ACTIVE' ? '⚡ Top Active Honors' : 'Top Institutional Honors'}
                </span>
                <h3 className="text-xl sm:text-3xl font-black text-slate-900 dark:text-white sm:text-white mt-1.5 sm:mt-2.5 drop-shadow-2xs sm:drop-shadow-sm">
                  {leaderboardTab === 'ACTIVE'
                    ? `Active Standings Podium (${activeSettings?.mode === 'DATE' && activeSettings.customDate ? `Since ${activeSettings.customDate}` : `Last ${activeSettings?.days || 30} Days`})`
                    : 'Overall SPR Champions'}
                </h3>
                <p className="text-[11px] sm:text-sm text-slate-600 dark:text-slate-400 sm:text-sky-100/70 sm:dark:text-sky-100/70 font-medium mt-0.5 sm:mt-1">
                  {leaderboardTab === 'ACTIVE'
                    ? 'Top performers based on activities recorded strictly in the active period.'
                    : 'Leading institutional benchmarks across all evaluation wings'}
                </p>
              </div>

              {/* Mobile Top Honors Indicator */}
              <div className="sm:hidden flex items-center justify-between px-2 pb-2 text-[11px] text-slate-500 font-bold">
                <span className="flex items-center space-x-1.5 text-slate-800 dark:text-slate-200">
                  <span className="text-sm">🏆</span>
                  <span className="font-extrabold tracking-wide uppercase text-xs">Top Honors</span>
                </span>
                <span className="text-[10px] text-amber-700 dark:text-amber-400 font-bold bg-amber-100/70 dark:bg-amber-950/60 px-2.5 py-0.5 rounded-full border border-amber-300/80 dark:border-amber-800">
                  Podium
                </span>
              </div>

              {/* Top 3 Toppers: Vertically downward layout, 1st at center, 2nd at left, 3rd at right, box sizes reducing by rank */}
              <div className="grid grid-cols-3 gap-1.5 sm:gap-5 max-w-4xl mx-auto items-end px-0.5 sm:px-0 pt-2 sm:pt-4">
                {/* Left Column: 2nd Rank (Silver - Medium Box Size) */}
                {(() => {
                  const student = top3[1];
                  const isTied = student?.isTied || animatedEntries.filter((s) => s.spr === student?.spr).length > 1;

                  return (
                    <div
                      onClick={() => handleStudentClick(student?.studentId)}
                      className="w-full cursor-pointer rounded-2xl sm:rounded-3xl p-2 sm:p-4 border-2 sm:border border-slate-300/90 dark:border-slate-700 sm:border-sky-200/35 bg-gradient-to-b from-slate-50/90 via-white to-white dark:from-slate-800/60 dark:via-slate-900 dark:to-slate-900 sm:from-sky-200/15 sm:via-[#0B2342]/90 sm:to-[#07182E]/95 sm:dark:from-sky-200/15 sm:dark:via-[#0B2342]/90 sm:dark:to-[#07182E]/95 sm:backdrop-blur-xl shadow-xs sm:shadow-xl sm:shadow-black/25 hover:shadow-md sm:hover:border-sky-200/60 transition-all leaderboard-podium-card flex flex-col items-center justify-between text-center min-h-[180px] sm:min-h-[245px] group animate-podium-2 sm:animate-none hover:-translate-y-1 sm:hover:-translate-y-1.5"
                    >
                      <div className="flex flex-col items-center mb-1">
                        <div className="relative">
                          <StudentAvatar
                            photoUrl={student?.photoUrl}
                            name={student?.studentName || student?.name || 'Student'}
                            size="lg"
                            className="w-11 h-11 sm:w-16 sm:h-16 ring-2 sm:ring-3 ring-slate-300 dark:ring-slate-600 sm:ring-slate-300/70 shadow-xs sm:shadow-md"
                          />
                          <span className="absolute -bottom-1 -right-1 text-[11px] sm:text-xs px-1 sm:px-1.5 py-0.5 rounded-full font-black bg-white dark:bg-slate-800 sm:bg-[#0D2849] sm:dark:bg-[#0D2849] shadow-2xs sm:shadow-sm border border-slate-200 dark:border-slate-700 sm:border-sky-200/40">
                            🥈
                          </span>
                        </div>
                        <div className="text-[8px] sm:text-[11px] font-black uppercase tracking-wider px-1.5 sm:px-2.5 py-0.5 rounded-full shadow-2xs border bg-slate-100/90 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 sm:bg-sky-200/15 sm:dark:bg-sky-200/15 sm:text-sky-100 sm:dark:text-sky-100 sm:border-sky-200/30 sm:dark:border-sky-200/30 mt-1 sm:mt-1.5">
                          ★ 2nd Rank {isTied ? '(Joint)' : ''} ★
                        </div>
                      </div>

                      <div className="w-full min-w-0 px-0.5">
                        <h4 className="text-[11px] sm:text-sm font-bold text-slate-900 dark:text-white sm:text-white group-hover:text-blue-600 sm:group-hover:text-sky-200 leading-tight line-clamp-2">
                          {student?.studentName || student?.name}
                        </h4>
                        <div className="text-[8.5px] sm:text-xs text-slate-500 dark:text-slate-400 sm:text-sky-200/65 sm:dark:text-sky-200/65 font-medium mt-0.5">
                          Std {formatClassNumber(student?.className)}
                        </div>
                      </div>

                      <div className="w-full pt-1.5 mt-1 border-t border-slate-100 dark:border-slate-800 sm:border-white/10 sm:dark:border-white/10 flex items-center justify-center gap-1">
                        <span className="text-[11px] sm:text-lg font-bold text-slate-800 dark:text-slate-100 sm:text-slate-100">
                          {formatScore(student?.overallScore ?? student?.spr)} <span className="text-[9px] sm:text-xs font-semibold text-slate-500 sm:text-sky-200/60">pts</span>
                        </span>
                        <button
                          onClick={(e) => openReportModal(e, student)}
                          className="p-0.5 text-slate-400 sm:text-sky-200/40 hover:text-rose-600 sm:hover:text-rose-400 transition"
                          title="Report discrepancy"
                        >
                          <Flag className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {/* Center Column: 1st Rank (Champion - Largest Box Size, Highest Elevation) */}
                {(() => {
                  const student = top3[0];
                  const isTied = student?.isTied || animatedEntries.filter((s) => s.spr === student?.spr).length > 1;

                  return (
                    <div
                      onClick={() => handleStudentClick(student?.studentId)}
                      className="w-full cursor-pointer rounded-2xl sm:rounded-3xl p-2.5 sm:p-5 border-2 border-amber-400 dark:border-amber-500/70 sm:border-amber-400/75 bg-gradient-to-b from-amber-50/95 via-white to-white dark:from-amber-950/40 dark:via-slate-900 dark:to-slate-900 sm:from-amber-400/20 sm:via-[#0E294C]/92 sm:to-[#081A32]/95 sm:dark:from-amber-400/20 sm:dark:via-[#0E294C]/92 sm:dark:to-[#081A32]/95 sm:backdrop-blur-xl shadow-md sm:shadow-2xl sm:shadow-amber-500/20 hover:shadow-2xl sm:hover:shadow-amber-400/30 transition-all leaderboard-podium-card flex flex-col items-center justify-between text-center min-h-[210px] sm:min-h-[285px] -translate-y-2 sm:-translate-y-4 group animate-podium-1 sm:animate-none animate-gold-glow"
                    >
                      <div className="flex flex-col items-center mb-1">
                        <div className="relative">
                          <StudentAvatar
                            photoUrl={student?.photoUrl}
                            name={student?.studentName || student?.name || 'Student'}
                            size="xl"
                            className="w-14 h-14 sm:w-22 sm:h-22 ring-3 sm:ring-4 ring-amber-300/70 dark:ring-amber-500/50 sm:ring-amber-300/80 shadow-md sm:shadow-lg shadow-amber-400/30 sm:shadow-amber-400/35"
                          />
                          <span className="absolute -bottom-1 -right-1 text-xs sm:text-sm px-1.5 py-0.5 rounded-full font-black bg-amber-100 dark:bg-amber-950 sm:bg-amber-950/90 shadow-2xs sm:shadow-sm border border-amber-300 dark:border-amber-700 sm:border-amber-300/70">
                            🥇
                          </span>
                        </div>
                        <div className="text-[9px] sm:text-xs font-black uppercase tracking-wider bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 sm:bg-amber-400/20 sm:dark:bg-amber-400/20 sm:text-amber-200 sm:dark:text-amber-200 sm:border-amber-300/50 sm:dark:border-amber-300/50 px-2 sm:px-3 py-0.5 rounded-full shadow-2xs mt-1 sm:mt-1.5">
                          ★ {leaderboardTab === 'ACTIVE' ? '1st Active Champion' : '1st Champion'} {isTied ? '(Joint)' : ''} ★
                        </div>
                      </div>

                      <div className="w-full min-w-0 px-0.5">
                        <h4 className="text-xs sm:text-base font-black text-slate-900 dark:text-white sm:text-white group-hover:text-amber-800 dark:group-hover:text-amber-400 sm:group-hover:text-amber-300 leading-tight line-clamp-2">
                          {student?.studentName || student?.name}
                        </h4>
                        <div className="text-[9.5px] sm:text-xs text-slate-500 dark:text-slate-400 sm:text-amber-100/70 sm:dark:text-amber-100/70 font-medium mt-0.5">
                          Std {formatClassNumber(student?.className)}
                        </div>
                      </div>

                      <div className="w-full pt-1.5 mt-1 border-t border-amber-100 dark:border-amber-950/60 sm:border-amber-300/20 sm:dark:border-amber-300/20 flex items-center justify-center gap-1">
                        <span className="text-xs sm:text-2xl font-black text-amber-800 dark:text-amber-300 sm:text-amber-300">
                          {formatScore(student?.overallScore ?? student?.spr)} <span className="text-[9.5px] sm:text-xs font-semibold text-amber-700/80 sm:text-amber-200/75">pts</span>
                        </span>
                        <button
                          onClick={(e) => openReportModal(e, student)}
                          className="p-0.5 text-amber-600 sm:text-amber-300/50 hover:text-rose-600 sm:hover:text-rose-400 transition"
                          title="Report discrepancy"
                        >
                          <Flag className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {/* Right Column: 3rd Rank (Bronze - Smallest Box Size, Stepped Down Lowest) */}
                {(() => {
                  const student = top3[2];
                  const isTied = student?.isTied || animatedEntries.filter((s) => s.spr === student?.spr).length > 1;

                  return (
                    <div
                      onClick={() => handleStudentClick(student?.studentId)}
                      className="w-full cursor-pointer rounded-2xl sm:rounded-3xl p-1.5 sm:p-3.5 border border-amber-300/80 dark:border-amber-900/60 sm:border-amber-500/35 bg-gradient-to-b from-amber-50/50 via-white to-white dark:from-amber-950/20 dark:via-slate-900 dark:to-slate-900 sm:from-amber-600/15 sm:via-[#0B2342]/90 sm:to-[#07182E]/95 sm:dark:from-amber-600/15 sm:dark:via-[#0B2342]/90 sm:dark:to-[#07182E]/95 sm:backdrop-blur-xl shadow-xs sm:shadow-xl sm:shadow-black/25 hover:shadow-md sm:hover:border-amber-400/55 transition-all leaderboard-podium-card flex flex-col items-center justify-between text-center min-h-[160px] sm:min-h-[220px] group animate-podium-3 sm:animate-none hover:-translate-y-1 sm:hover:-translate-y-1.5"
                    >
                      <div className="flex flex-col items-center mb-1">
                        <div className="relative">
                          <StudentAvatar
                            photoUrl={student?.photoUrl}
                            name={student?.studentName || student?.name || 'Student'}
                            size="md"
                            className="w-9 h-9 sm:w-14 sm:h-14 ring-2 ring-amber-600/50 dark:ring-amber-800/60 sm:ring-amber-500/60 shadow-xs sm:shadow-md"
                          />
                          <span className="absolute -bottom-1 -right-1 text-[10px] sm:text-xs px-1 sm:px-1.5 py-0.5 rounded-full font-black bg-white dark:bg-slate-800 sm:bg-[#0D2849] sm:dark:bg-[#0D2849] shadow-2xs sm:shadow-sm border border-amber-200 dark:border-amber-800 sm:border-amber-400/40">
                            🥉
                          </span>
                        </div>
                        <div className="text-[7.5px] sm:text-[10px] font-black uppercase tracking-wider px-1.5 sm:px-2 py-0.5 rounded-full shadow-2xs border bg-amber-100/80 dark:bg-amber-950/70 text-amber-900 dark:text-amber-300 border-amber-200 dark:border-amber-800 sm:bg-amber-500/15 sm:dark:bg-amber-500/15 sm:text-amber-200 sm:dark:text-amber-200 sm:border-amber-400/30 sm:dark:border-amber-400/30 mt-1 sm:mt-1.5">
                          ★ 3rd Rank {isTied ? '(Joint)' : ''} ★
                        </div>
                      </div>

                      <div className="w-full min-w-0 px-0.5">
                        <h4 className="text-[10px] sm:text-xs font-semibold text-slate-900 dark:text-white sm:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 sm:group-hover:text-amber-200 leading-tight line-clamp-2">
                          {student?.studentName || student?.name}
                        </h4>
                        <div className="text-[8px] sm:text-[11px] text-slate-500 dark:text-slate-400 sm:text-sky-200/65 sm:dark:text-sky-200/65 font-medium mt-0.5">
                          Std {formatClassNumber(student?.className)}
                        </div>
                      </div>

                      <div className="w-full pt-1.5 mt-1 border-t border-amber-100 dark:border-amber-950/60 sm:border-white/10 sm:dark:border-white/10 flex items-center justify-center gap-1">
                        <span className="text-[10px] sm:text-base font-bold text-amber-800 dark:text-amber-300 sm:text-amber-200">
                          {formatScore(student?.overallScore ?? student?.spr)} <span className="text-[8.5px] sm:text-xs font-semibold text-slate-500 sm:text-sky-200/60">pts</span>
                        </span>
                        <button
                          onClick={(e) => openReportModal(e, student)}
                          className="p-0.5 text-slate-400 sm:text-sky-200/40 hover:text-rose-600 sm:hover:text-rose-400 transition"
                          title="Report discrepancy"
                        >
                          <Flag className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Joint Rank 1 Cohort Recognition Pill Bar */}
              {(() => {
                const rank1Students = currentLeaderboardSource.filter((s) => s.rank === 1);
                if (rank1Students.length <= 1) return null;
                return (
                  <div className="mt-4 sm:mt-5 p-3.5 bg-amber-50/90 dark:bg-amber-950/30 sm:bg-amber-400/12 sm:dark:bg-amber-400/12 sm:backdrop-blur-xl border border-amber-200/90 dark:border-amber-900/50 sm:border-amber-300/30 sm:dark:border-amber-300/30 rounded-2xl max-w-4xl mx-auto text-center shadow-xs sm:shadow-lg animate-fade-in">
                    <div className="text-xs font-black text-amber-950 dark:text-amber-200 sm:text-amber-200 flex items-center justify-center space-x-1.5">
                      <span>🏆</span>
                      <span>
                        {rank1Students.length} Students Jointly Share 1st Rank ({formatScore(rank1Students[0]?.spr ?? 0)}{' '}
                        {leaderboardTab === 'ACTIVE' ? 'Active' : 'SPR'} Points)
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 mt-2">
                      {rank1Students.map((st) => (
                        <button
                          key={st.studentId}
                          onClick={() => handleStudentClick(st.studentId)}
                          className="inline-flex items-center space-x-1.5 px-3 py-1 bg-white dark:bg-slate-900 sm:bg-[#0B2342]/90 sm:dark:bg-[#0B2342]/90 border border-amber-300 dark:border-amber-800/80 sm:border-amber-300/40 sm:dark:border-amber-300/40 rounded-full text-xs font-bold text-slate-800 dark:text-slate-200 sm:text-white hover:bg-amber-100/80 dark:hover:bg-slate-800 sm:hover:bg-amber-400/20 shadow-2xs transition"
                        >
                          <span className="w-2 h-2 rounded-full bg-amber-500 sm:bg-amber-400" />
                          <span>{st.studentName || st.name}</span>
                          <span className="text-[10px] text-amber-800 dark:text-amber-300 sm:text-amber-200 font-semibold">Std {formatClassNumber(st.className)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </section>
          </ScrollReveal>
        )}

        {/* Section 2 (After Zoom on PC / Immediately on Mobile): Overview Leaderboard Section */}
        <ScrollReveal unlocked={heroCompleted} delay={60} direction="up">
          <section id="leaderboard-section" className="py-6 sm:py-12 px-3 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full space-y-4 sm:space-y-5 relative z-10">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div>
                <span className="px-2.5 sm:px-3 py-0.5 rounded-full text-[10px] sm:text-xs font-semibold bg-blue-100 dark:bg-blue-950/80 text-blue-900 dark:text-blue-300 border border-blue-200 dark:border-blue-800 sm:bg-sky-400/15 sm:dark:bg-sky-400/15 sm:text-sky-200 sm:dark:text-sky-200 sm:border-sky-300/30 sm:dark:border-sky-300/30">
                  {leaderboardTab === 'ACTIVE' ? '⚡ Active Window Standings' : 'Live Standings Overview'}
                </span>
                <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white sm:text-white tracking-tight mt-1 sm:mt-1.5">
                  {leaderboardTab === 'ACTIVE' ? 'Active Institutional Performers' : 'Top Institutional Performers'}
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 sm:text-sky-100/70 sm:dark:text-sky-100/70">
                  {leaderboardTab === 'ACTIVE'
                    ? `Students with active records in the ${
                        activeSettings?.mode === 'DATE' && activeSettings.customDate
                          ? `period since ${activeSettings.customDate}`
                          : `last ${activeSettings?.days || 30} days`
                      }.`
                    : 'Institution-wide overall SPR benchmarks.'}
                </p>
              </div>

              {/* Active Leaderboard Switcher */}
              <div className="flex items-center justify-center sm:mx-auto">
                <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800/90 sm:bg-[#081C36]/85 sm:dark:bg-[#081C36]/85 sm:backdrop-blur-xl rounded-2xl border border-slate-200/90 dark:border-slate-700/80 sm:border-sky-200/15 sm:dark:border-sky-200/15 shadow-xs sm:shadow-lg">
                  <button
                    type="button"
                    onClick={() => setLeaderboardTab('OVERALL')}
                    className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                      leaderboardTab === 'OVERALL'
                        ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 border border-slate-200/70 dark:border-slate-700/60 sm:bg-sky-400/20 sm:dark:bg-sky-400/20 sm:text-white sm:dark:text-white shadow-sm sm:border-sky-300/35 sm:dark:border-sky-300/35'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white sm:text-sky-100/65 sm:hover:text-white'
                    }`}
                  >
                    <Trophy className="w-3.5 h-3.5 sm:text-amber-300" />
                    <span>All-Time</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLeaderboardTab('ACTIVE')}
                    className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                      leaderboardTab === 'ACTIVE'
                        ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-white sm:from-amber-400 sm:to-amber-500 sm:text-slate-950 shadow-md shadow-amber-500/20 sm:shadow-amber-500/25'
                        : 'text-slate-600 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 sm:text-sky-100/65 sm:hover:text-amber-300'
                    }`}
                  >
                    <Zap className={`w-3.5 h-3.5 ${leaderboardTab === 'ACTIVE' ? 'text-amber-200 fill-amber-200 sm:text-slate-950 sm:fill-slate-950 animate-pulse' : 'text-amber-500 sm:text-amber-400'}`} />
                    <span>Active Leaderboard</span>
                    <span
                      className={`text-[9.5px] px-1.5 py-0.5 rounded-full font-black ${
                        leaderboardTab === 'ACTIVE'
                          ? 'bg-amber-700/70 text-white sm:bg-slate-950/20 sm:text-slate-950'
                          : 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 sm:bg-amber-400/15 sm:dark:bg-amber-400/15 sm:text-amber-200 sm:dark:text-amber-200 sm:border-amber-300/30 sm:dark:border-amber-300/30'
                      }`}
                    >
                      {activeSettings?.mode === 'DATE' && activeSettings.customDate
                        ? activeSettings.customDate.slice(5)
                        : `${activeSettings?.days || 30}d`}
                    </span>
                  </button>
                </div>
              </div>

              <Link
                href={leaderboardTab === 'ACTIVE' ? '/leaderboard?mode=active' : '/leaderboard'}
                className="hidden sm:inline-flex items-center space-x-1.5 text-xs font-bold text-amber-300 hover:text-amber-200 transition group self-start sm:self-center"
              >
                <span>Full Standings Page</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
              </Link>
            </div>

            {/* Active Mode Quick Banner */}
            {leaderboardTab === 'ACTIVE' && (
              <div className="bg-amber-50/90 dark:bg-amber-950/40 sm:bg-amber-400/12 sm:dark:bg-amber-400/12 sm:backdrop-blur-md border border-amber-200 dark:border-amber-800/60 sm:border-amber-300/30 sm:dark:border-amber-300/30 rounded-2xl p-3 text-xs animate-slide-down">
                <div className="flex items-center space-x-2 text-amber-900 dark:text-amber-300 sm:text-amber-100 sm:dark:text-amber-100">
                  <Zap className="w-4 h-4 text-amber-500 fill-amber-500 sm:text-amber-400 sm:fill-amber-400 shrink-0" />
                  <span>
                    <strong>Active Window Standings:</strong> Evaluated strictly from activities recorded in the{' '}
                    <span className="font-bold underline sm:text-amber-300">
                      {activeSettings?.mode === 'DATE' && activeSettings.customDate
                        ? `period since ${activeSettings.customDate}`
                        : `last ${activeSettings?.days || 30} days`}
                    </span>
                    {activeSettings?.cutoffDate && (
                      <span className="text-amber-700 dark:text-amber-400 sm:text-amber-200/80 text-[11px] ml-1">
                        (on or after {new Date(activeSettings.cutoffDate).toLocaleDateString()})
                      </span>
                    )}
                  </span>
                </div>
              </div>
            )}

            {/* Filter Toolbar (Search & Class Filter Only) */}
            <div className="bg-white dark:bg-slate-900 sm:bg-[#0A203B]/75 sm:dark:bg-[#0A203B]/75 sm:backdrop-blur-xl p-3 rounded-2xl border border-slate-200 dark:border-slate-800 sm:border-sky-200/15 sm:dark:border-sky-200/15 shadow-xs sm:shadow-lg grid grid-cols-1 sm:grid-cols-2 gap-2.5 relative z-30">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 sm:text-sky-200/60 absolute left-3 top-3" />
                <input
                  type="text"
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  placeholder="Search by student name..."
                  className="w-full pl-8 pr-3 py-1.5 sm:py-2 bg-slate-50 dark:bg-slate-800/70 sm:bg-[#07182E]/90 sm:dark:bg-[#07182E]/90 border border-slate-200 dark:border-slate-700/80 sm:border-sky-200/15 sm:dark:border-sky-200/15 rounded-xl text-xs text-slate-900 dark:text-slate-100 sm:text-white placeholder-slate-400 dark:placeholder-slate-500 sm:placeholder-sky-200/45 outline-none focus:ring-2 focus:ring-blue-600 sm:focus:ring-amber-400/40 sm:focus:border-amber-400/70 font-medium"
                />
              </div>

              {/* Mobile: previous light/dark select */}
              <div className="sm:hidden">
                <CustomSelect
                  value={selectedClass}
                  onChange={(val) => setSelectedClass(val)}
                  placeholder="Filter by Class (All)"
                  options={[
                    { value: '', label: 'Filter by Class (All)' },
                    ...classes.map((c) => ({
                      value: c.id,
                      label: c.name,
                    })),
                  ]}
                />
              </div>

              {/* PC: twilight sapphire dark select */}
              <div className="hidden sm:block dark">
                <CustomSelect
                  value={selectedClass}
                  onChange={(val) => setSelectedClass(val)}
                  placeholder="Filter by Class (All)"
                  triggerClassName="!bg-[#07182E]/90 !border-sky-200/15 hover:!border-amber-300/40 !text-white"
                  menuClassName="!bg-[#081D36] !border-sky-200/20"
                  options={[
                    { value: '', label: 'Filter by Class (All)' },
                    ...classes.map((c) => ({
                      value: c.id,
                      label: c.name,
                    })),
                  ]}
                />
              </div>
            </div>

            {/* Overview Leaderboard Table (No Horizontal Dragging on Mobile) */}
            <div className="bg-white dark:bg-slate-900 sm:bg-[#0A203B]/78 sm:dark:bg-[#0A203B]/78 sm:backdrop-blur-xl rounded-2xl border border-slate-200 dark:border-slate-800 sm:border-sky-200/15 sm:dark:border-sky-200/15 shadow-xs sm:shadow-2xl sm:shadow-black/30 overflow-hidden w-full">
              <div className="w-full">
                <table className="w-full table-fixed text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 sm:bg-[#07192F]/90 sm:dark:bg-[#07192F]/90 border-b border-slate-200 dark:border-slate-800 sm:border-white/10 sm:dark:border-white/10 text-slate-500 dark:text-slate-400 sm:text-sky-200/70 sm:dark:text-sky-200/70 uppercase tracking-wider font-semibold">
                    <tr>
                      <th className="py-2.5 sm:py-3.5 px-2 sm:px-4 w-9 sm:w-16 text-center">#</th>
                      <th className="py-2.5 sm:py-3.5 px-2 sm:px-4">Student</th>
                      <th className="py-2.5 sm:py-3.5 px-1 sm:px-4 w-10 sm:w-20 text-center">Class</th>
                      <th className="py-2.5 sm:py-3.5 px-2 sm:px-4 w-24 sm:w-32 text-right">
                        {leaderboardTab === 'ACTIVE' ? 'Active SPR' : 'SPR Points'}
                      </th>
                      <th className="py-2.5 sm:py-3.5 px-1 sm:px-3 w-8 sm:w-12 text-center" title="Report issue"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 sm:divide-white/[0.08] sm:dark:divide-white/[0.08]">
                    {isLoadingCurrentLeaderboard ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center">
                          <div className="sm:hidden">
                            <VideoLoader
                              size="md"
                              text={leaderboardTab === 'ACTIVE' ? 'Loading active standings...' : 'Loading live standings...'}
                              subtext="SPR Evaluation Platform"
                            />
                          </div>
                          <div className="hidden sm:block dark">
                            <VideoLoader
                              size="md"
                              text={leaderboardTab === 'ACTIVE' ? 'Loading active standings...' : 'Loading live standings...'}
                              subtext="SPR Evaluation Platform"
                            />
                          </div>
                        </td>
                      </tr>
                    ) : displayedLeaderboard.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500 dark:text-slate-400 sm:text-sky-100/65">
                          {leaderboardTab === 'ACTIVE'
                            ? 'No active student records found for the selected period.'
                            : 'No student records found matching the active filters.'}
                        </td>
                      </tr>
                    ) : (
                      displayedLeaderboard.map((row) => {
                        const isTop1 = row.rank === 1;
                        const isTop2 = row.rank === 2;
                        const isTop3 = row.rank === 3;
                        const studentDisplayName = row.studentName || row.name || 'Student';
                        const studentSprScore = formatScore(row.overallScore ?? row.spr);
                        const classNum = formatClassNumber(row.className);

                        return (
                          <tr
                            key={row.studentId}
                            onClick={() => handleStudentClick(row.studentId)}
                            className={`hover:bg-blue-50/50 dark:hover:bg-slate-800/50 sm:hover:bg-white/[0.06] sm:dark:hover:bg-white/[0.06] cursor-pointer transition-all duration-300 ease-out leaderboard-row-transition group ${
                              isTop1 ? 'bg-amber-50/20 dark:bg-amber-950/10 sm:bg-amber-400/[0.08] sm:dark:bg-amber-400/[0.08]' : ''
                            } ${(row as any)._isOvertaking ? 'bg-emerald-50/40 dark:bg-emerald-950/30 sm:bg-emerald-400/15' : ''}`}
                            title="Click to view full student profile and score origin breakdown"
                          >
                            <td className="py-2 sm:py-3.5 px-1.5 sm:px-4 text-center">
                              {isTop1 ? (
                                <span className="inline-flex items-center justify-center w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-amber-400 text-amber-950 sm:text-slate-950 font-black text-[10px] sm:text-xs shadow-xs animate-gold-glow rank-badge-transition">
                                  1
                                </span>
                              ) : isTop2 ? (
                                <span className="inline-flex items-center justify-center w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-slate-300 dark:bg-slate-700 sm:bg-slate-200/90 sm:dark:bg-slate-200/90 text-slate-800 dark:text-slate-200 sm:text-slate-900 sm:dark:text-slate-900 font-bold text-[10px] sm:text-xs rank-badge-transition">
                                  2
                                </span>
                              ) : isTop3 ? (
                                <span className="inline-flex items-center justify-center w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-amber-200 dark:bg-amber-700/60 sm:bg-amber-600/80 sm:dark:bg-amber-600/80 text-amber-900 dark:text-amber-200 sm:text-amber-50 sm:dark:text-amber-50 font-bold text-[10px] sm:text-xs rank-badge-transition">
                                  3
                                </span>
                              ) : (
                                <span className="text-slate-500 dark:text-slate-400 sm:text-sky-100/60 sm:dark:text-sky-100/60 font-semibold text-[11px] sm:text-xs inline-block rank-badge-transition">{row.rank}</span>
                              )}
                            </td>

                            <td className="py-2 sm:py-3.5 px-1.5 sm:px-4">
                              <div className="flex items-center space-x-2 sm:space-x-3 min-w-0">
                                <StudentAvatar photoUrl={row.photoUrl} name={studentDisplayName} size="sm" className="w-7 h-7 sm:w-8 sm:h-8 shrink-0" />
                                <div className="min-w-0 flex flex-col">
                                  <span className="font-bold text-slate-900 dark:text-slate-100 sm:text-white sm:dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 sm:group-hover:text-amber-300 transition-colors text-[11px] sm:text-xs leading-tight line-clamp-2">
                                    {studentDisplayName}
                                  </span>
                                  {leaderboardTab === 'ACTIVE' && (
                                    <span className="text-[9px] sm:text-[10px] text-amber-600 dark:text-amber-400 sm:text-amber-300 font-semibold flex items-center gap-1 mt-0.5">
                                      <Zap className="w-2.5 h-2.5 fill-amber-500 text-amber-500 sm:fill-amber-400 sm:text-amber-400 shrink-0" />
                                      <span>{row.activeRecordsCount || row.recordsCount || 0} activities in window</span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>

                            {/* Class column showing NUMBER ONLY (e.g., "8", "9", "10") */}
                            <td className="py-2 sm:py-3.5 px-1 sm:px-4 text-center font-bold text-slate-800 dark:text-slate-200 sm:text-sky-100">
                              <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 sm:bg-white/10 sm:dark:bg-white/10 text-slate-800 dark:text-slate-200 sm:text-sky-100 sm:dark:text-sky-100 text-[10px] sm:text-xs font-black">
                                {classNum}
                              </span>
                            </td>

                            <td className="py-2 sm:py-3.5 px-2 sm:px-4 text-right whitespace-nowrap">
                              <div className={`inline-flex items-center space-x-1 sm:space-x-1.5 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg sm:rounded-xl font-mono text-xs font-black shadow-2xs border transition-all group-hover:scale-105 ${
                                leaderboardTab === 'ACTIVE'
                                  ? 'bg-amber-50/80 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 sm:bg-amber-400/15 sm:dark:bg-amber-400/15 sm:border-amber-300/35 sm:dark:border-amber-300/35'
                                  : isTop1
                                  ? 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 sm:bg-amber-400/15 sm:dark:bg-amber-400/15 sm:border-amber-300/40 sm:dark:border-amber-300/40'
                                  : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 sm:bg-[#071A31]/90 sm:dark:bg-[#071A31]/90 sm:border-sky-200/15 sm:dark:border-sky-200/15'
                              }`}>
                                <span className={`score-odometer ${
                                  leaderboardTab === 'ACTIVE'
                                    ? 'text-amber-900 dark:text-amber-300 sm:text-amber-200 sm:dark:text-amber-200 font-black'
                                    : isTop1 ? 'text-amber-800 dark:text-amber-300 sm:text-amber-300 font-black' : isTop2 ? 'text-slate-800 dark:text-slate-200 sm:text-slate-100 font-black' : isTop3 ? 'text-amber-900 dark:text-amber-300 sm:text-amber-200 font-black' : 'text-blue-900 dark:text-blue-300 sm:text-sky-200 sm:dark:text-sky-200 font-extrabold'
                                }`}>
                                  {studentSprScore}
                                </span>
                                <span className={`text-[8.5px] sm:text-[9.5px] font-black uppercase px-1 py-0.2 rounded ${
                                  leaderboardTab === 'ACTIVE'
                                    ? 'bg-amber-500 text-white sm:bg-amber-400 sm:text-slate-950'
                                    : isTop1 ? 'bg-amber-400 dark:bg-amber-500 text-amber-950 sm:text-slate-950' : isTop2 ? 'bg-slate-300 dark:bg-slate-700 sm:bg-slate-200 sm:dark:bg-slate-200 text-slate-800 dark:text-slate-200 sm:text-slate-900 sm:dark:text-slate-900' : isTop3 ? 'bg-amber-300 dark:bg-amber-600 sm:bg-amber-500 text-amber-950 sm:text-slate-950' : 'bg-blue-100 dark:bg-blue-950 sm:bg-sky-400/20 sm:dark:bg-sky-400/20 text-blue-800 dark:text-blue-300 sm:text-sky-200 sm:dark:text-sky-200'
                                }`}>
                                  {leaderboardTab === 'ACTIVE' ? 'ACT' : 'PTS'}
                                </span>
                              </div>
                            </td>

                            {/* Report Icon Button */}
                            <td className="py-2 sm:py-3.5 px-1 sm:px-3 text-center">
                              <button
                                onClick={(e) => openReportModal(e, row)}
                                className="p-1 text-slate-300 dark:text-slate-600 sm:text-sky-200/35 hover:text-rose-600 dark:hover:text-rose-400 sm:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 sm:hover:bg-rose-500/15 rounded transition"
                                title="Report inaccuracy to administration"
                              >
                                <Flag className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* View Full Leaderboard (Opens full leaderboard in SAME tab) */}
              <div className="p-3 sm:p-3.5 bg-slate-50/90 dark:bg-slate-800/60 sm:bg-[#07192F]/85 sm:dark:bg-[#07192F]/85 border-t border-slate-200 dark:border-slate-800 sm:border-white/10 sm:dark:border-white/10 text-center">
                <Link
                  href={leaderboardTab === 'ACTIVE' ? '/leaderboard?mode=active' : '/leaderboard'}
                  className="inline-flex items-center justify-center space-x-2 px-5 py-2 sm:px-7 sm:py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white sm:bg-gradient-to-r sm:from-amber-400 sm:to-amber-500 sm:hover:from-amber-300 sm:hover:to-amber-400 sm:text-slate-950 text-xs font-bold sm:font-black shadow-md sm:shadow-lg sm:shadow-amber-500/20 transition-all duration-200 hover:scale-105 active:scale-95 btn-interactive w-full sm:w-auto"
                >
                  <span>
                    {leaderboardTab === 'ACTIVE'
                      ? `View Full Active Standings (${activeLeaderboardData.length} Students)`
                      : `View Full Leaderboard (${leaderboard.length} Students)`}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </section>
        </ScrollReveal>

        {/* Section 3 (After Zoom on PC / Immediately on Mobile): Latest News & Official Announcements Section */}
        <ScrollReveal unlocked={heroCompleted} delay={60} direction="up">
          <section id="updates-section" className="py-8 sm:py-14 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full space-y-6 relative z-10">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <span className="px-2.5 sm:px-3 py-0.5 rounded-full text-[10px] sm:text-xs font-semibold bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-800 sm:bg-amber-400/15 sm:dark:bg-amber-400/15 sm:text-amber-200 sm:dark:text-amber-200 sm:border-amber-300/30 sm:dark:border-amber-300/30 flex items-center space-x-1.5 w-fit">
                  <Megaphone className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 sm:text-amber-300" />
                  <span>Broadcasts & Circulars</span>
                </span>
                <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white sm:text-white tracking-tight mt-1 sm:mt-1.5">
                  Latest Updates & Announcements
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 sm:text-sky-100/70 sm:dark:text-sky-100/70">
                  Official bulletins, literary festival circulars, and assessment updates from Madin Excellence.
                </p>
              </div>

              <Link
                href="/updates"
                className="inline-flex items-center space-x-1.5 text-xs font-bold text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/40 border border-amber-200 dark:border-amber-800 sm:text-amber-200 sm:hover:text-slate-950 sm:bg-amber-400/15 sm:hover:bg-amber-400 sm:border-amber-300/30 px-3.5 py-2 rounded-xl transition shadow-2xs btn-interactive w-fit"
              >
                <span>More Updates ({newsUpdates.length > 0 ? 'All' : '0'})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {newsUpdates.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                {newsUpdates.map((item, idx) => (
                  <div
                    key={item.id}
                    onClick={() => setSelectedNews(item)}
                    className={`group cursor-pointer bg-white dark:bg-slate-900 sm:bg-[#0A203B]/78 sm:dark:bg-[#0A203B]/78 sm:backdrop-blur-xl rounded-2xl sm:rounded-3xl border border-slate-200/90 dark:border-slate-800 sm:border-sky-200/15 sm:dark:border-sky-200/15 hover:border-amber-400 dark:hover:border-amber-500/80 sm:hover:border-amber-300/50 p-3 sm:p-5 shadow-xs sm:shadow-xl sm:shadow-black/25 hover:shadow-xl sm:hover:shadow-amber-500/10 transition-all duration-300 flex flex-col justify-between space-y-3 relative overflow-hidden ${idx > 0 ? 'hidden sm:flex' : 'flex'}`}
                  >
                    <div className="space-y-2.5">
                      {item.imageUrl ? (
                        <div className="relative w-full h-40 sm:h-48 rounded-xl sm:rounded-2xl bg-slate-100 dark:bg-slate-800 sm:bg-[#07182E] sm:dark:bg-[#07182E] overflow-hidden border border-slate-200 dark:border-slate-700 sm:border-white/10">
                          <Image
                            src={item.imageUrl}
                            alt={item.title}
                            fill
                            className="object-cover group-hover:scale-105 transition duration-500"
                            unoptimized
                          />
                        </div>
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800 sm:bg-amber-400/15 sm:text-amber-300 sm:border-amber-300/30 flex items-center justify-center">
                          <Megaphone className="w-6 h-6" />
                        </div>
                      )}

                      <div className="flex items-center space-x-1.5 text-[10px] sm:text-xs text-slate-400 dark:text-slate-500 sm:text-sky-200/60 font-medium">
                        <Calendar className="w-3 h-3 text-amber-600 dark:text-amber-400 sm:text-amber-300 shrink-0" />
                        <span>
                          {new Date(item.publishedAt).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </span>
                      </div>

                      <h4 className="text-sm sm:text-base font-black text-slate-900 dark:text-white sm:text-white group-hover:text-amber-700 dark:group-hover:text-amber-400 sm:group-hover:text-amber-300 transition leading-snug">
                        {item.title}
                      </h4>

                      {item.subtitle && (
                        <p className="text-xs sm:text-sm text-blue-700 dark:text-blue-400 sm:text-sky-300 font-semibold leading-relaxed">
                          {item.subtitle}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 sm:border-white/10 flex items-center justify-between text-xs font-bold text-amber-700 dark:text-amber-400 sm:text-amber-300 group-hover:text-amber-800 dark:group-hover:text-amber-300 sm:group-hover:text-amber-200">
                      <span className="group-hover:underline">Read Full</span>
                      <div className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/60 group-hover:bg-amber-100 dark:group-hover:bg-amber-900/60 sm:bg-amber-400/15 sm:group-hover:bg-amber-400/25 flex items-center justify-center transition">
                        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-6 bg-white dark:bg-slate-900 sm:bg-[#0A203B]/75 sm:backdrop-blur-xl rounded-2xl border border-slate-200 dark:border-slate-800 sm:border-sky-200/15 text-center text-xs text-slate-400 sm:text-sky-200/60">
                No announcements posted at this time.
              </div>
            )}

            {/* More Updates Button */}
            <div className="text-center pt-2 pb-6">
              <Link
                href="/updates"
                className="inline-flex items-center justify-center space-x-2 px-6 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 sm:bg-sky-500/20 sm:hover:bg-sky-500/30 sm:border sm:border-sky-300/35 text-white text-xs font-bold shadow-md sm:shadow-lg transition-all duration-200 hover:scale-105 active:scale-95 btn-interactive"
              >
                <span>View All News & Updates</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </section>
        </ScrollReveal>
      </div>

      {/* Individual Student Status Dossier Modal */}
      {selectedStudentId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/70 backdrop-blur-sm overflow-y-auto animate-fade-in print:hidden">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full p-4 sm:p-8 shadow-2xl border border-slate-200 dark:border-slate-800 relative my-8 max-h-[90vh] overflow-y-auto animate-zoom-up">
            <button
              onClick={closeStudentDossier}
              className="absolute top-5 right-5 p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition"
            >
              <X className="w-5 h-5" />
            </button>

            {loadingProfile || !studentProfile ? (
              <div className="py-12 text-center">
                <VideoLoader size="lg" text="Loading Student Performance Dossier..." subtext="Madin School of Excellence" />
              </div>
            ) : (
              <div className="space-y-6">
                {/* Header Profile Card */}
                <div className="flex flex-col sm:flex-row items-center sm:items-start space-y-4 sm:space-y-0 sm:space-x-5 pb-6 border-b border-slate-100 dark:border-slate-800">
                  <StudentAvatar
                    photoUrl={studentProfile.student?.photoUrl}
                    name={studentProfile.student?.fullName || 'Student'}
                    size="xl"
                  />

                  <div className="text-center sm:text-left flex-1">
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 pb-0.5">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-blue-50 dark:bg-blue-950/70 text-blue-900 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                        SPR ID: {studentProfile.student?.sprStudentId || studentProfile.student?.studentId}
                      </span>
                      <div className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        <span>Verified Academic Profile</span>
                      </div>
                    </div>

                    <h3 className="text-xl font-black text-slate-900 dark:text-white mt-1">
                      {studentProfile.student?.fullName}
                    </h3>
                    <div className="text-xs text-slate-600 dark:text-slate-400 font-medium mt-0.5">
                      Standard: <span className="font-bold text-slate-900 dark:text-white">{formatClassNumber(studentProfile.student?.class?.name)}</span> {studentProfile.student?.division ? `(Division ${studentProfile.student?.division})` : ''}
                    </div>
                  </div>

                  {/* Overall SPR Badge */}
                  <div className="text-center bg-blue-600 text-white p-4 rounded-2xl shadow-md min-w-[120px]">
                    <div className="text-[10px] uppercase font-bold text-blue-100">Total SPR Points</div>
                    <div className="text-2xl font-black text-white mt-0.5 font-mono">
                      {formatScore(studentProfile.overallScore ?? studentProfile.overallSPR)} PTS
                    </div>
                    <div className="text-[10px] text-blue-200 mt-0.5">
                      Rank #{studentProfile.rank || 1} of {studentProfile.totalStudentsOverall || 1}
                    </div>
                  </div>
                </div>

                {/* Rank Stats Grid */}
                <div className="grid grid-cols-2 gap-3 text-center">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80">
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Class Rank</div>
                    <div className="text-base font-black text-slate-900 dark:text-white mt-0.5">
                      #{studentProfile.classRank || 1}{' '}
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 font-normal">/ {studentProfile.totalStudentsInClass || 1}</span>
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80">
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Total SPR Points</div>
                    <div className="text-base font-black text-blue-600 dark:text-blue-400 mt-0.5 font-mono">
                      {formatScore(studentProfile.overallScore ?? studentProfile.overallSPR)} pts
                    </div>
                  </div>
                </div>

                {/* Interactive Calculation Breakdown View Switcher */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between pb-1 border-b border-slate-100 dark:border-slate-800">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Performance & Points Breakdown
                    </h4>
                    <div className="flex items-center space-x-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-bold">
                      <button
                        onClick={() => setModalCalcTab('OVERALL')}
                        className={`px-2 py-1 rounded-md transition ${
                          modalCalcTab === 'OVERALL' ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-2xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        SPR Points
                      </button>
                      <button
                        onClick={() => setModalCalcTab('SUBJECTS')}
                        className={`px-2 py-1 rounded-md transition ${
                          modalCalcTab === 'SUBJECTS' ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-2xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Academic Marks
                      </button>
                      <button
                        onClick={() => setModalCalcTab('PROGRAMMES')}
                        className={`px-2 py-1 rounded-md transition ${
                          modalCalcTab === 'PROGRAMMES' ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-2xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Competitions
                      </button>
                    </div>
                  </div>

                  {/* 1. OVERALL SPR POINTS BREAKDOWN */}
                  {modalCalcTab === 'OVERALL' && (
                    <div className="space-y-3 animate-fade-in">
                      <div className="space-y-2">
                        {(studentProfile.categoryBreakdown || studentProfile.categoryScores || []).map((cat: any) => {
                          const pts = cat.earnedPoints ?? 0;
                          return (
                            <div key={cat.categoryId} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between text-xs">
                              <div className="space-y-0.5">
                                <span className="font-bold text-slate-900 dark:text-white">{cat.categoryName}</span>
                                <div className="text-[10px] text-slate-400 dark:text-slate-500">
                                  {cat.recordsCount || 0} valid record(s)
                                </div>
                              </div>
                              <div className="text-right">
                                <span className="font-mono font-extrabold text-blue-700 dark:text-blue-400 text-sm">
                                  +{typeof pts === 'number' ? pts.toLocaleString('en-US') : pts} pts
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 2. SUBJECT-WISE BREAKDOWN */}
                  {modalCalcTab === 'SUBJECTS' && (
                    <div className="space-y-2.5 animate-fade-in max-h-64 overflow-y-auto pr-1">
                      {studentProfile.subjectWiseRecords && studentProfile.subjectWiseRecords.length > 0 ? (
                        studentProfile.subjectWiseRecords.map((r: any, idx: number) => (
                          <div key={r.id || idx} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between text-xs hover:bg-slate-100/70 dark:hover:bg-slate-700/60 transition">
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm">{r.subjectName}</span>
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-100 dark:bg-blue-950/70 text-blue-900 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                                  Category: {r.categoryName}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                                Assessment: <span className="font-semibold text-slate-700 dark:text-slate-300">{r.examName || r.termName || 'Assessment'}</span>
                                {r.institutionName && <span className="ml-1.5 text-blue-700 dark:text-blue-400">• {r.institutionName}</span>}
                              </div>
                            </div>
                            <div className="text-right shrink-0 ml-3">
                              <div className="font-mono font-extrabold text-blue-700 dark:text-blue-400 text-sm sm:text-base">
                                {r.percentage.toFixed(1)}%
                              </div>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
                          No direct subject exam records found. Academic evaluations are normalized into Islamic and School percentages.
                        </div>
                      )}
                    </div>
                  )}

                  {/* 3. PROGRAMMES & FESTS BREAKDOWN */}
                  {modalCalcTab === 'PROGRAMMES' && (
                    <div className="space-y-2.5 animate-fade-in max-h-64 overflow-y-auto pr-1">
                      {studentProfile.programmeWiseRecords && studentProfile.programmeWiseRecords.length > 0 ? (
                        studentProfile.programmeWiseRecords.map((r: any, idx: number) => (
                          <div key={r.id || idx} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between text-xs hover:bg-slate-100/70 dark:hover:bg-slate-700/60 transition">
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm">{r.competitionName}</span>
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-100 dark:bg-purple-950/70 text-purple-900 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                                  Category: {r.categoryName}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                                Fest / Program: <span className="font-semibold text-slate-700 dark:text-slate-300">{r.festName}</span>
                                <span className="ml-1.5 text-slate-400">• Level: <span className="font-semibold text-slate-700 dark:text-slate-300">{r.levelName}</span></span>
                              </div>
                              {r.remarks && <div className="text-[10px] text-emerald-700 dark:text-emerald-400 italic">{r.remarks}</div>}
                            </div>
                            <div className="text-right shrink-0 ml-3">
                              <div className="font-mono font-extrabold text-purple-700 dark:text-purple-400 text-sm sm:text-base">
                                {r.percentage.toFixed(1)}%
                              </div>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
                          No direct festival records found. Literary & Program scores are aggregated in the overall SPR registry.
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Creative Hub Works */}
                {studentProfile.creativeWorks && studentProfile.creativeWorks.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Creative Hub Submissions ({studentProfile.creativeWorks.length})
                    </h4>
                    <div className="space-y-1.5">
                      {studentProfile.creativeWorks.map((work: any) => (
                        <div key={work.id} className="p-3 rounded-xl bg-purple-50/50 dark:bg-purple-950/30 border border-purple-100 dark:border-purple-900/50 flex items-center justify-between text-xs">
                          <div className="space-y-1">
                            <div className="flex items-center space-x-2">
                              <span className="font-bold text-slate-900 dark:text-white">{work.title}</span>
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-100 dark:bg-purple-950/70 text-purple-900 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                                Category: Creative Hub ({work.category?.name || 'Literary'})
                              </span>
                            </div>
                            {work.content && <div className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-1">{work.content}</div>}
                          </div>
                          <span className="font-bold text-purple-900 dark:text-purple-300 text-sm">{work.percentage ? `${work.percentage.toFixed(1)}%` : '100.0%'}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Modal Footer Actions (In SAME Tab) */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
                  <button
                    onClick={(e) => openReportModal(e, studentProfile)}
                    className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-600 dark:text-slate-300 hover:text-rose-700 dark:hover:text-rose-400 text-xs font-bold transition"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>Report Discrepancy</span>
                  </button>

                  <div className="flex items-center space-x-2">
                    <Link
                      href={`/student/${studentProfile.student?.id}`}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md transition flex items-center space-x-1"
                    >
                      <span>View Official Dossier</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Report Inaccuracy Modal */}
      <StudentReportModal
        isOpen={reportModalOpen}
        onClose={() => {
          setReportModalOpen(false);
          setReportingStudent(null);
        }}
        student={reportingStudent}
      />

      {/* News Detail Reader Modal */}
      <NewsDetailModal
        isOpen={!!selectedNews}
        news={selectedNews}
        onClose={() => setSelectedNews(null)}
      />

      {/* Programme / Competition / Exam Item Leaderboard Modal */}
      <ItemLeaderboardModal
        isOpen={itemLeaderboardModalOpen}
        onClose={() => {
          setItemLeaderboardModalOpen(false);
          setSelectedItemLeaderboard(null);
        }}
        item={selectedItemLeaderboard}
        onSelectStudent={(studentId) => {
          setItemLeaderboardModalOpen(false);
          openStudentDossier(studentId);
        }}
      />

      {/* First-Visit Institutional Notification Opt-In Banner */}
      <FirstVisitNotificationCard />

      {/* Permanent Public Footer */}
      <PublicFooter />
    </div>
  );
}
