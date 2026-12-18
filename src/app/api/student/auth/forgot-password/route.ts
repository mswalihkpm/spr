export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import { prisma } from '@/lib/prisma';
import {
  getJwtSecret,
  hashPassword,
  signStudentToken,
  setStudentCookie,
} from '@/lib/auth';
import { generateStrong8DigitCode } from '@/lib/qr-service';
import { logAuditAction } from '@/lib/audit';

interface ForgotPasswordTokenPayload {
  purpose: 'STUDENT_FORGOT_PASSWORD';
  studentId: string;
  studentAccountId: string;
  sprStudentId: string;
}

function normalizeDobToIso(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  let m = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (m) {
    return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  m = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (m) {
    return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }

  return null;
}

function extractDobFromAnswers(answers: unknown): string | null {
  if (!answers || typeof answers !== 'object') return null;
  const obj = answers as Record<string, unknown>;
  const keywords = ['date_of_birth', 'dob', 'birth'];

  for (const kw of keywords) {
    const val = obj[kw];
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  for (const [k, val] of Object.entries(obj)) {
    if (typeof val === 'string' && val.trim()) {
      const lk = k.toLowerCase();
      if (keywords.some((kw) => lk.includes(kw))) {
        return val.trim();
      }
    }
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body?.action || '').toUpperCase();

    // -----------------------------------------------------------------------
    // STEP 1: VERIFY UNIQUE 8-DIGIT ID + DATE OF BIRTH
    // -----------------------------------------------------------------------
    if (action === 'VERIFY') {
      const clean8Digit = String(body?.eightDigitId || '').replace(/\D/g, '');
      const inputDobIso = normalizeDobToIso(body?.dateOfBirth);

      if (clean8Digit.length !== 8) {
        return NextResponse.json(
          { error: 'Please enter a valid 8-digit SPR Number ID from your ID card.' },
          { status: 400 }
        );
      }
      if (!inputDobIso) {
        return NextResponse.json(
          { error: 'Please enter your valid Date of Birth.' },
          { status: 400 }
        );
      }

      const activeStudents = await prisma.student.findMany({
        where: {
          status: 'ACTIVE',
          account: { isNot: null },
        },
        select: {
          id: true,
          sprStudentId: true,
          fullName: true,
          division: true,
          photoUrl: true,
          class: { select: { name: true } },
          account: { select: { id: true, status: true } },
          questionnaireResponses: {
            where: {
              questionnaire: {
                OR: [
                  { code: 'PERSONAL_FAMILY' },
                  { title: { contains: 'Personal', mode: 'insensitive' } },
                  { title: { contains: 'Family', mode: 'insensitive' } },
                ],
              },
            },
            select: { answers: true },
            take: 1,
          },
        },
      });

      const matchedStudent = activeStudents.find(
        (st) => generateStrong8DigitCode(st.id, st.sprStudentId) === clean8Digit
      );

      if (!matchedStudent || !matchedStudent.account) {
        return NextResponse.json(
          { error: 'No active student account matches that 8-digit Number ID.' },
          { status: 404 }
        );
      }

      if (matchedStudent.account.status !== 'ACTIVE') {
        return NextResponse.json(
          { error: `Account is ${matchedStudent.account.status.toLowerCase()}. Please contact the administrator.` },
          { status: 403 }
        );
      }

      const storedDobRaw = extractDobFromAnswers(
        matchedStudent.questionnaireResponses?.[0]?.answers
      );
      const storedDobIso = normalizeDobToIso(storedDobRaw);

      if (!storedDobIso) {
        return NextResponse.json(
          {
            error:
              'Date of Birth is not yet recorded in your Personal Information profile. Please contact the administrator for assistance.',
          },
          { status: 400 }
        );
      }

      if (storedDobIso !== inputDobIso) {
        return NextResponse.json(
          { error: 'Date of Birth does not match our records for this 8-digit ID.' },
          { status: 401 }
        );
      }

      const resetToken = jwt.sign(
        {
          purpose: 'STUDENT_FORGOT_PASSWORD',
          studentId: matchedStudent.id,
          studentAccountId: matchedStudent.account.id,
          sprStudentId: matchedStudent.sprStudentId || '',
        } satisfies ForgotPasswordTokenPayload,
        getJwtSecret(),
        { expiresIn: '10m' }
      );

      return NextResponse.json({
        success: true,
        verified: true,
        resetToken,
        studentName: matchedStudent.fullName,
        sprStudentId: matchedStudent.sprStudentId,
        className: matchedStudent.class?.name || '',
      });
    }

    // -----------------------------------------------------------------------
    // STEP 2A / 2B: CONTINUE WITH EXISTING PASSWORD OR CHANGE PASSWORD
    // -----------------------------------------------------------------------
    if (action === 'CONTINUE_EXISTING' || action === 'CHANGE_PASSWORD') {
      const resetToken = String(body?.resetToken || '');
      if (!resetToken) {
        return NextResponse.json(
          { error: 'Verification session expired. Please verify your 8-digit ID and Date of Birth again.' },
          { status: 401 }
        );
      }

      let decoded: ForgotPasswordTokenPayload;
      try {
        decoded = jwt.verify(resetToken, getJwtSecret()) as ForgotPasswordTokenPayload;
        if (decoded.purpose !== 'STUDENT_FORGOT_PASSWORD') {
          throw new Error('Invalid token purpose');
        }
      } catch {
        return NextResponse.json(
          { error: 'Verification session expired or invalid. Please verify again.' },
          { status: 401 }
        );
      }

      const student = await prisma.student.findUnique({
        where: { id: decoded.studentId },
        include: {
          account: true,
          class: true,
        },
      });

      if (!student || !student.account || student.account.status !== 'ACTIVE') {
        return NextResponse.json(
          { error: 'Student account is unavailable or inactive.' },
          { status: 403 }
        );
      }

      if (action === 'CHANGE_PASSWORD') {
        const newPassword = String(body?.newPassword || '');
        if (newPassword.length < 6) {
          return NextResponse.json(
            { error: 'New password must be at least 6 characters long.' },
            { status: 400 }
          );
        }

        const newHash = await hashPassword(newPassword);
        await prisma.studentAccount.update({
          where: { id: student.account.id },
          data: {
            passwordHash: newHash,
            isActivated: true,
            mustChangePassword: false,
            activatedAt: student.account.activatedAt || new Date(),
            lastLoginAt: new Date(),
          },
        });
      } else {
        await prisma.studentAccount.update({
          where: { id: student.account.id },
          data: {
            isActivated: true,
            activatedAt: student.account.activatedAt || new Date(),
            lastLoginAt: new Date(),
          },
        });
      }

      const ipAddress = req.headers.get('x-forwarded-for') || req.ip || '127.0.0.1';
      const userAgent = req.headers.get('user-agent') || 'Unknown';
      await logAuditAction({
        userName: student.fullName,
        action:
          action === 'CHANGE_PASSWORD'
            ? 'STUDENT_FORGOT_PASSWORD_CHANGED'
            : 'STUDENT_FORGOT_PASSWORD_CONTINUE_EXISTING',
        entity: 'StudentAccount',
        entityId: student.account.id,
        ipAddress,
        userAgent,
      });

      const sessionPayload = {
        studentAccountId: student.account.id,
        studentId: student.id,
        sprStudentId: student.sprStudentId || '',
        fullName: student.fullName,
        className: student.class?.name || '',
        division: student.division,
        photoUrl: student.photoUrl,
        role: 'STUDENT' as const,
        mustChangePassword: false,
      };

      const sessionToken = signStudentToken(sessionPayload);
      const response = NextResponse.json({
        success: true,
        student: sessionPayload,
      });
      setStudentCookie(response, sessionToken);
      return response;
    }

    return NextResponse.json({ error: 'Invalid forgot-password action.' }, { status: 400 });
  } catch (err: any) {
    console.error('Student forgot-password error:', err);
    return NextResponse.json(
      { error: err?.message || 'Unable to process password recovery.' },
      { status: 500 }
    );
  }
}
