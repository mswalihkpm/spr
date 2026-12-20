export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { signStudentToken, setStudentCookie, AUTH_NO_CACHE_HEADERS } from '@/lib/auth';
import { extractQrTokenFromPayload, hashQrToken } from '@/lib/qr-service';
import { logAuditAction } from '@/lib/audit';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawQr = String(body?.qrToken || '').trim();

    if (!rawQr) {
      return NextResponse.json(
        { error: 'QR code data is required to sign in.' },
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
      where: {
        OR: [{ qrToken: cleanToken }, { qrTokenHash: tokenHash }],
      },
      include: {
        student: {
          include: {
            account: true,
            class: true,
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

    await prisma.studentAccount.update({
      where: { id: student.account.id },
      data: {
        isActivated: true,
        activatedAt: student.account.activatedAt || new Date(),
        lastLoginAt: new Date(),
      },
    });

    const ipAddress = req.headers.get('x-forwarded-for') || req.ip || '127.0.0.1';
    const userAgent = req.headers.get('user-agent') || 'Unknown';

    await logAuditAction({
      userName: student.fullName,
      action: 'STUDENT_LOGIN_VIA_QR',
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
    const response = NextResponse.json(
      {
        success: true,
        student: sessionPayload,
      },
      { headers: AUTH_NO_CACHE_HEADERS }
    );
    setStudentCookie(response, sessionToken);
    return response;
  } catch (error: any) {
    console.error('Student QR login error:', error);
    return NextResponse.json(
      { error: error?.message || 'QR login failed due to a server error.' },
      { status: 500, headers: AUTH_NO_CACHE_HEADERS }
    );
  }
}
