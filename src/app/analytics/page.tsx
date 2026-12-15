'use client';

import React, { useState, useEffect, useMemo } from 'react';
import AdminLayout from '@/components/layout/AdminLayout';
import StudentAvatar from '@/components/ui/StudentAvatar';
import { computeNextSelection } from '@/lib/selection-utils';
import {
  BarChart3,
  Coins,
  Wallet,
  ShoppingBag,
  Receipt,
  Search,
  Filter,
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Eye,
  X,
  Clock,
  Sparkles,
  TrendingUp,
  Award,
  Users,
  Building,
  GraduationCap,
  Calendar,
  Layers,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  HelpCircle,
  RefreshCw,
  Plus,
  Minus,
  CheckSquare,
  Trash2,
  AlertTriangle,
  Check,
  CreditCard,
  Sliders,
  ArrowDownLeft,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  LineChart,
  Line,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Legend,
} from 'recharts';
import VideoLoader from '@/components/ui/VideoLoader';

export default function AnalyticsPage() {
  const [activeTab, setActiveTab] = useState<'ACADEMIC' | 'FUNDS'>('ACADEMIC');

  // Academic Analytics State
  const [academicData, setAcademicData] = useState<any>(null);
  const [loadingAcademic, setLoadingAcademic] = useState(true);

  // Student Funds Analytics State
  const [fundData, setFundData] = useState<any>(null);
  const [loadingFunds, setLoadingFunds] = useState(true);

  // Fund List Controls (Arranged more cash to less by default)
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClassId, setSelectedClassId] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'OFFERED_DESC' | 'OFFERED_ASC' | 'BALANCE_DESC' | 'STORE_DESC' | 'NAME_ASC'>('OFFERED_DESC');

  // Selected Student for Detailed Fund Breakdown Modal
  const [selectedStudentForBreakdown, setSelectedStudentForBreakdown] = useState<any | null>(null);

  // Direct Cash Adjustment Modal in Fund Analytics
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [walletStudent, setWalletStudent] = useState<any | null>(null);
  const [walletCurrentBalance, setWalletCurrentBalance] = useState<number>(0);
  const [walletCurrentEarnings, setWalletCurrentEarnings] = useState<number>(0);
  const [walletLoadingBalance, setWalletLoadingBalance] = useState(false);
  const [walletAmount, setWalletAmount] = useState<string>('50');
  const [walletAction, setWalletAction] = useState<'ADD' | 'REDUCE'>('ADD');
  const [walletUpdateLifetimeEarnings, setWalletUpdateLifetimeEarnings] = useState<boolean>(true);
  const [walletNote, setWalletNote] = useState('');
  const [walletSubmitting, setWalletSubmitting] = useState(false);
  const [walletToast, setWalletToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Sub-tab under FUNDS: 'REGISTRY' (Student Fund Registry) | 'TRANSACTIONS' (Credited Transactions Ledger)
  const [fundSubTab, setFundSubTab] = useState<'REGISTRY' | 'TRANSACTIONS'>('REGISTRY');

  // Credited Transactions Ledger State
  const [creditedTransactions, setCreditedTransactions] = useState<any[]>([]);
  const [loadingTransactions, setLoadingTransactions] = useState(false);
  const [txSearchQuery, setTxSearchQuery] = useState('');
  const [txClassId, setTxClassId] = useState<string>('ALL');
  const [txType, setTxType] = useState<string>('ALL');
  const [txPage, setTxPage] = useState<number>(1);
  const [txLimit, setTxLimit] = useState<number>(50);
  const [txTotal, setTxTotal] = useState<number>(0);
  const [txTotalCreditedAmount, setTxTotalCreditedAmount] = useState<number>(0);
  const [txTotalPages, setTxTotalPages] = useState<number>(1);

  // Bulk Selection State
  const [selectedTxIds, setSelectedTxIds] = useState<string[]>([]);
  const [lastTxAnchorId, setLastTxAnchorId] = useState<string | null>(null);
  const [breakdownSelectedTxIds, setBreakdownSelectedTxIds] = useState<string[]>([]);
  const [lastBreakdownAnchorId, setLastBreakdownAnchorId] = useState<string | null>(null);

  // Add Cash / Earning Transaction Modal State
  const [addTxModalOpen, setAddTxModalOpen] = useState(false);
  const [addTxStudentId, setAddTxStudentId] = useState('');
  const [addTxAmount, setAddTxAmount] = useState('50');
  const [addTxType, setAddTxType] = useState<'EARNING' | 'ADJUSTMENT'>('EARNING');
  const [addTxDescription, setAddTxDescription] = useState('');
  const [addTxSubmitting, setAddTxSubmitting] = useState(false);

  // Deletion Modal State
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [txToDelete, setTxToDelete] = useState<any | null>(null); // null when bulk deleting selectedTxIds
  const [deletingTx, setDeletingTx] = useState(false);
  const [deleteToast, setDeleteToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const openCashModalForStudent = async (student: any) => {
    setWalletStudent(student);
    setWalletModalOpen(true);
    setWalletAmount('50');
    setWalletAction('ADD');
    setWalletUpdateLifetimeEarnings(true);
    setWalletNote('Administrative cash update via Fund Analytics');
    try {
      setWalletLoadingBalance(true);
      const res = await fetch(`/api/admin/wallet/adjust?studentId=${student.id}`);
      const data = await res.json();
      if (data.wallet) {
        setWalletCurrentBalance(Number(data.wallet.balance || 0));
        setWalletCurrentEarnings(Number(data.wallet.totalEarnings || student.totalCashOffered || 0));
      } else {
        setWalletCurrentBalance(student.currentWalletBalance || 0);
        setWalletCurrentEarnings(student.totalCashOffered || 0);
      }
    } catch {
      setWalletCurrentBalance(student.currentWalletBalance || 0);
      setWalletCurrentEarnings(student.totalCashOffered || 0);
    } finally {
      setWalletLoadingBalance(false);
    }
  };

  const handleSaveWalletAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walletStudent) return;
    const num = parseFloat(walletAmount);
    if (isNaN(num) || num <= 0) {
      alert('Please enter a valid cash amount');
      return;
    }

    try {
      setWalletSubmitting(true);
      const res = await fetch('/api/admin/wallet/adjust', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: walletStudent.id,
          action: walletAction,
          amount: num,
          note: walletNote.trim() || 'Direct administrative cash adjustment via Fund Analytics',
          updateTotalEarnings: walletUpdateLifetimeEarnings,
        }),
      });
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to adjust wallet cash');
      }

      setWalletModalOpen(false);
      setWalletStudent(null);
      setWalletToast({
        type: 'success',
        text: `Wallet cash successfully updated for ${walletStudent.fullName}. Fund ledgers refreshed!`,
      });
      setTimeout(() => setWalletToast(null), 4000);
      await fetchFundData();
    } catch (e: any) {
      console.error(e);
      alert(e.message || 'Error updating wallet cash');
    } finally {
      setWalletSubmitting(false);
    }
  };

  // Sync tab from URL query param if present (?tab=funds)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      if (tabParam === 'funds' || tabParam === 'fund' || tabParam === 'cash') {
        setActiveTab('FUNDS');
      }
    }
  }, []);

  // Fetch Academic Analytics
  useEffect(() => {
    fetch('/api/analytics')
      .then((res) => res.json())
      .then((json) => setAcademicData(json))
      .catch((err) => console.error('Academic analytics fetch error:', err))
      .finally(() => setLoadingAcademic(false));
  }, []);

  // Fetch Fund Analytics (with fresh parameter to bypass cache after updates)
  const fetchFundData = async () => {
    setLoadingFunds(true);
    try {
      const res = await fetch('/api/analytics/funds?fresh=true');
      const json = await res.json();
      setFundData(json);
      return json;
    } catch (err) {
      console.error('Fund analytics fetch error:', err);
      return null;
    } finally {
      setLoadingFunds(false);
    }
  };

  useEffect(() => {
    fetchFundData();
  }, []);

  // Fetch Credited Transactions with filters & pagination
  const fetchCreditedTransactions = async () => {
    try {
      setLoadingTransactions(true);
      const params = new URLSearchParams({
        q: txSearchQuery,
        classId: txClassId,
        type: txType,
        page: txPage.toString(),
        limit: txLimit.toString(),
      });
      const res = await fetch(`/api/admin/wallet/transactions?${params.toString()}`);
      const data = await res.json();
      if (data.transactions) {
        setCreditedTransactions(data.transactions);
        setTxTotal(data.total || 0);
        setTxTotalCreditedAmount(data.totalCreditedAmount || 0);
        setTxTotalPages(data.totalPages || 1);
      }
    } catch (err) {
      console.error('Error fetching credited transactions:', err);
    } finally {
      setLoadingTransactions(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'FUNDS') {
      fetchCreditedTransactions();
    }
  }, [activeTab, txClassId, txType, txPage, txLimit]);

  useEffect(() => {
    if (activeTab === 'FUNDS') {
      const handler = setTimeout(() => {
        setTxPage(1);
        fetchCreditedTransactions();
      }, 300);
      return () => clearTimeout(handler);
    }
  }, [txSearchQuery]);

  // Bulk selection helper memos
  const selectedTransactions = useMemo(() => {
    return creditedTransactions.filter((tx) => selectedTxIds.includes(tx.id));
  }, [creditedTransactions, selectedTxIds]);

  const selectedTotalAmount = useMemo(() => {
    return selectedTransactions.reduce((acc, tx) => acc + (Number(tx.amount) || 0), 0);
  }, [selectedTransactions]);

  const selectedStudentsMap = useMemo(() => {
    const map = new Map<string, { student: any; totalAmount: number; count: number }>();
    selectedTransactions.forEach((tx) => {
      const sId = tx.studentId;
      if (!map.has(sId)) {
        map.set(sId, {
          student: tx.student,
          totalAmount: 0,
          count: 0,
        });
      }
      const entry = map.get(sId)!;
      entry.totalAmount = Number((entry.totalAmount + (Number(tx.amount) || 0)).toFixed(2));
      entry.count += 1;
    });
    return map;
  }, [selectedTransactions]);

  const isAllPageSelected =
    creditedTransactions.length > 0 &&
    creditedTransactions.every((tx) => selectedTxIds.includes(tx.id));

  const toggleSelectAllPage = () => {
    if (isAllPageSelected) {
      const pageIds = new Set(creditedTransactions.map((tx) => tx.id));
      setSelectedTxIds((prev) => prev.filter((id) => !pageIds.has(id)));
    } else {
      const newIds = new Set([...selectedTxIds, ...creditedTransactions.map((tx) => tx.id)]);
      setSelectedTxIds(Array.from(newIds));
    }
  };

  const toggleSelectTx = (id: string, e?: React.MouseEvent | React.ChangeEvent) => {
    const orderedIds = creditedTransactions.map((tx) => tx.id);
    const mod = e && 'shiftKey' in e ? { shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey } : undefined;
    const { nextSelected, nextAnchor } = computeNextSelection(
      orderedIds,
      selectedTxIds,
      id,
      lastTxAnchorId,
      mod
    );
    setSelectedTxIds(nextSelected);
    setLastTxAnchorId(nextAnchor);
  };

  const toggleBreakdownTx = (id: string, e?: React.MouseEvent | React.ChangeEvent) => {
    const txs = (selectedStudentForBreakdown?.transactions || []).filter((t: any) => t.id);
    const orderedIds = txs.map((t: any) => t.id);
    const mod = e && 'shiftKey' in e ? { shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey } : undefined;
    const { nextSelected, nextAnchor } = computeNextSelection(
      orderedIds,
      breakdownSelectedTxIds,
      id,
      lastBreakdownAnchorId,
      mod
    );
    setBreakdownSelectedTxIds(nextSelected);
    setLastBreakdownAnchorId(nextAnchor);
  };

  const openAddTxModal = (studentId?: string) => {
    setAddTxStudentId(studentId || fundData?.students?.[0]?.id || '');
    setAddTxAmount('50');
    setAddTxType('EARNING');
    setAddTxDescription('');
    setAddTxModalOpen(true);
  };

  const handleCreateWalletTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(addTxAmount);
    if (!addTxStudentId || isNaN(amt) || amt === 0) {
      alert('Please select a student and enter a non-zero amount.');
      return;
    }
    try {
      setAddTxSubmitting(true);
      const res = await fetch('/api/admin/wallet/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: addTxStudentId,
          amount: amt,
          type: addTxType,
          description: addTxDescription.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to add transaction.');
      }
      setAddTxModalOpen(false);
      setDeleteToast({
        type: 'success',
        text: `Added ₹${amt.toFixed(2)} (${addTxType}) transaction successfully.`,
      });
      setTimeout(() => setDeleteToast(null), 5000);
      await Promise.all([fetchCreditedTransactions(), fetchFundData()]);
      if (selectedStudentForBreakdown) {
        setSelectedStudentForBreakdown(null);
      }
    } catch (err: any) {
      alert(err.message || 'Failed to add transaction.');
    } finally {
      setAddTxSubmitting(false);
    }
  };

  const handleConfirmDeleteTransactions = async () => {
    try {
      setDeletingTx(true);
      const idsToDelete = txToDelete ? [txToDelete.id] : selectedTxIds;
      if (idsToDelete.length === 0) return;

      const res = await fetch('/api/admin/wallet/transactions', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transactionIds: idsToDelete }),
      });
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || 'Failed to delete transaction(s)');
      }

      setDeleteModalOpen(false);
      setTxToDelete(null);
      setSelectedTxIds((prev) => prev.filter((id) => !idsToDelete.includes(id)));

      setDeleteToast({
        type: 'success',
        text: `Deleted ${data.deletedCount} transaction(s). ₹${Number(data.totalImpactAmount || data.totalDeductedAmount || 0).toFixed(2)} adjusted across wallet balances.`,
      });
      setTimeout(() => setDeleteToast(null), 5000);

      // Refresh both transactions and fund analytics
      await Promise.all([
        fetchCreditedTransactions(),
        fetchFundData(),
      ]);

      if (selectedStudentForBreakdown) {
        setSelectedStudentForBreakdown(null);
      }
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Error deleting transactions');
    } finally {
      setDeletingTx(false);
    }
  };

  // Filter and Sort Student Fund List
  const filteredAndSortedStudents = useMemo(() => {
    if (!fundData?.students || !Array.isArray(fundData.students)) return [];

    let list = fundData.students.filter((s: any) => {
      // Class Filter
      if (selectedClassId !== 'ALL' && s.classId !== selectedClassId) {
        return false;
      }
      // Search Filter (Name, SPR ID, Student ID)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const nameMatch = s.fullName?.toLowerCase().includes(q);
        const sprMatch = s.sprStudentId?.toLowerCase().includes(q);
        const codeMatch = s.studentId?.toLowerCase().includes(q);
        if (!nameMatch && !sprMatch && !codeMatch) return false;
      }
      return true;
    });

    // Sorting: default is arrangement with more cash to less
    list.sort((a: any, b: any) => {
      if (sortBy === 'OFFERED_DESC') {
        if (b.totalCashOffered !== a.totalCashOffered) return b.totalCashOffered - a.totalCashOffered;
        return a.fullName.localeCompare(b.fullName);
      }
      if (sortBy === 'OFFERED_ASC') {
        if (a.totalCashOffered !== b.totalCashOffered) return a.totalCashOffered - b.totalCashOffered;
        return a.fullName.localeCompare(b.fullName);
      }
      if (sortBy === 'BALANCE_DESC') {
        if (b.currentWalletBalance !== a.currentWalletBalance) return b.currentWalletBalance - a.currentWalletBalance;
        return b.totalCashOffered - a.totalCashOffered;
      }
      if (sortBy === 'STORE_DESC') {
        if (b.cashToStore !== a.cashToStore) return b.cashToStore - a.cashToStore;
        return b.totalCashOffered - a.totalCashOffered;
      }
      if (sortBy === 'NAME_ASC') {
        return a.fullName.localeCompare(b.fullName);
      }
      return 0;
    });

    return list;
  }, [fundData, searchQuery, selectedClassId, sortBy]);

  return (
    <AdminLayout>
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Top Header & Section Tabs */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-subtle">
          <div>
            <div className="flex items-center space-x-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-900 border border-blue-300">
                Institutional Analytics &amp; Fund Auditing
              </span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight mt-1 flex items-center space-x-2">
              {activeTab === 'FUNDS' ? (
                <>
                  <Coins className="w-5 h-5 text-emerald-600" />
                  <span>Student Fund &amp; Cash Analysis</span>
                </>
              ) : (
                <>
                  <BarChart3 className="w-5 h-5 text-madin-900" />
                  <span>Multi-Dimensional Performance Analytics</span>
                </>
              )}
            </h2>
            <p className="text-xs text-slate-500">
              {activeTab === 'FUNDS'
                ? 'Detailed cash offered, personal wallet holdings, and store fund contributions for each student.'
                : 'Comparative insights across cohorts, syllabus wings, and institutional schools.'}
            </p>
          </div>

          {/* Section Navigation Tabs */}
          <div className="flex items-center bg-slate-100/80 p-1.5 rounded-2xl border border-slate-200 self-start md:self-auto">
            <button
              type="button"
              onClick={() => setActiveTab('ACADEMIC')}
              className={`px-4 py-2 rounded-xl font-bold text-xs transition cursor-pointer flex items-center space-x-2 ${
                activeTab === 'ACADEMIC'
                  ? 'bg-madin-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Academic Analytics</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('FUNDS')}
              className={`px-4 py-2 rounded-xl font-bold text-xs transition cursor-pointer flex items-center space-x-2 ${
                activeTab === 'FUNDS'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <Coins className="w-3.5 h-3.5 text-emerald-300" />
              <span>Student Fund Analysis</span>
              <span className="ml-1 px-1.5 py-0.2 rounded text-[9px] font-black uppercase tracking-wider bg-emerald-500/30 text-white">
                Live
              </span>
            </button>
          </div>
        </div>

        {/* ============================================================== */}
        {/* TAB 1: ACADEMIC & SPR PERFORMANCE ANALYTICS                    */}
        {/* ============================================================== */}
        {activeTab === 'ACADEMIC' && (
          <>
            {loadingAcademic ? (
              <div className="py-24 flex items-center justify-center">
                <VideoLoader
                  size="xl"
                  text="Loading Analytics & Performance Metrics..."
                  subtext="Aggregating multi-dimensional student performance analytics and cohort trends"
                  showProgress={true}
                />
              </div>
            ) : (
              <div className="space-y-6">
                {/* Top Summary Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-subtle">
                    <span className="text-[10px] uppercase font-bold text-slate-400">Institutional Average</span>
                    <div className="text-2xl font-black text-slate-900 mt-1">{academicData?.kpi?.overallAverageSPR}%</div>
                    <span className="text-[10px] text-emerald-600 font-semibold">Across all cohorts</span>
                  </div>

                  <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-subtle">
                    <span className="text-[10px] uppercase font-bold text-slate-400">Total Enrolled Cohort</span>
                    <div className="text-2xl font-black text-slate-900 mt-1">{academicData?.kpi?.totalStudents}</div>
                    <span className="text-[10px] text-slate-500 font-medium">5 Classes in Campus</span>
                  </div>

                  <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-subtle">
                    <span className="text-[10px] uppercase font-bold text-slate-400">Evaluated Records</span>
                    <div className="text-2xl font-black text-slate-900 mt-1">{academicData?.kpi?.totalPerformanceRecords}</div>
                    <span className="text-[10px] text-amber-600 font-semibold">Exams, Attendances &amp; Drives</span>
                  </div>

                  <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-subtle">
                    <span className="text-[10px] uppercase font-bold text-slate-400">Published Works</span>
                    <div className="text-2xl font-black text-slate-900 mt-1">{academicData?.kpi?.totalCreativeWorks}</div>
                    <span className="text-[10px] text-purple-600 font-semibold">Creative Hub Submissions</span>
                  </div>
                </div>

                {/* 2-Column Comparative Charts */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Class-wise Comparison */}
                  <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-subtle space-y-4">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Class-wise Performance Average</h3>
                      <p className="text-xs text-slate-500">Benchmark comparison from Class 8 to Class +2</p>
                    </div>

                    <div className="h-64 w-full">
                      {academicData?.classPerformance ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={academicData.classPerformance} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                            <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                            <YAxis domain={[60, 100]} tick={{ fontSize: 11, fill: '#64748B' }} unit="%" />
                            <Tooltip
                              formatter={(val: any) => [`${val}%`, 'Average SPR']}
                              contentStyle={{ backgroundColor: '#0A2540', borderRadius: '10px', color: '#fff', fontSize: '12px' }}
                            />
                            <Bar dataKey="averageSPR" fill="#0A2540" radius={[6, 6, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="h-full flex items-center justify-center">
                          <VideoLoader size="md" text="Loading class comparison..." subtext="Analyzing academic cohorts" />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* School-wise Comparison */}
                  <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-subtle space-y-4">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">School-wise Performance Comparison</h3>
                      <p className="text-xs text-slate-500">Comparing average SPR ratings across schools</p>
                    </div>

                    <div className="h-64 w-full">
                      {academicData?.schoolPerformance ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={academicData.schoolPerformance} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                            <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#64748B' }} />
                            <YAxis domain={[60, 100]} tick={{ fontSize: 11, fill: '#64748B' }} unit="%" />
                            <Tooltip
                              formatter={(val: any) => [`${val}%`, 'School Average SPR']}
                              contentStyle={{ backgroundColor: '#0A2540', borderRadius: '10px', color: '#fff', fontSize: '12px' }}
                            />
                            <Bar dataKey="averageSPR" fill="#D4AF37" radius={[6, 6, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="h-full flex items-center justify-center">
                          <VideoLoader size="md" text="Loading school comparison..." subtext="Analyzing participating schools" />
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Category Radar / Breakdown */}
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-subtle space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Category Percentage Distribution</h3>
                    <p className="text-xs text-slate-500">Average scores across Islamic, School, Programs, Creative, Literary, and Reading</p>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-2">
                    {academicData?.categoryPerformance?.map((cat: any) => (
                      <div key={cat.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 text-center space-y-1">
                        <div className="text-[11px] font-bold text-slate-500 truncate">{cat.name}</div>
                        <div className="text-xl font-black text-slate-900">{cat.averagePercentage}%</div>
                        <div className="text-[10px] font-semibold text-gold-700 bg-gold-50 py-0.5 rounded">
                          {cat.defaultWeight}% Weight
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* ============================================================== */}
        {/* TAB 2: DETAILED STUDENT FUND & CASH ANALYSIS                  */}
        {/* ============================================================== */}
        {activeTab === 'FUNDS' && (
          <>
            {loadingFunds ? (
              <div className="py-24 flex items-center justify-center">
                <VideoLoader
                  size="xl"
                  text="Loading Student Fund Analysis & Ledgers..."
                  subtext="Calculating cash offered, personal wallet balances, and store contributions"
                  showProgress={true}
                />
              </div>
            ) : (
              <div className="space-y-6">
                {/* 4 Primary Institutional Fund KPI Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* 1. Cash Offered (Total Lifetime Earnings) */}
                  <div className="bg-gradient-to-br from-emerald-950 via-slate-900 to-emerald-900 text-white p-5 rounded-2xl border border-emerald-500/30 shadow-xl relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-28 h-28 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black uppercase tracking-wider text-emerald-300 flex items-center space-x-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Total Cash Offered</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        {fundData?.kpi?.studentsWithEarnings || 0} Students
                      </span>
                    </div>
                    <div className="text-3xl font-black tracking-tight text-white mt-2">
                      ₹{Number(fundData?.kpi?.totalCashOffered || 0).toFixed(2)}
                    </div>
                    <p className="text-[11px] text-emerald-200/80 mt-1 font-medium">
                      Lifetime earnings credited from all records on/after Nov 1
                    </p>
                  </div>

                  {/* 2. Total Cash to Store */}
                  <div className="bg-gradient-to-br from-indigo-950 via-slate-900 to-indigo-900 text-white p-5 rounded-2xl border border-indigo-500/30 shadow-xl relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-28 h-28 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black uppercase tracking-wider text-indigo-300 flex items-center space-x-1.5">
                        <ShoppingBag className="w-3.5 h-3.5 text-indigo-400" />
                        <span>Cash Contributed to Store</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                        Campus Store
                      </span>
                    </div>
                    <div className="text-3xl font-black tracking-tight text-white mt-2">
                      ₹{Number(fundData?.kpi?.totalCashToStore || 0).toFixed(2)}
                    </div>
                    <p className="text-[11px] text-indigo-200/80 mt-1 font-medium">
                      Student funds transferred for institutional store purchases
                    </p>
                  </div>

                  {/* 3. Current Wallet Balance */}
                  <div className="bg-gradient-to-br from-blue-950 via-slate-900 to-slate-900 text-white p-5 rounded-2xl border border-blue-500/30 shadow-xl relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-28 h-28 bg-blue-500/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black uppercase tracking-wider text-blue-300 flex items-center space-x-1.5">
                        <Wallet className="w-3.5 h-3.5 text-blue-400" />
                        <span>Current Wallet Balance</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                        Liquid
                      </span>
                    </div>
                    <div className="text-3xl font-black tracking-tight text-white mt-2">
                      ₹{Number(fundData?.kpi?.totalWalletBalance || 0).toFixed(2)}
                    </div>
                    <p className="text-[11px] text-blue-200/80 mt-1 font-medium">
                      Active available balance held in student personal wallets
                    </p>
                  </div>

                  {/* 4. Available Store Fund */}
                  <div className="bg-gradient-to-br from-amber-950 via-slate-900 to-slate-900 text-white p-5 rounded-2xl border border-amber-500/30 shadow-xl relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-28 h-28 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black uppercase tracking-wider text-amber-300 flex items-center space-x-1.5">
                        <Receipt className="w-3.5 h-3.5 text-amber-400" />
                        <span>Available Store Fund</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        Redeemable
                      </span>
                    </div>
                    <div className="text-3xl font-black tracking-tight text-white mt-2">
                      ₹{Number(fundData?.kpi?.totalAvailableStoreFund || 0).toFixed(2)}
                    </div>
                    <p className="text-[11px] text-amber-200/80 mt-1 font-medium">
                      ₹{Number(fundData?.kpi?.totalStoreFundUsed || 0).toFixed(2)} redeemed at campus store
                    </p>
                  </div>
                </div>

                {/* Secondary Visual Charts: Class Fund Comparison & Category Distribution */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Class-wise Cash Offered Breakdown Chart */}
                  <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200 shadow-subtle space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
                          <BarChart3 className="w-4 h-4 text-emerald-600" />
                          <span>Class-wise Cash Offered &amp; Wallet Holdings</span>
                        </h3>
                        <p className="text-xs text-slate-500">Aggregate funds credited across Class 8, 9, 10, +1, +2</p>
                      </div>
                      <button
                        type="button"
                        onClick={fetchFundData}
                        title="Refresh data"
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-500 transition cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="h-64 w-full">
                      {fundData?.classFunds ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={fundData.classFunds} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                            <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                            <YAxis tick={{ fontSize: 11, fill: '#64748B' }} unit="₹" />
                            <Tooltip
                              formatter={(val: any, name: any) => [
                                `₹${Number(val).toFixed(2)}`,
                                name === 'totalCashOffered' ? 'Total Cash Offered' : 'Wallet Balance',
                              ]}
                              contentStyle={{ backgroundColor: '#0A2540', borderRadius: '10px', color: '#fff', fontSize: '12px' }}
                            />
                            <Bar dataKey="totalCashOffered" name="Cash Offered" fill="#059669" radius={[6, 6, 0, 0]} />
                            <Bar dataKey="totalWalletBalance" name="Wallet Balance" fill="#2563EB" radius={[6, 6, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="h-full flex items-center justify-center">
                          <VideoLoader size="md" text="Loading class fund statistics..." />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Category-wise Cash Generation */}
                  <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-subtle space-y-4">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
                        <Coins className="w-4 h-4 text-emerald-600" />
                        <span>Cash by Category</span>
                      </h3>
                      <p className="text-xs text-slate-500">Distribution of cash earned per domain</p>
                    </div>

                    <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                      {fundData?.categoryDistribution?.filter((c: any) => c.amount > 0).length === 0 ? (
                        <div className="py-12 text-center text-xs text-slate-400">
                          No category earnings recorded yet.
                        </div>
                      ) : (
                        fundData?.categoryDistribution
                          ?.filter((c: any) => c.amount > 0)
                          .sort((a: any, b: any) => b.amount - a.amount)
                          .map((cat: any) => (
                            <div
                              key={cat.code}
                              className="p-2.5 rounded-xl border border-slate-100 bg-slate-50/70 hover:bg-slate-100/70 transition flex items-center justify-between"
                            >
                              <div className="min-w-0 pr-2">
                                <div className="text-xs font-bold text-slate-900 truncate">{cat.name}</div>
                                <div className="text-[10px] text-slate-500 font-mono">
                                  {Number(cat.points).toFixed(1)} pts
                                </div>
                              </div>
                              <span className="font-mono font-black text-xs text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 whitespace-nowrap">
                                ₹{Number(cat.amount).toFixed(2)}
                              </span>
                            </div>
                          ))
                      )}
                    </div>
                  </div>
                </div>

                {/* Sub-tab Navigation: Registry vs Transactions Management */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-2.5 rounded-2xl border border-slate-200 shadow-subtle">
                  <div className="flex items-center space-x-1 p-1 bg-slate-100 rounded-xl w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => setFundSubTab('REGISTRY')}
                      className={`flex-1 sm:flex-initial px-4 py-2 rounded-lg font-bold text-xs transition cursor-pointer flex items-center justify-center space-x-2 ${
                        fundSubTab === 'REGISTRY'
                          ? 'bg-white text-emerald-800 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Users className="w-4 h-4 text-emerald-600" />
                      <span>Student Fund Registry</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800">
                        {filteredAndSortedStudents.length}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFundSubTab('TRANSACTIONS');
                        fetchCreditedTransactions();
                      }}
                      className={`flex-1 sm:flex-initial px-4 py-2 rounded-lg font-bold text-xs transition cursor-pointer flex items-center justify-center space-x-2 ${
                        fundSubTab === 'TRANSACTIONS'
                          ? 'bg-white text-rose-800 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Receipt className="w-4 h-4 text-rose-600" />
                      <span>Wallet Transactions Ledger</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800">
                        {txTotal}
                      </span>
                    </button>
                  </div>

                  {/* Quick Context Summary */}
                  <div className="text-xs text-slate-500 px-2 flex items-center space-x-2">
                    {fundSubTab === 'REGISTRY' ? (
                      <span>Arranged by cash offered (more to less)</span>
                    ) : (
                      <span className="text-rose-700 font-semibold flex items-center space-x-1">
                        <Sparkles className="w-3.5 h-3.5 text-rose-500" />
                        <span>Audit and delete any transaction from wallet history</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* VIEW A: RANKED STUDENT FUND LIST (MORE CASH TO LESS) */}
                {fundSubTab === 'REGISTRY' ? (
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-subtle overflow-hidden">
                    {/* Header & Controls Bar */}
                    <div className="p-5 border-b border-slate-100 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <h3 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                            <Coins className="w-5 h-5 text-emerald-600" />
                            <span>Student Fund Registry &amp; Wallet Breakdown</span>
                          </h3>
                          <p className="text-xs text-slate-500">
                            Arrangement of students with <strong className="text-emerald-700">more cash to less</strong>. Click any student for detailed activity ledger.
                          </p>
                        </div>

                        <div className="flex items-center space-x-2">
                          <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            {filteredAndSortedStudents.length} Students Listed
                          </span>
                        </div>
                      </div>

                      {/* Filter & Sort Bar */}
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2">
                        {/* Search Bar */}
                        <div className="sm:col-span-5 relative">
                          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search student by name, SPR ID (e.g. SPR0102)..."
                            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                          {searchQuery && (
                            <button
                              type="button"
                              onClick={() => setSearchQuery('')}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {/* Class Filter Dropdown */}
                        <div className="sm:col-span-3">
                          <select
                            value={selectedClassId}
                            onChange={(e) => setSelectedClassId(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                          >
                            <option value="ALL">All Classes (8 to +2)</option>
                            {fundData?.classes?.map((cls: any) => (
                              <option key={cls.id} value={cls.id}>
                                {cls.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Sort Selector */}
                        <div className="sm:col-span-4">
                          <select
                            value={sortBy}
                            onChange={(e: any) => setSortBy(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                          >
                            <option value="OFFERED_DESC">More Cash Offered to Less (Default)</option>
                            <option value="OFFERED_ASC">Less Cash Offered to More</option>
                            <option value="BALANCE_DESC">Highest Current Wallet Balance</option>
                            <option value="STORE_DESC">Highest Cash to Store</option>
                            <option value="NAME_ASC">Student Name (A to Z)</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    {/* List of Students */}
                    {filteredAndSortedStudents.length === 0 ? (
                      <div className="py-16 text-center space-y-2">
                        <HelpCircle className="w-8 h-8 text-slate-300 mx-auto" />
                        <div className="text-sm font-bold text-slate-700">No students matched the filter</div>
                        <div className="text-xs text-slate-400">Try clearing the search query or class filter.</div>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px] tracking-wider">
                              <th className="py-3 px-4 w-12 text-center">Rank</th>
                              <th className="py-3 px-4">Student</th>
                              <th className="py-3 px-4 text-right">Cash Offered (Total)</th>
                              <th className="py-3 px-4 text-right">Wallet Balance</th>
                              <th className="py-3 px-4 text-right">Cash to Store</th>
                              <th className="py-3 px-4 text-right">Store Available</th>
                              <th className="py-3 px-4 text-center">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredAndSortedStudents.map((s: any, idx: number) => {
                              const isTop1 = idx === 0 && sortBy === 'OFFERED_DESC';
                              const isTop2 = idx === 1 && sortBy === 'OFFERED_DESC';
                              const isTop3 = idx === 2 && sortBy === 'OFFERED_DESC';

                              return (
                                <tr
                                  key={s.id}
                                  className={`hover:bg-emerald-50/40 transition group cursor-pointer ${
                                    isTop1 ? 'bg-amber-50/20' : ''
                                  }`}
                                  onClick={() => setSelectedStudentForBreakdown(s)}
                                >
                                  {/* Rank */}
                                  <td className="py-3.5 px-4 text-center">
                                    {isTop1 ? (
                                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 font-black text-xs shadow-sm">
                                        1
                                      </span>
                                    ) : isTop2 ? (
                                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-300 text-slate-800 font-black text-xs">
                                        2
                                      </span>
                                    ) : isTop3 ? (
                                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-700/70 text-white font-black text-xs">
                                        3
                                      </span>
                                    ) : (
                                      <span className="font-mono font-bold text-slate-400 text-xs">
                                        #{idx + 1}
                                      </span>
                                    )}
                                  </td>

                                  {/* Student Info */}
                                  <td className="py-3.5 px-4">
                                    <div className="flex items-center space-x-3">
                                      <StudentAvatar photoUrl={s.photoUrl} name={s.fullName} size="sm" className="w-9 h-9 border border-slate-300" />
                                      <div className="min-w-0">
                                        <div className="font-bold text-slate-900 group-hover:text-emerald-700 transition truncate text-xs sm:text-sm">
                                          {s.fullName}
                                        </div>
                                        <div className="text-[10px] text-slate-500 flex items-center space-x-1.5 font-mono">
                                          <span className="font-bold text-slate-700">{s.sprStudentId}</span>
                                          <span>•</span>
                                          <span>{s.className}</span>
                                          {s.division && <span>({s.division})</span>}
                                        </div>
                                      </div>
                                    </div>
                                  </td>

                                  {/* Cash Offered (Total Earnings) */}
                                  <td className="py-3.5 px-4 text-right">
                                    <div className="font-mono font-black text-sm text-emerald-700">
                                      ₹{s.totalCashOffered.toFixed(2)}
                                    </div>
                                    <span className="text-[9.5px] font-semibold text-slate-400">
                                      {s.categoryBreakdown?.length || 0} categories
                                    </span>
                                  </td>

                                  {/* Wallet Balance */}
                                  <td className="py-3.5 px-4 text-right">
                                    <div className="font-mono font-bold text-xs text-blue-700">
                                      ₹{s.currentWalletBalance.toFixed(2)}
                                    </div>
                                    <span className="text-[9.5px] text-slate-400">Liquid</span>
                                  </td>

                                  {/* Cash to Store */}
                                  <td className="py-3.5 px-4 text-right">
                                    <span
                                      className={`px-2 py-0.5 rounded font-mono font-bold text-xs inline-block ${
                                        s.cashToStore > 0
                                          ? 'bg-indigo-100 text-indigo-900 border border-indigo-200'
                                          : 'text-slate-400'
                                      }`}
                                    >
                                      ₹{s.cashToStore.toFixed(2)}
                                    </span>
                                  </td>

                                  {/* Available Store Fund */}
                                  <td className="py-3.5 px-4 text-right">
                                    <div className="font-mono font-semibold text-xs text-slate-700">
                                      ₹{s.availableStoreFund.toFixed(2)}
                                    </div>
                                    {s.storeFundUsed > 0 && (
                                      <span className="text-[9px] text-amber-600 font-mono block">
                                        Used: ₹{s.storeFundUsed.toFixed(2)}
                                      </span>
                                    )}
                                  </td>

                                  {/* Action */}
                                  <td className="py-3.5 px-4 text-center">
                                    <div className="flex items-center justify-center space-x-1.5">
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openCashModalForStudent(s);
                                        }}
                                        className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 transition cursor-pointer flex items-center space-x-1"
                                        title="Add or Reduce Cash Balance"
                                      >
                                        <Wallet className="w-3.5 h-3.5 text-amber-600" />
                                        <span>Adjust Cash</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setSelectedStudentForBreakdown(s);
                                        }}
                                        className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition cursor-pointer flex items-center space-x-1"
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                        <span>Details</span>
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ) : (
                  /* VIEW B: ALL WALLET TRANSACTIONS LEDGER & BULK DELETE */
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-subtle overflow-hidden space-y-0">
                    {/* Header & Controls Bar */}
                    <div className="p-5 border-b border-slate-100 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <h3 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                            <Receipt className="w-5 h-5 text-rose-600" />
                            <span>Wallet Transactions Ledger &amp; Management</span>
                          </h3>
                          <p className="text-xs text-slate-500">
                            Search, audit, and delete individual or bulk transactions across entire wallet history. Deletions accurately reverse balances, lifetime earnings, or store transfers.
                          </p>
                        </div>

                        <div className="flex items-center space-x-2">
                          <button
                            type="button"
                            onClick={() => openAddTxModal()}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition cursor-pointer flex items-center space-x-1.5"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Cash / Earning</span>
                          </button>
                          <span className="px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-800 border border-rose-200 flex items-center space-x-1.5">
                            <span>{txTotal} Total Records</span>
                          </span>
                          <button
                            type="button"
                            onClick={fetchCreditedTransactions}
                            disabled={loadingTransactions}
                            title="Refresh transactions"
                            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 transition cursor-pointer"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${loadingTransactions ? 'animate-spin' : ''}`} />
                          </button>
                        </div>
                      </div>

                      {/* Filter & Advanced Search Bar */}
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2">
                        {/* Search Bar */}
                        <div className="sm:col-span-5 relative">
                          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={txSearchQuery}
                            onChange={(e) => setTxSearchQuery(e.target.value)}
                            placeholder="Search by transaction name, task, note, student name, SPR ID..."
                            className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:ring-2 focus:ring-rose-500"
                          />
                          {txSearchQuery && (
                            <button
                              type="button"
                              onClick={() => setTxSearchQuery('')}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {/* Class Filter */}
                        <div className="sm:col-span-3">
                          <select
                            value={txClassId}
                            onChange={(e) => {
                              setTxClassId(e.target.value);
                              setTxPage(1);
                            }}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-rose-500 cursor-pointer"
                          >
                            <option value="ALL">All Classes (8 to +2)</option>
                            {fundData?.classes?.map((cls: any) => (
                              <option key={cls.id} value={cls.id}>
                                {cls.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Transaction Type Filter */}
                        <div className="sm:col-span-2">
                          <select
                            value={txType}
                            onChange={(e) => {
                              setTxType(e.target.value);
                              setTxPage(1);
                            }}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-rose-500 cursor-pointer"
                          >
                            <option value="ALL">All Transaction Types</option>
                            <option value="TASK">Task Rewards</option>
                            <option value="EARNING">Earnings</option>
                            <option value="ADJUSTMENT">Adjustments</option>
                            <option value="TRANSFER_SENT">Transfers Sent (Debit)</option>
                            <option value="TRANSFER_RECEIVED">Transfers Received (Credit)</option>
                            <option value="STORE_CONTRIBUTION">Store Contributions (Debit)</option>
                            <option value="CREDIT">All Credits (+₹)</option>
                            <option value="DEBIT">All Debits (-₹)</option>
                          </select>
                        </div>

                        {/* Limit per page */}
                        <div className="sm:col-span-2">
                          <select
                            value={txLimit}
                            onChange={(e) => {
                              setTxLimit(Number(e.target.value));
                              setTxPage(1);
                            }}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-rose-500 cursor-pointer"
                          >
                            <option value={25}>25 per page</option>
                            <option value={50}>50 per page</option>
                            <option value={100}>100 per page</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    {/* Bulk Action Sticky Bar (when transactions are selected) */}
                    {selectedTxIds.length > 0 && (
                      <div className="bg-gradient-to-r from-rose-50 via-amber-50 to-rose-50 border-y border-rose-200 px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-in">
                        <div className="flex items-center space-x-3">
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-rose-600 text-white font-black text-xs">
                            {selectedTxIds.length}
                          </span>
                          <div className="text-xs text-rose-950 font-medium">
                            <strong className="font-bold text-rose-900">{selectedTxIds.length} transactions selected</strong>
                            <span className="mx-1.5">•</span>
                            <span>Total value: <strong className="font-mono font-black text-rose-700">₹{selectedTotalAmount.toFixed(2)}</strong></span>
                            <span className="mx-1.5">•</span>
                            <span className="text-slate-600">{selectedStudentsMap.size} student(s) affected</span>
                          </div>
                        </div>

                        <div className="flex items-center space-x-2">
                          <button
                            type="button"
                            onClick={() => setSelectedTxIds([])}
                            className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition cursor-pointer"
                          >
                            Deselect All
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setTxToDelete(null);
                              setDeleteModalOpen(true);
                            }}
                            className="px-4 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-sm hover:shadow transition cursor-pointer flex items-center space-x-1.5"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete Selected ({selectedTxIds.length})</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Transactions Table */}
                    {loadingTransactions ? (
                      <div className="py-20 flex flex-col items-center justify-center space-y-3">
                        <RefreshCw className="w-6 h-6 text-rose-600 animate-spin" />
                        <span className="text-xs font-semibold text-slate-500">Loading transactions history...</span>
                      </div>
                    ) : creditedTransactions.length === 0 ? (
                      <div className="py-16 text-center space-y-2">
                        <Receipt className="w-8 h-8 text-slate-300 mx-auto" />
                        <div className="text-sm font-bold text-slate-700">No transactions found</div>
                        <div className="text-xs text-slate-400">
                          Try adjusting your search query, class filter, or transaction type.
                        </div>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px] tracking-wider">
                              <th className="py-3 px-3 w-10 text-center">
                                <input
                                  type="checkbox"
                                  checked={isAllPageSelected}
                                  onChange={toggleSelectAllPage}
                                  className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                                  title="Select all on this page"
                                />
                              </th>
                              <th className="py-3 px-4">Student</th>
                              <th className="py-3 px-4">Transaction Details</th>
                              <th className="py-3 px-3 text-center">Type</th>
                              <th className="py-3 px-4 text-right">Amount</th>
                              <th className="py-3 px-4 text-center">Wallet Delta</th>
                              <th className="py-3 px-4 text-right">Date &amp; Time</th>
                              <th className="py-3 px-3 text-center">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {creditedTransactions.map((tx: any) => {
                              const isSelected = selectedTxIds.includes(tx.id);
                              const isTask = tx.type === 'EARNING' && (tx.reference?.startsWith('TXN-TASK') || tx.description?.toLowerCase().includes('task'));
                              const isAdjustment = tx.type === 'ADJUSTMENT';
                              const isTransferRecv = tx.type === 'TRANSFER_RECEIVED';
                              const isTransferSent = tx.type === 'TRANSFER_SENT';
                              const isStore = tx.type === 'STORE_CONTRIBUTION';
                              const d = new Date(tx.createdAt);
                              const formattedDate = !isNaN(d.getTime())
                                ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
                                : '';
                              const formattedTime = !isNaN(d.getTime())
                                ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
                                : '';

                              return (
                                <tr
                                  key={tx.id}
                                  className={`transition cursor-pointer select-none ${
                                    isSelected ? 'bg-rose-50/50 hover:bg-rose-50/80' : 'hover:bg-slate-50/80'
                                  }`}
                                  onClick={(e) => toggleSelectTx(tx.id, e)}
                                >
                                  {/* Checkbox */}
                                  <td
                                    className="py-3.5 px-3 text-center"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleSelectTx(tx.id, e);
                                    }}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={isSelected}
                                      onChange={() => {}}
                                      className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer pointer-events-none"
                                    />
                                  </td>

                                  {/* Student Info */}
                                  <td className="py-3.5 px-4">
                                    <div className="flex items-center space-x-3">
                                      <StudentAvatar
                                        photoUrl={tx.student?.photoUrl}
                                        name={tx.student?.fullName || 'Student'}
                                        size="sm"
                                        className="w-9 h-9 border border-slate-200"
                                      />
                                      <div className="min-w-0">
                                        <div className="font-bold text-slate-900 truncate text-xs sm:text-sm">
                                          {tx.student?.fullName || 'Unknown Student'}
                                        </div>
                                        <div className="text-[10px] text-slate-500 flex items-center space-x-1.5 font-mono">
                                          <span className="font-bold text-emerald-700 bg-emerald-50 px-1 py-0.2 rounded border border-emerald-200">
                                            {tx.student?.sprStudentId}
                                          </span>
                                          <span>•</span>
                                          <span>{tx.student?.className}</span>
                                          {tx.student?.division && <span>({tx.student.division})</span>}
                                        </div>
                                      </div>
                                    </div>
                                  </td>

                                  {/* Transaction Name / Description & Reference */}
                                  <td className="py-3.5 px-4 max-w-xs">
                                    <div className="font-semibold text-slate-900 truncate text-xs" title={tx.description}>
                                      {tx.description}
                                    </div>
                                    <div className="text-[9.5px] text-slate-400 font-mono truncate mt-0.5" title={tx.reference}>
                                      Ref: {tx.reference}
                                    </div>
                                  </td>

                                  {/* Type Badge */}
                                  <td className="py-3.5 px-3 text-center whitespace-nowrap">
                                    {isTask ? (
                                      <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-300">
                                        <CheckSquare className="w-2.5 h-2.5" />
                                        <span>Task Reward</span>
                                      </span>
                                    ) : isAdjustment ? (
                                      <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase tracking-wider bg-blue-100 text-blue-800 border border-blue-300">
                                        <Sliders className="w-2.5 h-2.5" />
                                        <span>Adjustment</span>
                                      </span>
                                    ) : isTransferRecv ? (
                                      <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase tracking-wider bg-indigo-100 text-indigo-800 border border-indigo-300">
                                        <ArrowDownLeft className="w-2.5 h-2.5" />
                                        <span>Transfer In</span>
                                      </span>
                                    ) : isTransferSent ? (
                                      <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-300">
                                        <ArrowUpRight className="w-2.5 h-2.5" />
                                        <span>Transfer Out</span>
                                      </span>
                                    ) : isStore ? (
                                      <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase tracking-wider bg-purple-100 text-purple-800 border border-purple-300">
                                        <ShoppingBag className="w-2.5 h-2.5" />
                                        <span>Store Contribution</span>
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300">
                                        <Award className="w-2.5 h-2.5" />
                                        <span>Earning</span>
                                      </span>
                                    )}
                                  </td>

                                  {/* Cash Amount */}
                                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                    <div className={`font-mono font-black text-sm ${tx.isDebit ? 'text-rose-600' : 'text-emerald-700'}`}>
                                      {tx.isDebit ? '-' : '+'}₹{Number(tx.amount).toFixed(2)}
                                    </div>
                                    <span className={`text-[9px] font-semibold uppercase ${tx.isDebit ? 'text-rose-500' : 'text-emerald-600'}`}>
                                      {tx.isDebit ? 'Debit' : 'Credit'}
                                    </span>
                                  </td>

                                  {/* Wallet Balance Delta */}
                                  <td className="py-3.5 px-4 text-center font-mono text-[11px] text-slate-500 whitespace-nowrap">
                                    <span>₹{Number(tx.balanceBefore).toFixed(2)}</span>
                                    <span className="mx-1 text-slate-300">→</span>
                                    <span className="font-bold text-slate-800">₹{Number(tx.balanceAfter).toFixed(2)}</span>
                                  </td>

                                  {/* Date & Time */}
                                  <td className="py-3.5 px-4 text-right whitespace-nowrap text-slate-500 font-mono text-[11px]">
                                    <div>{formattedDate}</div>
                                    <div className="text-[9.5px] text-slate-400">{formattedTime}</div>
                                  </td>

                                  {/* Action: Delete */}
                                  <td className="py-3.5 px-3 text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setTxToDelete(tx);
                                        setDeleteModalOpen(true);
                                      }}
                                      className="p-1.5 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition cursor-pointer"
                                      title="Delete this transaction and reverse its wallet impact"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Pagination Bar */}
                    {txTotalPages > 1 && (
                      <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="text-xs text-slate-500">
                          Showing {(txPage - 1) * txLimit + 1} to {Math.min(txPage * txLimit, txTotal)} of {txTotal} credited transactions
                        </div>
                        <div className="flex items-center space-x-2">
                          <button
                            type="button"
                            disabled={txPage <= 1 || loadingTransactions}
                            onClick={() => setTxPage((p) => Math.max(1, p - 1))}
                            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer flex items-center space-x-1"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                            <span>Previous</span>
                          </button>
                          <span className="text-xs font-bold text-slate-700 px-2 font-mono">
                            Page {txPage} of {txTotalPages}
                          </span>
                          <button
                            type="button"
                            disabled={txPage >= txTotalPages || loadingTransactions}
                            onClick={() => setTxPage((p) => Math.min(txTotalPages, p + 1))}
                            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer flex items-center space-x-1"
                          >
                            <span>Next</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* ============================================================== */}
        {/* DETAILED STUDENT FUND BREAKDOWN MODAL                          */}
        {/* ============================================================== */}
        {selectedStudentForBreakdown && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in">
            <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 animate-zoom-up p-6 space-y-5">
              {/* Modal Header */}
              <div className="flex items-start justify-between pb-4 border-b border-slate-100">
                <div className="flex items-center space-x-3.5">
                  <StudentAvatar
                    photoUrl={selectedStudentForBreakdown.photoUrl}
                    name={selectedStudentForBreakdown.fullName}
                    size="lg"
                    className="w-12 h-12 border-2 border-emerald-500 shadow-sm"
                  />
                  <div>
                    <h3 className="text-base font-bold text-slate-900 leading-tight">
                      {selectedStudentForBreakdown.fullName}
                    </h3>
                    <div className="text-xs text-slate-500 flex items-center space-x-2 font-mono mt-0.5">
                      <span className="font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                        {selectedStudentForBreakdown.sprStudentId}
                      </span>
                      <span>•</span>
                      <span>{selectedStudentForBreakdown.className}</span>
                      {selectedStudentForBreakdown.division && (
                        <span>({selectedStudentForBreakdown.division})</span>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedStudentForBreakdown(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* 4 Quick Stat Summary Pills */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
                  <span className="text-[10px] uppercase font-bold text-emerald-800">Cash Offered</span>
                  <div className="text-lg font-black text-emerald-700 font-mono mt-0.5">
                    ₹{selectedStudentForBreakdown.totalCashOffered.toFixed(2)}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-center">
                  <span className="text-[10px] uppercase font-bold text-blue-800">Wallet Balance</span>
                  <div className="text-lg font-black text-blue-700 font-mono mt-0.5">
                    ₹{selectedStudentForBreakdown.currentWalletBalance.toFixed(2)}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-center">
                  <span className="text-[10px] uppercase font-bold text-indigo-800">Cash to Store</span>
                  <div className="text-lg font-black text-indigo-700 font-mono mt-0.5">
                    ₹{selectedStudentForBreakdown.cashToStore.toFixed(2)}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-center">
                  <span className="text-[10px] uppercase font-bold text-amber-800">Store Available</span>
                  <div className="text-lg font-black text-amber-700 font-mono mt-0.5">
                    ₹{selectedStudentForBreakdown.availableStoreFund.toFixed(2)}
                  </div>
                </div>
              </div>

              {/* Category-by-Category Earnings Breakdown */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center space-x-1.5">
                  <Layers className="w-3.5 h-3.5 text-slate-400" />
                  <span>Category-wise Earnings Contribution</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {selectedStudentForBreakdown.categoryBreakdown?.length === 0 ? (
                    <div className="col-span-2 py-4 text-center text-xs text-slate-400 bg-slate-50 rounded-xl">
                      No category earnings recorded.
                    </div>
                  ) : (
                    selectedStudentForBreakdown.categoryBreakdown?.map((cat: any) => (
                      <div
                        key={cat.categoryId}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between"
                      >
                        <div>
                          <div className="text-xs font-bold text-slate-900">{cat.categoryName}</div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            {cat.points} pts accumulated
                          </div>
                        </div>
                        <div className="font-mono font-black text-xs text-emerald-700 bg-emerald-50 px-2 py-1 rounded border border-emerald-200">
                          ₹{Number(cat.amount).toFixed(2)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Activity Ledgers & Records Audit */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center space-x-1.5">
                  <Receipt className="w-3.5 h-3.5 text-slate-400" />
                  <span>Recent Credited Records &amp; Activity Ledgers</span>
                </h4>

                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {selectedStudentForBreakdown.recentLedgers?.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400 bg-slate-50 rounded-xl">
                      No earning ledger entries available for this student.
                    </div>
                  ) : (
                    selectedStudentForBreakdown.recentLedgers?.map((ledger: any) => {
                      const d = new Date(ledger.activityDate);
                      const formattedDate = !isNaN(d.getTime())
                        ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
                        : '';
                      const isTask = ledger.sourceType === 'TASK' || ledger.categoryCode === 'TASKS';
                      const title =
                        ledger.metadata?.title ||
                        (ledger.metadata?.monthName
                          ? `${ledger.metadata.monthName} ${ledger.metadata.year || ''}`
                          : ledger.categoryName);

                      return (
                        <div
                          key={ledger.id}
                          className={`p-2.5 rounded-xl border flex items-center justify-between text-xs transition ${
                            isTask
                              ? 'border-amber-200 bg-amber-50/50 hover:bg-amber-50'
                              : 'border-slate-100 bg-slate-50/60 hover:bg-slate-50'
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <div className="font-bold text-slate-900 truncate flex items-center space-x-1.5">
                              {isTask ? (
                                <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-300">
                                  <CheckSquare className="w-2.5 h-2.5" />
                                  <span>Task</span>
                                </span>
                              ) : null}
                              <span className="truncate">
                                {isTask ? title : `${ledger.categoryName} ${title && title !== ledger.categoryName ? `• ${title}` : ''}`}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-500 flex items-center space-x-2 font-mono mt-0.5">
                              <span>{formattedDate}</span>
                              <span>•</span>
                              <span>
                                {ledger.points} pts {isTask ? (ledger.metadata?.approvedPercentage ? `(${ledger.metadata.approvedPercentage}% approved)` : '') : `× ${ledger.multiplier}`}
                              </span>
                              {ledger.metadata?.taskId && (
                                <>
                                  <span>•</span>
                                  <span className="text-amber-700 font-bold">{ledger.metadata.taskId}</span>
                                </>
                              )}
                              <span>•</span>
                              <span className="text-slate-400">{ledger.sourceType}</span>
                            </div>
                          </div>

                          <div className={`font-mono font-black text-xs px-2 py-0.5 rounded border shrink-0 ${
                            isTask
                              ? 'text-amber-800 bg-amber-100 border-amber-300'
                              : 'text-emerald-700 bg-emerald-50 border-emerald-200'
                          }`}>
                            +₹{Number(ledger.amount).toFixed(2)}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Wallet Transaction Ledger */}
              {selectedStudentForBreakdown.transactions && selectedStudentForBreakdown.transactions.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center space-x-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>Wallet Transactions Audit Log ({selectedStudentForBreakdown.transactions.length})</span>
                    </h4>
                    <div className="flex items-center space-x-2">
                      <span className="text-[10px] text-slate-400">Shift+Click range • Ctrl+Click toggle</span>
                      {breakdownSelectedTxIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTxIds(breakdownSelectedTxIds);
                            setTxToDelete(null);
                            setDeleteModalOpen(true);
                          }}
                          className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-rose-600 hover:bg-rose-700 text-white transition cursor-pointer flex items-center space-x-1"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete ({breakdownSelectedTxIds.length})</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-[10px] text-slate-500 flex flex-wrap gap-3 pb-1">
                    <span>Transferred: <strong className="font-mono text-slate-700">₹{Number(selectedStudentForBreakdown.totalTransferred || 0).toFixed(2)}</strong></span>
                    <span>Received: <strong className="font-mono text-slate-700">₹{Number(selectedStudentForBreakdown.totalReceived || 0).toFixed(2)}</strong></span>
                    <span>To Store: <strong className="font-mono text-slate-700">₹{Number(selectedStudentForBreakdown.cashToStore || 0).toFixed(2)}</strong></span>
                  </div>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {selectedStudentForBreakdown.transactions.map((tx: any) => {
                      const isTaskTx = tx.type === 'EARNING' && (tx.reference?.startsWith('TXN-TASK') || tx.description?.toLowerCase().includes('task'));
                      const isChecked = tx.id ? breakdownSelectedTxIds.includes(tx.id) : false;
                      return (
                        <div
                          key={tx.id || tx.reference}
                          onClick={(e) => tx.id && toggleBreakdownTx(tx.id, e)}
                          className={`p-2 rounded-lg border flex items-center justify-between text-[11px] select-none cursor-pointer transition ${
                            isChecked ? 'bg-rose-50 border-rose-200' : 'bg-slate-50 border-slate-100 hover:bg-slate-100/70'
                          }`}
                        >
                          <div className="flex items-center space-x-2 min-w-0 pr-2">
                            {tx.id && (
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => {}}
                                className="w-3.5 h-3.5 rounded border-slate-300 text-rose-600 pointer-events-none shrink-0"
                              />
                            )}
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-800 truncate flex items-center space-x-1.5">
                                {isTaskTx && (
                                  <span className="px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-300">
                                    Task Reward
                                  </span>
                                )}
                                <span className="truncate">{tx.description || tx.type}</span>
                              </div>
                              <div className="text-[9.5px] text-slate-400 font-mono">
                                {new Date(tx.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} • {tx.type} • Ref: {tx.reference}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center space-x-2 shrink-0">
                            <div className={`font-mono font-bold text-xs ${Number(tx.amount) >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                              {Number(tx.amount) >= 0 ? '+' : '-'}₹{Math.abs(Number(tx.amount)).toFixed(2)}
                            </div>
                            {tx.id && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setTxToDelete({
                                    ...tx,
                                    student: selectedStudentForBreakdown,
                                  });
                                  setDeleteModalOpen(true);
                                }}
                                className="p-1 rounded text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition cursor-pointer"
                                title="Delete this transaction and sync wallet"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Close Button */}
              <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => {
                      const st = selectedStudentForBreakdown;
                      setSelectedStudentForBreakdown(null);
                      openCashModalForStudent(st);
                    }}
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition cursor-pointer flex items-center space-x-1.5"
                  >
                    <Wallet className="w-3.5 h-3.5 text-amber-600" />
                    <span>Adjust Wallet</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const sid = selectedStudentForBreakdown.id;
                      setSelectedStudentForBreakdown(null);
                      openAddTxModal(sid);
                    }}
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition cursor-pointer flex items-center space-x-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Cash Transaction</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedStudentForBreakdown(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* DIRECT WALLET CASH ADJUSTMENT MODAL                            */}
        {/* ============================================================== */}
        {walletModalOpen && walletStudent && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in">
            <div className="bg-white rounded-2xl max-w-lg w-full max-h-[95vh] overflow-y-auto shadow-2xl border border-slate-200 animate-zoom-up p-5 sm:p-6 space-y-4">
              {/* Header */}
              <div className="flex items-start justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center space-x-3">
                  <StudentAvatar
                    photoUrl={walletStudent.photoUrl}
                    name={walletStudent.fullName}
                    size="md"
                    className="w-11 h-11 border-2 border-amber-500 shadow-sm"
                  />
                  <div>
                    <h3 className="text-base font-bold text-slate-900 leading-tight">
                      Adjust Wallet Cash
                    </h3>
                    <div className="text-xs text-slate-500 flex items-center space-x-1.5 font-mono mt-0.5">
                      <span className="font-bold text-amber-700 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200">
                        {walletStudent.sprStudentId}
                      </span>
                      <span>•</span>
                      <span className="font-semibold text-slate-700">{walletStudent.fullName}</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setWalletModalOpen(false);
                    setWalletStudent(null);
                  }}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Current Balances Snapshot */}
              <div className="grid grid-cols-2 gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <div>
                  <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">
                    Current Wallet Balance
                  </span>
                  <span className="text-base font-mono font-black text-slate-900 mt-0.5 block">
                    ₹{walletLoadingBalance ? '...' : walletCurrentBalance.toFixed(2)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">
                    Current Total Earnings
                  </span>
                  <span className="text-base font-mono font-black text-emerald-700 mt-0.5 block">
                    ₹{walletLoadingBalance ? '...' : walletCurrentEarnings.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Adjustment Form */}
              <form onSubmit={handleSaveWalletAdjustment} className="space-y-4">
                {/* Action Selector: ADD vs REDUCE */}
                <div>
                  <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1.5">
                    Adjustment Direction
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setWalletAction('ADD')}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border transition flex items-center justify-center space-x-1.5 cursor-pointer ${
                        walletAction === 'ADD'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Cash (+)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setWalletAction('REDUCE')}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border transition flex items-center justify-center space-x-1.5 cursor-pointer ${
                        walletAction === 'REDUCE'
                          ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Minus className="w-4 h-4" />
                      <span>Reduce Cash (-)</span>
                    </button>
                  </div>
                </div>

                {/* Amount Input with Decimal Support */}
                <div>
                  <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">
                    Amount (₹)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold font-mono">₹</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={walletAmount}
                      onChange={(e) => setWalletAmount(e.target.value)}
                      placeholder="e.g. 50, 8.75 or 1.51"
                      required
                      className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 text-sm font-mono font-bold focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                    />
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">
                    Supports exact fractional values like ₹1.51 or ₹8.75.
                  </p>
                </div>

                {/* Lifetime Earnings Checkbox Option */}
                <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200/80">
                  <label className="flex items-start space-x-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={walletUpdateLifetimeEarnings}
                      onChange={(e) => setWalletUpdateLifetimeEarnings(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                    />
                    <div className="text-xs">
                      <span className="font-bold text-slate-900 block leading-tight">
                        Also {walletAction === 'ADD' ? 'add to' : 'reduce from'} Total Lifetime Earnings
                      </span>
                      <span className="text-[10.5px] text-slate-600 mt-0.5 block leading-normal">
                        When checked, this directly updates student lifetime earnings and automatically recalculates the <strong className="text-amber-800">Total Cash Offered</strong> card and Fund Analytics ledgers.
                      </span>
                    </div>
                  </label>
                </div>

                {/* Projected Result Box */}
                <div className="p-2.5 rounded-lg bg-slate-100 border border-slate-200 text-xs flex items-center justify-between font-mono">
                  <span className="text-slate-600 font-bold">New Balance:</span>
                  <span className="font-black text-slate-900">
                    ₹
                    {(
                      walletAction === 'ADD'
                        ? walletCurrentBalance + (parseFloat(walletAmount) || 0)
                        : Math.max(0, walletCurrentBalance - (parseFloat(walletAmount) || 0))
                    ).toFixed(2)}
                  </span>
                </div>

                {/* Admin Note */}
                <div>
                  <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">
                    Internal Admin Note (For Audit Logs)
                  </label>
                  <input
                    type="text"
                    value={walletNote}
                    onChange={(e) => setWalletNote(e.target.value)}
                    placeholder="e.g. Academic prize correction, special allowance adjustment"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                  />
                </div>

                {/* Audit Safety Disclaimer */}
                <p className="text-[10px] text-slate-400 italic">
                  * Note: Administrative cash adjustments directly update the wallet ledger and do not appear in the student&apos;s transaction history.
                </p>

                {/* Action Buttons */}
                <div className="pt-2 flex items-center justify-end space-x-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setWalletModalOpen(false);
                      setWalletStudent(null);
                    }}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={walletSubmitting}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white shadow-sm transition cursor-pointer disabled:opacity-50 flex items-center space-x-1.5"
                  >
                    {walletSubmitting ? (
                      <span>Applying...</span>
                    ) : (
                      <>
                        <Wallet className="w-3.5 h-3.5" />
                        <span>Confirm Adjustment</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* CREDITED TRANSACTION DELETION CONFIRMATION MODAL               */}
        {/* ============================================================== */}
        {deleteModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in">
            <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 animate-zoom-up p-6 space-y-5">
              {/* Modal Header */}
              <div className="flex items-start justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center space-x-3">
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-600">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 leading-tight">
                      {txToDelete
                        ? 'Delete Credited Transaction'
                        : `Bulk Delete ${selectedTxIds.length} Transactions`}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Confirm deduction from wallet balance and total lifetime earnings
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={deletingTx}
                  onClick={() => {
                    setDeleteModalOpen(false);
                    setTxToDelete(null);
                  }}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Details breakdown */}
              {txToDelete ? (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Student:</span>
                      <span className="font-bold text-slate-900">
                        {txToDelete.student?.fullName} ({txToDelete.student?.sprStudentId})
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Transaction:</span>
                      <span className="font-semibold text-slate-800 text-right max-w-xs truncate">
                        {txToDelete.description}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Reference:</span>
                      <span className="font-mono text-slate-600">{txToDelete.reference}</span>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                      <span className="text-rose-700 font-bold">Amount to Deduct:</span>
                      <span className="font-mono font-black text-sm text-rose-600">
                        -₹{Number(txToDelete.amount).toFixed(2)}
                      </span>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1">
                    <div className="font-bold flex items-center space-x-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                      <span>Financial Impact on Student:</span>
                    </div>
                    <p className="text-[11px] text-amber-800 leading-relaxed">
                      ₹{Number(txToDelete.amount).toFixed(2)} will be permanently removed from this student&apos;s active wallet balance AND lifetime earnings. Fund Analytics status cards (Total Cash Offered) will automatically recalculate.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 font-medium">Transactions Selected:</span>
                      <span className="font-bold text-slate-900">{selectedTxIds.length} records</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 font-medium">Students Affected:</span>
                      <span className="font-bold text-slate-900">{selectedStudentsMap.size} students</span>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-rose-200">
                      <span className="text-rose-800 font-black">Total Cash to Deduct:</span>
                      <span className="font-mono font-black text-base text-rose-700">
                        -₹{selectedTotalAmount.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {/* List of affected students */}
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Impact by Student:
                    </span>
                    {Array.from(selectedStudentsMap.entries()).map(([studentId, data]) => (
                      <div
                        key={studentId}
                        className="p-2 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between text-xs"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="font-bold text-slate-900 truncate">
                            {data.student?.fullName || 'Student'}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {data.student?.sprStudentId} • {data.count} transaction(s)
                          </div>
                        </div>
                        <div className="font-mono font-bold text-xs text-rose-600 shrink-0">
                          -₹{data.totalAmount.toFixed(2)}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
                    <p className="text-[11px] text-amber-800 leading-relaxed font-medium">
                      Are you sure? This will delete all {selectedTxIds.length} transactions and reduce wallet balances and lifetime earnings across all {selectedStudentsMap.size} students.
                    </p>
                  </div>
                </div>
              )}

              {/* Modal Actions */}
              <div className="pt-2 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  disabled={deletingTx}
                  onClick={() => {
                    setDeleteModalOpen(false);
                    setTxToDelete(null);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deletingTx}
                  onClick={handleConfirmDeleteTransactions}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 transition cursor-pointer flex items-center space-x-1.5 shadow-sm"
                >
                  {deletingTx ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Deducting &amp; Deleting...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Confirm &amp; Deduct Cash</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Add Cash / Earning Transaction Modal */}
        {addTxModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
            <form
              onSubmit={handleCreateWalletTransaction}
              className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-base font-extrabold text-slate-900 flex items-center space-x-2">
                  <Plus className="w-5 h-5 text-emerald-600" />
                  <span>Add Cash / Earning Transaction</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setAddTxModalOpen(false)}
                  className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Student</label>
                  <select
                    value={addTxStudentId}
                    onChange={(e) => setAddTxStudentId(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-semibold text-slate-900"
                  >
                    <option value="">Select student...</option>
                    {(fundData?.students || []).map((st: any) => (
                      <option key={st.id} value={st.id}>
                        {st.fullName} ({st.sprStudentId || st.studentId}) — {st.className}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Type</label>
                    <select
                      value={addTxType}
                      onChange={(e) => setAddTxType(e.target.value as 'EARNING' | 'ADJUSTMENT')}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-semibold text-slate-900"
                    >
                      <option value="EARNING">Earning (+₹)</option>
                      <option value="ADJUSTMENT">Adjustment (+₹ / -₹)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Amount (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={addTxAmount}
                      onChange={(e) => setAddTxAmount(e.target.value)}
                      required
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono font-bold text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Description / Note</label>
                  <input
                    type="text"
                    value={addTxDescription}
                    onChange={(e) => setAddTxDescription(e.target.value)}
                    placeholder="e.g. Islamic Exam Bonus / Manual Cash Credit"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-900"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAddTxModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addTxSubmitting}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  {addTxSubmitting ? 'Saving...' : 'Save Transaction'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Toast Feedback */}
        {deleteToast && (
          <div className="fixed bottom-6 left-6 z-50 flex items-center space-x-2 px-4 py-3 rounded-2xl shadow-xl border bg-slate-900 text-white text-xs font-medium animate-fade-in">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{deleteToast.text}</span>
            <button
              type="button"
              onClick={() => setDeleteToast(null)}
              className="ml-2 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {walletToast && (
          <div className="fixed bottom-6 right-6 z-50 flex items-center space-x-2 px-4 py-3 rounded-2xl shadow-xl border bg-slate-900 text-white text-xs font-medium animate-fade-in">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{walletToast.text}</span>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
