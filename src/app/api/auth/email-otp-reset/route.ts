export const dynamic = 'force-dynamic';

import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getJwtSecret, hashPassword, AUTH_NO_CACHE_HEADERS } from '@/lib/auth';
import { sendPasswordResetVerificationEmail } from '@/lib/email';
import { logAuditAction } from '@/lib/audit';

const OTP_EXPIRES_MINUTES = 10;
const RESEND_COOLDOWN_SECONDS = 60;
const MAX_VERIFY_ATTEMPTS = 5;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const MAX_REQUESTS_PER_EMAIL_WINDOW = 5;
const MAX_REQUESTS_PER_IP_WINDOW = 10;

const GENERIC_FAILURE_MESSAGE =
  'Verification could not be completed. Please ensure the email address matches your registered recovery email.';

interface EmailOtpResetSessionPayload {
  purpose: 'EMAIL_OTP_PASSWORD_RESET';
  otpRecordId: string;
  accountType: 'STUDENT' | 'STAFF';
  targetAccountId: string;
  email: string;
}

function hashOtp(salt: string, otp: string, email: string): string {
  return crypto
    .createHash('sha256')
    .update(`${salt}:${otp.trim()}:${email.trim().toLowerCase()}`)
    .digest('hex');
}

function makeStoredOtpHash(otp: string, email: string): string {
  const salt = crypto.randomBytes(12).toString('hex');
  return `${salt}:${hashOtp(salt, otp, email)}`;
}

