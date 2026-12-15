'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  User,
  BookOpen,
  GraduationCap,
  Trophy,
  Sparkles,
  Feather,
  Library,
  Sliders,
  Award,
  Layers,
  BarChart3,
  Tv,
  Settings,
  X,
  ArrowRight,
  CalendarCheck,
  Coins,
  CheckSquare,
  ShoppingBag,
  Bell,
  FileText,
  ClipboardList,
  Trash2,
  Newspaper,
  Scale,
  FolderTree,
  CreditCard,
} from 'lucide-react';
import { StudentAvatar } from '@/components/ui/StudentAvatar';
import { getAcademicMasterData } from '@/lib/academic-client';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  isAdmin?: boolean;
}

interface SearchShortcut {
  title: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  category: string;
  keywords: string;
  adminOnly?: boolean;
}

export default function GlobalSearchModal({ isOpen, onClose, isAdmin = false }: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const [students, setStudents] = useState<any[]>([]);
  const [academicMaster, setAcademicMaster] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 80);
      setActiveIndex(0);
      if (isAdmin && !academicMaster) {
        getAcademicMasterData()
          .then((data: any) => {
            if (data) setAcademicMaster(data);
          })
          .catch(() => {});
      }
    } else {
      setQuery('');
      setStudents([]);
      setActiveIndex(0);
    }
  }, [isOpen, isAdmin, academicMaster]);

  useEffect(() => {
    if (!query.trim()) {
      setStudents([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        let res: Response;
        if (isAdmin) {
          res = await fetch(`/api/students?search=${encodeURIComponent(query.trim())}&limit=25`, {
            signal: controller.signal,
          });
          if (res.status === 401) {
            res = await fetch(`/api/public/search?q=${encodeURIComponent(query.trim())}`, {
              signal: controller.signal,
            });
          }
        } else {
          res = await fetch(`/api/public/search?q=${encodeURIComponent(query.trim())}`, {
            signal: controller.signal,
          });
        }

        const data = await res.json();
        if (data.students) {
          setStudents(data.students);
        }
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          console.error(err);
        }
      } finally {
        setLoading(false);
      }
    }, 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, isAdmin]);

  const navShortcuts: SearchShortcut[] = useMemo(
    () => [
      { title: 'Dashboard', path: '/dashboard', icon: BarChart3, category: 'Navigation', keywords: 'home overview kpi stats summary' },
      { title: 'Student Management & ID Cards', path: '/students', icon: User, category: 'Students', keywords: 'students roster directory id card bulk pdf a4 a3 profile' },
      { title: 'Bulk ID Card PDF Download', path: '/students', icon: CreditCard, category: 'Students', keywords: 'id card bulk pdf download print a4 a3 margin', adminOnly: true },
      { title: 'Bulk Excel Student Import', path: '/students/bulk-import', icon: Layers, category: 'Students', keywords: 'excel xlsx import upload students', adminOnly: true },
      { title: 'Student Details & Excel Sheet', path: '/admin/student-details', icon: FileText, category: 'Students', keywords: 'student details export sheet', adminOnly: true },
      { title: 'Points Adjustment (Bonus / Penalty)', path: '/admin/points-adjustment', icon: Scale, category: 'Scoring', keywords: 'points adjustment bonus deduct penalty manual', adminOnly: true },
      { title: "Islamic Studies (Jamiathul Hind / Ma'din)", path: '/academics/islamic', icon: BookOpen, category: 'Academics', keywords: 'islamic studies jamiathul hind madin academy marks bulk exam term' },
      { title: 'School Studies (Kerala / NCERT)', path: '/academics/school', icon: GraduationCap, category: 'Academics', keywords: 'school studies kerala ncert marks exam' },
      { title: 'Attendance Tracking', path: '/attendance', icon: CalendarCheck, category: 'Academics', keywords: 'attendance monthly islamic school percentage', adminOnly: true },
      { title: 'Field Collection', path: '/field-collection', icon: Coins, category: 'Finance & Cash', keywords: 'field collection cash wallet points', adminOnly: true },
      { title: 'Programs & Competitions', path: '/programs', icon: Trophy, category: 'Co-Curricular', keywords: 'programs competitions events prizes' },
      { title: 'Creative Hub (Articles, Poems)', path: '/creative-hub', icon: Sparkles, category: 'Co-Curricular', keywords: 'creative hub articles poems submissions' },
      { title: 'Literary Programs (Sahityotsav, Jamia Maharjan)', path: '/literary', icon: Feather, category: 'Co-Curricular', keywords: 'literary sahityotsav kalotsav mlit maharjan shastramela' },
      { title: 'Kuthbkhana', path: '/kuthbkhana', icon: BookOpen, category: 'Library', keywords: 'kuthbkhana kitab reading' },
      { title: 'Library / Reading (Imthiyaaz)', path: '/library', icon: Library, category: 'Library', keywords: 'library reading imthiyaaz books' },
      { title: 'Task Management', path: '/tasks', icon: CheckSquare, category: 'Operations', keywords: 'tasks assignments review approve', adminOnly: true },
      { title: 'Store & Redemptions', path: '/store', icon: ShoppingBag, category: 'Operations', keywords: 'store shop products wallet orders purchase', adminOnly: true },
      { title: 'Questionnaires & Surveys', path: '/admin/questionnaires', icon: ClipboardList, category: 'Operations', keywords: 'questionnaires surveys forms', adminOnly: true },
      { title: 'Brief Note Templates', path: '/admin/brief-notes', icon: FileText, category: 'Operations', keywords: 'brief notes templates', adminOnly: true },
      { title: 'Push Notifications (FCM)', path: '/admin/push-notifications', icon: Bell, category: 'Communications', keywords: 'push notifications fcm broadcast alert', adminOnly: true },
      { title: 'News & Updates Manager', path: '/updates/manage', icon: Newspaper, category: 'Communications', keywords: 'news updates announcements ticker', adminOnly: true },
      { title: 'Account Deletion Requests', path: '/admin/deletion-requests', icon: Trash2, category: 'Administration', keywords: 'deletion requests delete account', adminOnly: true },
      { title: 'Custom Categories Builder', path: '/categories', icon: Award, category: 'System', keywords: 'categories spr rules', adminOnly: true },
      { title: 'Subcategories Management', path: '/subcategories', icon: FolderTree, category: 'System', keywords: 'subcategories jamiathul madin kuthbkhana', adminOnly: true },
      { title: 'Weight Management & SPR Rules', path: '/weights', icon: Sliders, category: 'System', keywords: 'weights multiplier spr rules cash', adminOnly: true },
      { title: 'Leaderboards (Overall & Champions)', path: '/leaderboard', icon: Award, category: 'Reports', keywords: 'leaderboard rankings champions class stream' },
      { title: 'Institutional Analytics', path: '/analytics', icon: BarChart3, category: 'Reports', keywords: 'analytics charts performance trends' },
      { title: 'Live Display Board', path: '/display', icon: Tv, category: 'Reports', keywords: 'display tv live board' },
      { title: 'Settings & Master Data', path: '/settings', icon: Settings, category: 'System', keywords: 'settings master data terms classes camera permission', adminOnly: true },
    ],
    []
  );

  const visibleShortcuts = useMemo(
    () => navShortcuts.filter((s) => isAdmin || !s.adminOnly),
    [navShortcuts, isAdmin]
  );

  const filteredShortcuts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return visibleShortcuts.slice(0, isAdmin ? 8 : 6);
    const tokens = q.split(/\s+/).filter(Boolean);
    return visibleShortcuts.filter((s) => {
      const hay = `${s.title} ${s.category} ${s.keywords} ${s.path}`.toLowerCase();
      return tokens.every((t) => hay.includes(t));
    });
  }, [query, visibleShortcuts, isAdmin]);

  // Academic master matches (classes, exams, categories, subcategories) for Admin wide search
  const academicMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!isAdmin || !q || !academicMaster) return [];
    const results: Array<{ id: string; title: string; subtitle: string; path: string }> = [];

    (academicMaster.classes || []).forEach((cls: any) => {
      if ((cls.name || '').toLowerCase().includes(q)) {
        results.push({
          id: `cls-${cls.id}`,
          title: cls.name,
          subtitle: 'Class / Batch Roster',
          path: '/students',
        });
      }
    });

    (academicMaster.exams || []).forEach((ex: any) => {
      const name = ex.name || '';
      if (name.toLowerCase().includes(q)) {
        const isIslamic = ex.category?.code === 'ISLAMIC';
        results.push({
          id: `ex-${ex.id}`,
          title: name,
          subtitle: `${ex.category?.name || 'Academic'} Exam${ex.term?.name ? ` • ${ex.term.name}` : ''}`,
          path: isIslamic ? '/academics/islamic' : '/academics/school',
        });
      }
    });

    (academicMaster.categories || []).forEach((cat: any) => {
      if ((cat.name || '').toLowerCase().includes(q) || (cat.code || '').toLowerCase().includes(q)) {
        results.push({
          id: `cat-${cat.id}`,
          title: cat.name,
          subtitle: `Category (${cat.code}) • Weight ${cat.weight ?? 1}x`,
          path: `/leaderboard`,
        });
      }
      (cat.subcategories || []).forEach((sub: any) => {
        if ((sub.name || '').toLowerCase().includes(q) || (sub.code || '').toLowerCase().includes(q)) {
          results.push({
            id: `sub-${sub.id}`,
            title: sub.name,
            subtitle: `Subcategory of ${cat.name}`,
            path: cat.code === 'ISLAMIC' ? '/academics/islamic' : '/leaderboard',
          });
        }
      });
    });

    return results.slice(0, 12);
  }, [query, isAdmin, academicMaster]);

  // Flattened ordered items for keyboard navigation
  const flatItems = useMemo(() => {
    const items: Array<{ path: string }> = [];
    students.forEach((st) => {
      items.push({ path: isAdmin ? `/students/${st.id}` : `/student/${st.studentId || st.id}` });
    });
    academicMatches.forEach((am) => items.push({ path: am.path }));
    filteredShortcuts.forEach((sc) => items.push({ path: sc.path }));
    return items;
  }, [students, academicMatches, filteredShortcuts, isAdmin]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, students.length, filteredShortcuts.length, academicMatches.length]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (flatItems.length > 0 ? (prev + 1) % flatItems.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (flatItems.length > 0 ? (prev - 1 + flatItems.length) % flatItems.length : 0));
    } else if (e.key === 'Enter' && flatItems[activeIndex]) {
      e.preventDefault();
      router.push(flatItems[activeIndex].path);
      onClose();
    }
  };

  if (!isOpen) return null;

  let cursor = 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-12 sm:pt-20 px-4 bg-madin-950/60 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className={`relative w-full ${isAdmin ? 'max-w-3xl' : 'max-w-2xl'} bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Search Header */}
        <div className="flex items-center px-4 py-3.5 border-b border-slate-100">
          <Search className="w-5 h-5 text-slate-400 mr-3 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isAdmin
                ? 'Search students, SPR ID, classes, exams, categories, modules, or actions...'
                : 'Search students, schools, classes, modules, or actions... (Esc to exit)'
            }
            className="w-full text-base bg-transparent border-none outline-none text-slate-800 placeholder:text-slate-400 font-sans"
          />
          {loading && (
            <span className="text-[11px] font-semibold text-blue-600 mr-2 shrink-0">Searching...</span>
          )}
          {query && (
            <button onClick={() => setQuery('')} className="p-1 text-slate-400 hover:text-slate-600 mr-2">
              <X className="w-4 h-4" />
            </button>
          )}
          <kbd className="hidden sm:inline-block px-2 py-0.5 text-xs font-semibold text-slate-500 bg-slate-100 border border-slate-200 rounded">
            ESC
          </kbd>
        </div>

        {/* Results Container */}
        <div className="max-h-[70vh] overflow-y-auto p-3 space-y-4">
          {/* Students results */}
          {students.length > 0 && (
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 px-3 mb-2">
                Students ({students.length})
              </div>
              <div className="space-y-1">
                {students.map((st) => {
                  const idx = cursor++;
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={st.id}
                      onClick={() => {
                        router.push(isAdmin ? `/students/${st.id}` : `/student/${st.studentId || st.id}`);
                        onClose();
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-colors group ${
                        isActive ? 'bg-blue-50 ring-1 ring-blue-200' : 'hover:bg-blue-50'
                      }`}
                    >
                      <div className="flex items-center space-x-3">
                        <StudentAvatar
                          fullName={st.fullName}
                          photoUrl={st.photoUrl}
                          size="sm"
                          className="shadow-sm"
                        />
                        <div>
                          <div className="text-sm font-semibold text-slate-900 group-hover:text-blue-900 flex items-center space-x-2">
                            <span>{st.fullName}</span>
                            {(st.sprStudentId || st.studentId) && (
                              <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded bg-slate-100 text-slate-600">
                                {st.sprStudentId || st.studentId}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500">
                            {st.class?.name} • {st.school?.name} {st.division ? `(Div ${st.division})` : ''}
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-700 transition-transform group-hover:translate-x-1" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Academic Master Data matches */}
          {academicMatches.length > 0 && (
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 px-3 mb-2">
                Classes, Exams & Categories ({academicMatches.length})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {academicMatches.map((am) => {
                  const idx = cursor++;
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={am.id}
                      onClick={() => {
                        router.push(am.path);
                        onClose();
                      }}
                      className={`flex items-center justify-between px-3 py-2 rounded-xl text-left transition-colors group ${
                        isActive ? 'bg-emerald-50 ring-1 ring-emerald-200' : 'hover:bg-slate-100'
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="text-sm font-semibold text-slate-800 group-hover:text-emerald-900 truncate">
                          {am.title}
                        </div>
                        <div className="text-xs text-slate-400 truncate">{am.subtitle}</div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Navigation and shortcuts */}
          {filteredShortcuts.length > 0 && (
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 px-3 mb-2">
                {query.trim() ? `Modules & Quick Actions (${filteredShortcuts.length})` : 'Quick Jump'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {filteredShortcuts.map((item) => {
                  const Icon = item.icon;
                  const idx = cursor++;
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={`${item.path}-${item.title}`}
                      onClick={() => {
                        router.push(item.path);
                        onClose();
                      }}
                      className={`flex items-center space-x-3 px-3 py-2.5 rounded-xl text-left transition-colors group ${
                        isActive ? 'bg-slate-100 ring-1 ring-blue-200' : 'hover:bg-slate-100'
                      }`}
                    >
                      <div className="w-8 h-8 rounded-lg bg-slate-100 group-hover:bg-blue-100 text-slate-600 group-hover:text-blue-800 flex items-center justify-center transition-colors shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-slate-800 group-hover:text-blue-900 truncate">
                          {item.title}
                        </div>
                        <div className="text-xs text-slate-400">{item.category}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {query.trim() && students.length === 0 && academicMatches.length === 0 && filteredShortcuts.length === 0 && !loading && (
            <div className="py-10 text-center text-slate-500">
              <p className="text-sm">No results found for &ldquo;{query}&rdquo;</p>
              <p className="text-xs text-slate-400 mt-1">Try searching by student name, SPR ID, class, exam, or module.</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
          <span>Madin School of Excellence — SPR Platform</span>
          <span>↑↓ Navigate • Enter Open • ESC Dismiss</span>
        </div>
      </div>
    </div>
  );
}
