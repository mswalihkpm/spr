export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import { prisma } from '@/lib/prisma';
import {
  getJwtSecret,
  verifyPassword,
  signStudentToken,
  setStudentCookie,
  AUTH_NO_CACHE_HEADERS,
} from '@/lib/auth';
import { extractQrTokenFromPayload, hashQrToken } from '@/lib/qr-service';
import { logAuditAction } from '@/lib/audit';

interface QrLoginStep1Payload {
  purpose: 'STUDENT_QR_LOGIN_STEP1';
  studentId: string;
  studentAccountId: string;
  sprStudentId: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body?.action || (body?.password ? 'VERIFY_DIRECT' : 'RESOLVE_QR')).toUpperCase();

    // -----------------------------------------------------------------------
    // STEP 1: RESOLVE & VALIDATE QR CODE (returns short-lived step-1 token)
    // -----------------------------------------------------------------------
    if (action === 'RESOLVE_QR') {
      const rawQr = String(body?.qrToken || '').trim();
      if (!rawQr) {
        return NextResponse.json(
          { error: 'QR code data is required.' },
          { status: 400, headers: AUTH_NO_CACHE_HEADERS }
        );
      }

      const cleanToken = extractQrTokenFromPayload(rawQr);
      if (!cleanToken) {
        return NextResponse.json(
          { error: 'Invalid QR code format. Please scan your official SPR Student ID Card QR.' },
          { status: 400, headers: AUTH_NO_CACHE_HEADERS }
        );
      }

      const tokenHash = hashQrToken(cleanToken);
      const tokenRecord = await prisma.studentQrToken.findFirst({
        where: { OR: [{ qrToken: cleanToken }, { qrTokenHash: tokenHash }] },
        include: {
          student: {
            include: {
              account: true,
              class: { select: { name: true } },
            },
          },
        },
      });

      if (!tokenRecord || !tokenRecord.student) {
        return NextResponse.json(
          { error: 'Invalid QR code. No matching student ID card found.' },
          { status: 404, headers: AUTH_NO_CACHE_HEADERS }
        );
      }
      if (tokenRecord.status === 'REVOKED') {
        return NextResponse.json(
          { error: 'This ID card QR code has been revoked. Please contact the administrator.' },
          { status: 410, headers: AUTH_NO_CACHE_HEADERS }
        );
      }
      if (tokenRecord.status !== 'ACTIVE') {
        return NextResponse.json(
          { error: `This QR code is currently ${tokenRecord.status.toLowerCase()}. Please contact administration.` },
          { status: 403, headers: AUTH_NO_CACHE_HEADERS }
        );
      }

      const student = tokenRecord.student;
      if (student.status !== 'ACTIVE') {
        return NextResponse.json(
          { error: 'Your student profile is inactive. Please contact the administrator.' },
          { status: 403, headers: AUTH_NO_CACHE_HEADERS }
        );
      }
      if (!student.account) {
        return NextResponse.json(
          { error: 'No Student Portal account exists yet for this ID card. Please use "Create Account" to activate first.' },
          { status: 404, headers: AUTH_NO_CACHE_HEADERS }
        );
      }
      if (student.account.status !== 'ACTIVE') {
        return NextResponse.json(
          { error: `Account is ${student.account.status.toLowerCase()}. Please contact the administrator.` },
          { status: 403, headers: AUTH_NO_CACHE_HEADERS }
        );
      }

      const qrLoginToken = jwt.sign(
        {
          purpose: 'STUDENT_QR_LOGIN_STEP1',
          studentId: student.id,
          studentAccountId: student.account.id,
          sprStudentId: student.sprStudentId || '',
        } satisfies QrLoginStep1Payload,
        getJwtSecret(),
        { expiresIn: '10m' }
      );

      return NextResponse.json(
        {
          success: true,
          qrLoginToken,
          studentName: student.fullName,
          sprStudentId: student.sprStudentId || '',
          className: student.class?.name || '',
        },
        { headers: AUTH_NO_CACHE_HEADERS }
      );
    }

    // -----------------------------------------------------------------------
    // STEP 2: VERIFY PASSWORD FOR THE QR-IDENTIFIED STUDENT
    // -----------------------------------------------------------------------
    if (action === 'VERIFY_PASSWORD' || action === 'VERIFY_DIRECT') {
      const password = String(body?.password || '');
      if (!password) {
        return NextResponse.json(
          { error: 'Please enter your password to complete QR login.' },
          { status: 400, headers: AUTH_NO_CACHE_HEADERS }
        );
      }

      let studentId: string | null = null;
      if (action === 'VERIFY_PASSWORD') {
        const qrLoginToken = String(body?.qrLoginToken || '');
        if (!qrLoginToken) {
          return NextResponse.json(
            { error: 'QR session expired. Please scan your ID card QR again.' },
            { status: 401, headers: AUTH_NO_CACHE_HEADERS }
          );
        }
        try {
          const decoded = jwt.verify(qrLoginToken, getJwtSecret()) as QrLoginStep1Payload;
          if (decoded.purpose !== 'STUDENT_QR_LOGIN_STEP1') {
            throw new Error('Invalid token purpose');
          }
          studentId = decoded.studentId;
        } catch {
          return NextResponse.json(
            { error: 'QR verification session expired. Please scan your ID card QR again.' },
            { status: 401, headers: AUTH_NO_CACHE_HEADERS }
          );
        }
      } else {
        const rawQr = String(body?.qrToken || '').trim();
        const cleanToken = extractQrTokenFromPayload(rawQr);
        const tokenHash = hashQrToken(cleanToken);
        const tokenRecord = await prisma.studentQrToken.findFirst({
          where: { OR: [{ qrToken: cleanToken }, { qrTokenHash: tokenHash }], status: 'ACTIVE' },
          select: { studentId: true },
        });
        if (!tokenRecord) {
          return NextResponse.json(
            { error: 'Invalid or inactive QR code.' },
            { status: 401, headers: AUTH_NO_CACHE_HEADERS }
          );
        }
        studentId = tokenRecord.studentId;
      }

      const student = await prisma.student.findUnique({
        where: { id: studentId },
        include: {
          account: true,
          class: true,
        },
      });

      if (!student || student.status !== 'ACTIVE' || !student.account || student.account.status !== 'ACTIVE') {
        return NextResponse.json(
          { error: 'Student account is unavailable or inactive.' },
          { status: 403, headers: AUTH_NO_CACHE_HEADERS }
        );
      }

      const isActivationCodeMatch =
        Boolean(student.account.activationCode) &&
        student.account.activationCode!.trim().toUpperCase() === password.trim().toUpperCase();

      let isValid = false;
      let mustChangePassword = student.account.mustChangePassword;

      if (isActivationCodeMatch) {
        isValid = true;
        mustChangePassword = true;
        await prisma.studentAccount.update({
          where: { id: student.account.id },
          data: {
            isActivated: true,
            mustChangePassword: true,
            activatedAt: student.account.activatedAt || new Date(),
            lastLoginAt: new Date(),
          },
        });
      } else {
        if (!student.account.isActivated) {
          return NextResponse.json(
            { error: 'Account has not been activated. Please enter your admin activation code as password or complete registration.' },
            { status: 403, headers: AUTH_NO_CACHE_HEADERS }
          );
        }
        isValid = await verifyPassword(password, student.account.passwordHash);
        if (isValid) {
          await prisma.studentAccount.update({
            where: { id: student.account.id },
            data: { lastLoginAt: new Date() },
          });
        }
      }

      if (!isValid) {
        return NextResponse.json(
          { error: 'Incorrect password. Please try again or use Forgot Password.' },
          { status: 401, headers: AUTH_NO_CACHE_HEADERS }
        );
      }

      const ipAddress = req.headers.get('x-forwarded-for') || req.ip || '127.0.0.1';
      const userAgent = req.headers.get('user-agent') || 'Unknown';
      await logAuditAction({
        userName: student.fullName,
        action: 'STUDENT_LOGIN_VIA_QR_AND_PASSWORD',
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
        mustChangePassword,
      };

      const sessionToken = signStudentToken(sessionPayload);
      const response = NextResponse.json(
        {
          success: true,
          student: sessionPayload,
          mustChangePassword,
        },
        { headers: AUTH_NO_CACHE_HEADERS }
      );
      setStudentCookie(response, sessionToken);
      return response;
    }

    return NextResponse.json(
      { error: 'Invalid QR login action.' },
      { status: 400, headers: AUTH_NO_CACHE_HEADERS }
    );
  } catch (error: any) {
    console.error('Student QR login error:', error);
    return NextResponse.json(
      { error: error?.message || 'QR login failed due to a server error.' },
      { status: 500, headers: AUTH_NO_CACHE_HEADERS }
    );
  }
}
