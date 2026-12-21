'use client';

import React, { useState, useEffect } from 'react';
import {
  Mail,
  KeyRound,
  Lock,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  RefreshCw,
} from 'lucide-react';

interface EmailOtpForgotPasswordProps {
  accountType: 'STUDENT' | 'STAFF';
  onSuccessRedirect: () => void;
}

export default function EmailOtpForgotPassword({
  accountType,
  onSuccessRedirect,
}: EmailOtpForgotPasswordProps) {
  const [step, setStep] = useState<'EMAIL' | 'OTP' | 'RESET' | 'DONE'>('EMAIL');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const requestOtp = async (isResend = false) => {
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/email-otp-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: isResend ? 'RESEND_OTP' : 'REQUEST_OTP',
          accountType,
          email: email.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.retryAfterSeconds) setCooldown(data.retryAfterSeconds);
        throw new Error(data.error || 'Verification failed.');
      }

      setCooldown(data.resendCooldownSeconds || 60);
      setInfo(data.message || 'A 6-digit code has been sent to your registered email.');
      setStep('OTP');
      setOtp('');
    } catch (err: any) {
      setError(err.message || 'Unable to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/email-otp-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'VERIFY_OTP',
          accountType,
          email: email.trim(),
          otp: otp.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid verification code.');

      setResetToken(data.resetToken);
      setInfo('Email verified! Please set your new password.');
      setStep('RESET');
    } catch (err: any) {
      setError(err.message || 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/email-otp-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'RESET_PASSWORD',
          accountType,
          resetToken,
          newPassword,
          confirmPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Password update failed.');

      setStep('DONE');
      setTimeout(() => {
        onSuccessRedirect();
      }, 1500);
    } catch (err: any) {
      setError(err.message || 'Unable to update password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-3.5">
      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center space-x-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span className="font-semibold">{error}</span>
        </div>
      )}

      {info && step !== 'DONE' && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-semibold">{info}</span>
        </div>
      )}

      {step === 'EMAIL' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            requestOtp(false);
          }}
          className="space-y-3.5"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              {accountType === 'STUDENT'
                ? 'Registered Email (from Personal Information Questionnaire)'
                : 'Registered Staff / Admin Email'}
            </label>
            <div className="relative rounded-xl shadow-xs">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <Mail className="w-4 h-4" />
              </div>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your registered email"
                className="block w-full pl-10 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-madin-900 focus:bg-white transition-all"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || !email.trim()}
            className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold text-white bg-madin-900 hover:bg-madin-950 flex items-center justify-center space-x-2 shadow disabled:opacity-50 cursor-pointer"
          >
            <span>{loading ? 'Verifying & Sending OTP...' : 'Send 6-Digit OTP'}</span>
            {!loading && <ArrowRight className="w-4 h-4" />}
          </button>
        </form>
      )}

      {step === 'OTP' && (
        <form onSubmit={handleVerifyOtp} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Enter 6-Digit OTP Code
            </label>
            <div className="relative rounded-xl shadow-xs">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <KeyRound className="w-4 h-4" />
              </div>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6-digit code"
                className="block w-full pl-10 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-base font-mono font-bold tracking-[0.35em] text-slate-900 focus:outline-none focus:ring-2 focus:ring-madin-900"
              />
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Code expires in 10 minutes.
            </p>
          </div>

          <button
            type="submit"
            disabled={loading || otp.length !== 6}
            className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold text-white bg-madin-900 hover:bg-madin-950 flex items-center justify-center space-x-2 shadow disabled:opacity-50 cursor-pointer"
          >
            <span>{loading ? 'Verifying...' : 'Verify OTP Code'}</span>
          </button>

          <div className="flex items-center justify-between text-xs pt-1">
            <button
              type="button"
              onClick={() => {
                setStep('EMAIL');
                setError('');
                setInfo('');
              }}
              className="text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
            >
              Change email
            </button>

            <button
              type="button"
              disabled={cooldown > 0 || loading}
              onClick={() => requestOtp(true)}
              className="inline-flex items-center space-x-1 font-bold text-madin-900 hover:underline disabled:text-slate-400 disabled:no-underline cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>{cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}</span>
            </button>
          </div>
        </form>
      )}

      {step === 'RESET' && (
        <form onSubmit={handleResetPassword} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
              New Password (Min 6 Characters)
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <Lock className="w-4 h-4" />
              </div>
              <input
                type={showPwd ? 'text' : 'password'}
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password"
                className="block w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-madin-900"
              />
              <button
                type="button"
                onClick={() => setShowPwd(!showPwd)}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400"
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
              Confirm New Password
            </label>
            <input
              type={showPwd ? 'text' : 'password'}
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm new password"
              className="block w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-madin-900"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 shadow disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'Updating Password...' : 'Update Password & Return to Login'}
          </button>
        </form>
      )}

      {step === 'DONE' && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
          <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
          <div className="text-sm font-black text-emerald-900">Password Updated Successfully!</div>
          <p className="text-xs text-emerald-700">Redirecting you back to login...</p>
        </div>
      )}
    </div>
  );
}