function verifyStoredOtpHash(stored: string, otp: string, email: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const actualHex = hashOtp(salt, otp, email);
  const a = Buffer.from(expectedHex, 'hex');
  const b = Buffer.from(actualHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function extractQuestionnaireEmail(answers: unknown): string | null {
  if (!answers || typeof answers !== 'object') return null;
  const obj = answers as Record<string, unknown>;
  const preferredKeys = ['q6_student_email', 'q1_student_email', 'student_email', 'email'];
  for (const key of preferredKeys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim().includes('@')) {
      return val.trim().toLowerCase();
    }
  }
  for (const [k, val] of Object.entries(obj)) {
    if (
      typeof val === 'string' &&
      val.trim().includes('@') &&
      k.toLowerCase().includes('email')
    ) {
      return val.trim().toLowerCase();
    }
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body?.action || '').toUpperCase();
    const accountType: 'STUDENT' | 'STAFF' =
      String(body?.accountType || 'STUDENT').toUpperCase() === 'STAFF' ? 'STAFF' : 'STUDENT';
    const requestIp =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.ip ||
      'unknown';

    // -----------------------------------------------------------------------
    // STEP 1: REQUEST / RESEND 6-DIGIT EMAIL OTP
    // -----------------------------------------------------------------------
    if (action === 'REQUEST_OTP' || action === 'RESEND_OTP') {
      const email = String(body?.email || '').trim().toLowerCase();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json(
          { error: 'Please enter a valid email address.' },
          { status: 400, headers: AUTH_NO_CACHE_HEADERS }
        );
      }

      const windowStart = new Date(Date.now() - RATE_LIMIT_WINDOW_MS);

      // Rate limiting by IP and by email (applied before account lookup to prevent enumeration)
      const [ipCount, emailCount, latestOtp] = await Promise.all([
        prisma.passwordResetOtp.count({
          where: { requestIp, createdAt: { gte: windowStart } },
        }),
        prisma.passwordResetOtp.count({
          where: { email, createdAt: { gte: windowStart } },
        }),
        prisma.passwordResetOtp.findFirst({
          where: { email, accountType, used: false },
          orderBy: { createdAt: 'desc' },
          select: { resendAvailableAt: true },
        }),
      ]);

      if (ipCount >= MAX_REQUESTS_PER_IP_WINDOW || emailCount >= MAX_REQUESTS_PER_EMAIL_WINDOW) {
        return NextResponse.json(
          { error: 'Too many verification requests. Please wait 15 minutes and try again.' },
          { status: 429, headers: AUTH_NO_CACHE_HEADERS }
        );
      }

      if (latestOtp && latestOtp.resendAvailableAt.getTime() > Date.now()) {
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((latestOtp.resendAvailableAt.getTime() - Date.now()) / 1000)
        );
        return NextResponse.json(
          {
            error: `Please wait ${retryAfterSeconds}s before requesting another code.`,
            retryAfterSeconds,
          },
          { status: 429, headers: AUTH_NO_CACHE_HEADERS }
        );
      }

      // Resolve authoritative recovery account & email
      let targetAccountId: string | null = null;
      let registeredEmail: string | null = null;
      let displayName = 'SPR User';

      if (accountType === 'STUDENT') {
        // AUTHORITATIVE SOURCE: Personal Data Information Questionnaire (PERSONAL_FAMILY) ONLY.
        // Never accept an alternate email and never modify questionnaire email records.
        const candidates = await prisma.questionnaireResponse.findMany({
          where: {
            questionnaire: {
              OR: [
                { code: 'PERSONAL_FAMILY' },
                { title: { contains: 'Personal', mode: 'insensitive' } },
                { title: { contains: 'Family', mode: 'insensitive' } },
              ],
            },
            student: {
              status: 'ACTIVE',
              account: { is: { status: 'ACTIVE' } },
            },
          },
          select: {
            answers: true,
            student: {
              select: {
                id: true,
                fullName: true,
                account: { select: { id: true, status: true } },
              },
            },
          },
        });

        const matched = candidates.find((resp) => {
          const savedEmail = extractQuestionnaireEmail(resp.answers);
          return savedEmail !== null && savedEmail === email;
        });

        if (matched && matched.student?.account) {
          targetAccountId = matched.student.account.id;
          registeredEmail = extractQuestionnaireEmail(matched.answers);
          displayName = matched.student.fullName || 'Student';
        }
      } else {
        // Staff & Administrators: existing registered User email
        const staffUser = await prisma.user.findUnique({
          where: { email },
          select: { id: true, name: true, email: true, status: true },
        });
        if (staffUser && staffUser.status === 'ACTIVE') {
          targetAccountId = staffUser.id;
          registeredEmail = staffUser.email.trim().toLowerCase();
          displayName = staffUser.name || 'Administrator';
        }
      }

      // Strict check: only send OTP when authoritative email matches verbatim (case-insensitive)
      if (!targetAccountId || !registeredEmail || registeredEmail !== email) {
        return NextResponse.json(
          { error: GENERIC_FAILURE_MESSAGE },
          { status: 400, headers: AUTH_NO_CACHE_HEADERS }
        );
      }

      // Invalidate any previous unused OTPs for this account
      await prisma.passwordResetOtp.updateMany({
        where: { targetAccountId, accountType, used: false },
        data: { used: true },
      });

      const otpCode = String(crypto.randomInt(100000, 1000000));
      const now = Date.now();
      const expiresAt = new Date(now + OTP_EXPIRES_MINUTES * 60 * 1000);
      const resendAvailableAt = new Date(now + RESEND_COOLDOWN_SECONDS * 1000);

      await prisma.passwordResetOtp.create({
        data: {
          accountType,
          targetAccountId,
          email: registeredEmail,
          otpHash: makeStoredOtpHash(otpCode, registeredEmail),
          expiresAt,
          resendAvailableAt,
          requestIp,
        },
      });

      const emailResult = await sendPasswordResetVerificationEmail({
        toEmail: registeredEmail,
        userName: displayName,
        verificationCode: otpCode,
        expiresInMinutes: OTP_EXPIRES_MINUTES,
      });

      if (!emailResult.sent) {
        return NextResponse.json(
          {
            error:
              'Unable to deliver the verification email right now. Please contact the administrator to configure email service credentials (SMTP or Resend).',
          },
          { status: 503, headers: AUTH_NO_CACHE_HEADERS }
        );
      }

      return NextResponse.json(
        {
          success: true,
          otpSent: true,
          expiresInMinutes: OTP_EXPIRES_MINUTES,
          resendCooldownSeconds: RESEND_COOLDOWN_SECONDS,
          message: 'A 6-digit verification code has been sent to your registered email address.',
        },
        { headers: AUTH_NO_CACHE_HEADERS }
      );
    }

    // -----------------------------------------------------------------------
    // STEP 2: VERIFY 6-DIGIT OTP
    // -----------------------------------------------------------------------
    if (action === 'VERIFY_OTP') {
      const email = String(body?.email || '').trim().toLowerCase();
      const otp = String(body?.otp || '').replace(/\D/g, '').trim();

      if (!email || otp.length !== 6) {
        return NextResponse.json(
          { error: 'Please enter the 6-digit verification code sent to your email.' },
          { status: 400, headers: AUTH_NO_CACHE_HEADERS }
        );
      }

      const otpRecord = await prisma.passwordResetOtp.findFirst({
        where: { email, accountType, used: false },
        orderBy: { createdAt: 'desc' },
      });

      if (!otpRecord || otpRecord.expiresAt.getTime() < Date.now()) {
        return NextResponse.json(
          { error: 'Verification code is invalid or expired. Please request a new code.' },
          { status: 400, headers: AUTH_NO_CACHE_HEADERS }
        );
      }

      if (otpRecord.attempts >= MAX_VERIFY_ATTEMPTS) {
        await prisma.passwordResetOtp.update({
          where: { id: otpRecord.id },
          data: { used: true },
        });
        return NextResponse.json(
          { error: 'Too many invalid attempts. Please request a new verification code.' },
          { status: 429, headers: AUTH_NO_CACHE_HEADERS }
        );
      }

      const isMatch = verifyStoredOtpHash(otpRecord.otpHash, otp, email);
      if (!isMatch) {
        const nextAttempts = otpRecord.attempts + 1;
        await prisma.passwordResetOtp.update({
          where: { id: otpRecord.id },
          data: {
            attempts: nextAttempts,
            ...(nextAttempts >= MAX_VERIFY_ATTEMPTS ? { used: true } : {}),
          },
        });
        const remaining = Math.max(0, MAX_VERIFY_ATTEMPTS - nextAttempts);
        return NextResponse.json(
          {
            error:
              remaining > 0
                ? `Incorrect verification code. ${remaining} attempt(s) remaining.`
                : 'Too many invalid attempts. Please request a new verification code.',
          },
          { status: 400, headers: AUTH_NO_CACHE_HEADERS }
        );
      }

      const resetToken = jwt.sign(
        {
          purpose: 'EMAIL_OTP_PASSWORD_RESET',
          otpRecordId: otpRecord.id,
          accountType,
          targetAccountId: otpRecord.targetAccountId,
          email: otpRecord.email,
        } satisfies EmailOtpResetSessionPayload,
        getJwtSecret(),
        { expiresIn: '10m' }
      );

      return NextResponse.json(
        {
          success: true,
          verified: true,
          resetToken,
        },
        { headers: AUTH_NO_CACHE_HEADERS }
      );
    }

    // -----------------------------------------------------------------------
    // STEP 3: UPDATE PASSWORD (PRISMA BCRYPT AUTH)
    // -----------------------------------------------------------------------
    if (action === 'RESET_PASSWORD') {
      const resetToken = String(body?.resetToken || '');
      const newPassword = String(body?.newPassword || '');
      const confirmPassword = String(body?.confirmPassword || newPassword);

      if (!resetToken) {
        return NextResponse.json(
          { error: 'Verification session missing or expired. Please restart password recovery.' },
          { status: 401, headers: AUTH_NO_CACHE_HEADERS }
        );
      }
      if (newPassword.length < 6) {
        return NextResponse.json(
          { error: 'New password must be at least 6 characters long.' },
          { status: 400, headers: AUTH_NO_CACHE_HEADERS }
        );
      }
      if (newPassword !== confirmPassword) {
        return NextResponse.json(
          { error: 'New password and confirmation do not match.' },
          { status: 400, headers: AUTH_NO_CACHE_HEADERS }
        );
      }

      let decoded: EmailOtpResetSessionPayload;
      try {
        decoded = jwt.verify(resetToken, getJwtSecret()) as EmailOtpResetSessionPayload;
        if (decoded.purpose !== 'EMAIL_OTP_PASSWORD_RESET') {
          throw new Error('Invalid reset token purpose');
        }
      } catch {
        return NextResponse.json(
          { error: 'Reset session expired. Please verify a new OTP code.' },
          { status: 401, headers: AUTH_NO_CACHE_HEADERS }
        );
      }

      const otpRecord = await prisma.passwordResetOtp.findUnique({
        where: { id: decoded.otpRecordId },
      });
      if (!otpRecord || otpRecord.used) {
        return NextResponse.json(
          { error: 'This reset session has already been used or invalidated.' },
          { status: 400, headers: AUTH_NO_CACHE_HEADERS }
        );
      }

      const newHash = await hashPassword(newPassword);

      await prisma.$transaction(async (tx) => {
        if (decoded.accountType === 'STUDENT') {
          await tx.studentAccount.update({
            where: { id: decoded.targetAccountId },
            data: {
              passwordHash: newHash,
              isActivated: true,
              mustChangePassword: false,
            },
          });
        } else {
          await tx.user.update({
            where: { id: decoded.targetAccountId },
            data: {
              passwordHash: newHash,
              mustChangePassword: false,
            },
          });
        }

        await tx.passwordResetOtp.update({
          where: { id: decoded.otpRecordId },
          data: { used: true },
        });
      });

      await logAuditAction({
        userName: decoded.email,
        action:
          decoded.accountType === 'STUDENT'
            ? 'STUDENT_PASSWORD_RESET_EMAIL_OTP'
            : 'STAFF_PASSWORD_RESET_EMAIL_OTP',
        entity: decoded.accountType === 'STUDENT' ? 'StudentAccount' : 'User',
        entityId: decoded.targetAccountId,
        ipAddress: requestIp,
        userAgent: req.headers.get('user-agent') || 'Unknown',
      });

      return NextResponse.json(
        {
          success: true,
          message: 'Password updated successfully. You can now sign in with your new password.',
        },
        { headers: AUTH_NO_CACHE_HEADERS }
      );
    }

    return NextResponse.json(
      { error: 'Invalid password recovery action.' },
      { status: 400, headers: AUTH_NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    console.error('Email OTP reset error:', err);
    return NextResponse.json(
      { error: 'Unable to process password recovery request.' },
      { status: 500, headers: AUTH_NO_CACHE_HEADERS }
    );
  }
}
