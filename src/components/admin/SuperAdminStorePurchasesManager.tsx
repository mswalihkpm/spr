'use client';

import React, { useState, useEffect } from 'react';
import {
  ShoppingBag,
  Plus,
  Edit2,
  Trash2,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  X,
  Loader2,
} from 'lucide-react';

export default function SuperAdminStorePurchasesManager() {
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<any[]>([]);
  const [fundUsages, setFundUsages] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [totals, setTotals] = useState({
    purchasedOrdersCount: 0,
    totalPurchasedOrdersAmount: 0,
    fundUsageCount: 0,
    totalFundUsageAmount: 0,
  });
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [activeList, setActiveList] = useState<'ORDER' | 'FUND_USAGE'>('ORDER');

  // Add / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    recordType: 'ORDER' as 'ORDER' | 'FUND_USAGE',
    studentId: '',
    amount: '',
    notes: '',
    date: new Date().toISOString().slice(0, 10),
    adjustWallet: false,
  });

  const loadRecords = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/store-purchases', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load store purchase records.');
      setOrders(data.orders || []);
      setFundUsages(data.fundUsages || []);
      setStudents(data.students || []);
      if (data.totals) setTotals(data.totals);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Access denied or failed to load.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRecords();
  }, []);

  const openAdd = (recordType: 'ORDER' | 'FUND_USAGE') => {
    setEditingRecord(null);
    setForm({
      recordType,
      studentId: students[0]?.id || '',
      amount: '',
      notes: '',
      date: new Date().toISOString().slice(0, 10),
      adjustWallet: false,
    });
    setModalOpen(true);
  };

  const openEdit = (recordType: 'ORDER' | 'FUND_USAGE', rec: any) => {
    setEditingRecord(rec);
    setForm({
      recordType,
      studentId: rec.studentId || '',
      amount: String(recordType === 'ORDER' ? rec.totalAmount : rec.amount),
      notes: recordType === 'ORDER' ? rec.notes || '' : rec.remarks || '',
      date: (recordType === 'ORDER' ? rec.processedAt : rec.createdAt)?.slice(0, 10) || new Date().toISOString().slice(0, 10),
      adjustWallet: false,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const method = editingRecord ? 'PATCH' : 'POST';
      const res = await fetch('/api/admin/store-purchases', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(editingRecord ? { id: editingRecord.id } : {}),
          recordType: form.recordType,
          studentId: form.studentId,
          amount: Number(form.amount),
          notes: form.notes,
          date: form.date,
          adjustWallet: form.adjustWallet,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save record.');
      setModalOpen(false);
      setFeedback({
        type: 'success',
        text: editingRecord
          ? 'Store purchase record updated.'
          : 'Store purchase record added.',
      });
      await loadRecords();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Save failed.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (recordType: 'ORDER' | 'FUND_USAGE', rec: any) => {
    const label = recordType === 'ORDER' ? rec.orderNumber : rec.reference;
    const refundWallet =
      recordType === 'ORDER'
        ? confirm(`Refund ₹${Number(rec.totalAmount).toFixed(2)} back to ${rec.studentName}'s wallet?\n\nClick OK to DELETE & REFUND, or Cancel to delete record ONLY (if confirmed in next prompt).`)
        : false;

    if (!confirm(`Permanently delete ${label} (${rec.studentName})?`)) return;

    setFeedback(null);
    try {
      const res = await fetch(
        `/api/admin/store-purchases?type=${recordType}&id=${encodeURIComponent(rec.id)}&refundWallet=${refundWallet ? 'true' : 'false'}`,
        { method: 'DELETE' }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Delete failed.');
      setFeedback({
        type: 'success',
        text: `Deleted ${label}${refundWallet ? ' and refunded wallet' : ''}.`,
      });
      await loadRecords();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Delete failed.' });
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-subtle flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-indigo-50 text-indigo-800 border border-indigo-200">
            <ShieldCheck className="w-3 h-3" />
            <span>Super Admin Exclusive</span>
          </span>
          <h3 className="text-sm font-bold text-slate-900 mt-1 flex items-center space-x-2">
            <ShoppingBag className="w-4 h-4 text-madin-900" />
            <span>Store Total Purchased Records Manager</span>
          </h3>
          <p className="text-xs text-slate-500">
            Add, edit, or delete records contributing to the store&apos;s total purchased amount. Store Admins and regular Admins cannot access this tool.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={() => openAdd(activeList)}
            className="px-4 py-2 rounded-xl bg-madin-900 hover:bg-madin-950 text-white text-xs font-bold shadow flex items-center space-x-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add {activeList === 'ORDER' ? 'Purchased Order' : 'Fund Usage Record'}</span>
          </button>
          <button
            type="button"
            onClick={loadRecords}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border text-xs flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center space-x-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span className="font-semibold">{feedback.text}</span>
          </div>
          <button onClick={() => setFeedback(null)} className="text-slate-400 hover:text-slate-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => setActiveList('ORDER')}
          className={`p-5 rounded-2xl border text-left transition cursor-pointer ${
            activeList === 'ORDER'
              ? 'bg-emerald-50 border-emerald-300 ring-2 ring-emerald-200'
              : 'bg-white border-slate-200 hover:bg-slate-50'
          }`}
        >
          <div className="text-xs font-bold text-slate-500">Total Purchased Store Orders</div>
          <div className="text-2xl font-black font-mono text-emerald-700 mt-1">
            ₹{totals.totalPurchasedOrdersAmount.toFixed(2)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {totals.purchasedOrdersCount} purchased order record(s)
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveList('FUND_USAGE')}
          className={`p-5 rounded-2xl border text-left transition cursor-pointer ${
            activeList === 'FUND_USAGE'
              ? 'bg-blue-50 border-blue-300 ring-2 ring-blue-200'
              : 'bg-white border-slate-200 hover:bg-slate-50'
          }`}
        >
          <div className="text-xs font-bold text-slate-500">Total Store Fund Usage Ledger</div>
          <div className="text-2xl font-black font-mono text-blue-700 mt-1">
            ₹{totals.totalFundUsageAmount.toFixed(2)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {totals.fundUsageCount} fund usage record(s)
          </div>
        </button>
      </div>

      {/* Records Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-subtle overflow-hidden">
        <div className="overflow-x-auto">
          {activeList === 'ORDER' ? (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <th className="py-3 px-4">Order #</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Items / Notes</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      No purchased order records found.
                    </td>
                  </tr>
                ) : (
                  orders.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-bold text-slate-800">{o.orderNumber}</td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{o.studentName}</div>
                        <div className="text-[10.5px] font-mono text-slate-400">{o.sprStudentId}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-xs truncate">
                        {o.itemsSummary || o.notes || '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black text-emerald-700">
                        ₹{o.totalAmount.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-slate-500 font-mono text-[11px] whitespace-nowrap">
                        {new Date(o.processedAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit('ORDER', o)}
                          className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 cursor-pointer"
                          title="Edit"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete('ORDER', o)}
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <th className="py-3 px-4">Reference</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Remarks</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {fundUsages.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      No store fund usage records found.
                    </td>
                  </tr>
                ) : (
                  fundUsages.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-bold text-slate-800">{u.reference}</td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{u.studentName}</div>
                        <div className="text-[10.5px] font-mono text-slate-400">{u.sprStudentId}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-xs truncate">{u.remarks || '—'}</td>
                      <td className="py-3 px-4 text-right font-mono font-black text-blue-700">
                        ₹{u.amount.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-slate-500 font-mono text-[11px] whitespace-nowrap">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit('FUND_USAGE', u)}
                          className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 cursor-pointer"
                          title="Edit"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete('FUND_USAGE', u)}
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900">
                {editingRecord ? 'Edit' : 'Add'}{' '}
                {form.recordType === 'ORDER' ? 'Store Purchased Order' : 'Store Fund Usage Record'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5 text-xs">
              {!editingRecord && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Student *</label>
                  <select
                    required
                    value={form.studentId}
                    onChange={(e) => setForm({ ...form, studentId: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900"
                  >
                    <option value="">-- Select Student --</option>
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({s.sprStudentId || 'ID'} • {s.className})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 font-mono text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Notes / Remarks</label>
                <input
                  type="text"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Optional note or item description"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900"
                />
              </div>

              {form.recordType === 'ORDER' && (
                <label className="flex items-start space-x-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.adjustWallet}
                    onChange={(e) => setForm({ ...form, adjustWallet: e.target.checked })}
                    className="mt-0.5 rounded border-amber-300"
                  />
                  <span className="text-[11px] text-amber-900 font-semibold">
                    Also adjust the student&apos;s wallet balance by this {editingRecord ? 'difference' : 'amount'}.
                  </span>
                </label>
              )}

              <div className="flex items-center justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-madin-900 hover:bg-madin-950 text-white font-bold shadow flex items-center space-x-1.5 disabled:opacity-50"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Record</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
