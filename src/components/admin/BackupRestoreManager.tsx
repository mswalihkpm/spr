'use client';

import React, { useState, useRef } from 'react';
import {
  Database,
  Download,
  Upload,
  ShieldAlert,
  CheckCircle2,
  AlertCircle,
  Loader2,
  FileJson,
  RefreshCw,
} from 'lucide-react';
import { invalidateClientAcademicCache } from '@/lib/academic-client';
import { invalidateClientCache } from '@/lib/client-cache';

interface PreviewResult {
  meta: {
    version: string;
    app: string;
    exportedAt: string;
    exportedBy?: { name?: string; email?: string; role?: string };
    totalRecords: number;
  };
  totalBackupRecords: number;
  totalCurrentRecords: number;
  backupCounts: Record<string, number>;
  currentCounts: Record<string, number>;
}

export default function BackupRestoreManager() {
  const [downloading, setDownloading] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [parsedBackup, setParsedBackup] = useState<any | null>(null);
  const [previewData, setPreviewData] = useState<PreviewResult | null>(null);
  const [confirmText, setConfirmText] = useState<string>('');

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDownloadFullBackup = async () => {
    setDownloading(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/backup', { method: 'GET' });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to download full application backup.');
      }

      const blob = await res.blob();
      const disp = res.headers.get('Content-Disposition') || '';
      const fnMatch = disp.match(/filename="?([^"]+)"?/i);
      const filename =
        fnMatch?.[1] || `SPR_Full_Backup_${new Date().toISOString().slice(0, 10)}.json`;
      const totalRecords = res.headers.get('X-Total-Records') || '';

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      setFeedback({
        type: 'success',
        text: `Full backup downloaded (${filename}${totalRecords ? ` • ${totalRecords} records across all tables` : ''}). Store this file securely.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Backup export failed.' });
    } finally {
      setDownloading(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFeedback(null);
    setPreviewData(null);
    setParsedBackup(null);
    setConfirmText('');
    setSelectedFileName(file.name);
    setPreviewLoading(true);

    try {
      const text = await file.text();
      const json = JSON.parse(text);

      const res = await fetch('/api/admin/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'PREVIEW',
          backup: json,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Invalid SPR backup file.');
      }

      setParsedBackup(json);
      setPreviewData(data);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err.message || 'Could not parse or validate the selected backup JSON file.',
      });
      setSelectedFileName('');
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleExecuteRestore = async () => {
    if (!parsedBackup || confirmText !== 'RESTORE') return;

    setRestoring(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'REPLACE',
          confirmText,
          backup: parsedBackup,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Full restore failed.');
      }

      invalidateClientAcademicCache();
      invalidateClientCache();

      setFeedback({
        type: 'success',
        text: `Full database restore completed! Restored ${data.totalRestored} total records across all tables. Reloading page...`,
      });
      setConfirmText('');
      setPreviewData(null);
      setParsedBackup(null);
      setSelectedFileName('');
      if (fileInputRef.current) fileInputRef.current.value = '';

      setTimeout(() => {
        window.location.reload();
      }, 1500);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err.message || 'Full restore failed. Database was automatically rolled back.',
      });
    } finally {
      setRestoring(false);
    }
  };

  const keyHighlights = previewData
    ? [
        { key: 'student', label: 'Students' },
        { key: 'performanceRecord', label: 'Performance Records' },
        { key: 'studentWallet', label: 'Student Wallets' },
        { key: 'walletTransaction', label: 'Wallet Transactions' },
        { key: 'earningLedger', label: 'Earning Ledgers' },
        { key: 'monthlyAttendance', label: 'Monthly Attendance' },
        { key: 'exam', label: 'Exams' },
        { key: 'subject', label: 'Subjects' },
        { key: 'user', label: 'Admin / Staff Users' },
        { key: 'studentAccount', label: 'Student Accounts' },
      ]
    : [];

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`p-4 rounded-2xl border text-xs flex items-center space-x-2.5 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span className="font-semibold">{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Whole App Backup Card */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-subtle space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center space-x-2.5">
              <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center shrink-0">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Download Whole App Backup</h3>
                <p className="text-xs text-slate-500">
                  Exports all 56 database tables into a single JSON snapshot.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1.5">
              <div className="font-bold text-slate-800">Includes complete application state:</div>
              <ul className="list-disc pl-4 space-y-0.5 text-[11.5px]">
                <li>Students, ID card QR tokens, Student Accounts &amp; Admin/Staff Users</li>
                <li>Categories, Subcategories, Weights, Terms, Exams, Subjects, Schools &amp; Classes</li>
                <li>All Performance Records, Attendance, Literary, Programs, Library &amp; Tasks</li>
                <li>All Student Wallets, Transaction Histories, Earning Ledgers &amp; System Settings</li>
              </ul>
            </div>

            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11.5px] text-amber-900 flex items-start space-x-2">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                <strong>Confidential File:</strong> The backup contains user credentials and private student records. Store it in a secure location.
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={downloading || restoring}
            onClick={handleDownloadFullBackup}
            className="w-full py-3 px-4 rounded-xl bg-madin-900 hover:bg-madin-950 text-white text-xs font-bold shadow flex items-center justify-center space-x-2 transition active:scale-[0.99] disabled:opacity-50 cursor-pointer"
          >
            {downloading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Exporting Full Backup...</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>Download Full Backup (.json)</span>
              </>
            )}
          </button>
        </div>

        {/* 2. Whole App Restore Card */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-subtle space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center space-x-2.5">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0">
                <RefreshCw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Restore Whole App from Backup</h3>
                <p className="text-xs text-slate-500">
                  Validates your backup file first, then atomically replaces database state.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 space-y-2.5 text-center">
              <FileJson className="w-7 h-7 text-slate-400 mx-auto" />
              <div className="text-xs text-slate-600">
                {selectedFileName ? (
                  <span className="font-bold text-slate-900">{selectedFileName}</span>
                ) : (
                  'Select a previously exported SPR_Full_Backup_*.json file'
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                disabled={previewLoading || restoring}
                className="hidden"
              />
              <button
                type="button"
                disabled={previewLoading || restoring}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-xs font-bold text-slate-800 shadow-2xs transition cursor-pointer disabled:opacity-50"
              >
                {previewLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Validating Backup...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5" />
                    <span>Choose Backup File</span>
                  </>
                )}
              </button>
            </div>

            {previewData && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                  <div>
                    <div className="font-bold text-slate-900">Backup Preview Validated</div>
                    <div className="text-[11px] text-slate-500">
                      Exported {new Date(previewData.meta.exportedAt).toLocaleString()}
                      {previewData.meta.exportedBy?.email ? ` by ${previewData.meta.exportedBy.email}` : ''}
                    </div>
                  </div>
                  <div className="text-right font-mono text-[11px]">
                    <div className="font-bold text-emerald-700">
                      Backup: {previewData.totalBackupRecords} rows
                    </div>
                    <div className="text-slate-500">
                      Current DB: {previewData.totalCurrentRecords} rows
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1">
                  {keyHighlights.map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px]"
                    >
                      <span className="text-slate-600 truncate pr-2">{item.label}</span>
                      <span className="font-mono font-bold text-slate-900 shrink-0">
                        {previewData.backupCounts[item.key] ?? 0}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 space-y-2">
                  <div className="text-[11px] font-bold text-rose-900">
                    Warning: Restoring replaces all current database records with this backup (atomic rollback if any error occurs).
                  </div>
                  <input
                    type="text"
                    value={confirmText}
                    onChange={(e) => setConfirmText(e.target.value.toUpperCase())}
                    placeholder='Type RESTORE to confirm'
                    className="w-full px-3 py-2 rounded-lg bg-white border border-rose-300 text-xs font-mono font-bold text-slate-900 outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!previewData || confirmText !== 'RESTORE' || restoring}
            onClick={handleExecuteRestore}
            className="w-full py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow flex items-center justify-center space-x-2 transition active:scale-[0.99] disabled:opacity-50 cursor-pointer"
          >
            {restoring ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Restoring Full Database...</span>
              </>
            ) : (
              <>
                <RefreshCw className="w-4 h-4" />
                <span>Restore Full Backup Now</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
