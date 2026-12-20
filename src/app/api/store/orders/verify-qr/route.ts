export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import { prisma } from '@/lib/prisma';
import {
  authenticateApiRequest,
  getJwtSecret,
  AUTH_NO_CACHE_HEADERS,
} from '@/lib/auth';
import { extractQrTokenFromPayload, hashQrToken } from '@/lib/qr-service';

export interface OrderQrVerificationPayload {
  purpose: 'STORE_ORDER_QR_VERIFY';
  orderId: string;
  studentId: string;
  adminId: string;
  verifiedAt: string;
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await authenticateApiRequest(req, 'STORE_ADMIN');
  if (errorResponse || !user) return errorResponse;

  try {
    const body = await req.json();
    const orderId = String(body?.orderId || '').trim();
    const rawQr = String(body?.qrToken || '').trim();

    if (!orderId || !rawQr) {
      return NextResponse.json(
        { error: 'Order ID and scanned QR code are required.' },
        { status: 400, headers: AUTH_NO_CACHE_HEADERS }
      );
    }

    const cleanToken = extractQrTokenFromPayload(rawQr);
    if (!cleanToken) {
      return NextResponse.json(
        { error: 'Invalid QR code format.' },
        { status: 400, headers: AUTH_NO_CACHE_HEADERS }
      );
    }

    const tokenHash = hashQrToken(cleanToken);

    // Query order and QR token in parallel to halve verification latency
    const [order, tokenRecord] = await Promise.all([
      prisma.storeOrder.findUnique({
        where: { id: orderId },
        include: {
          student: {
            select: {
              id: true,
              fullName: true,
              sprStudentId: true,
              class: { select: { name: true } },
            },
          },
        },
      }),
      prisma.studentQrToken.findFirst({
        where: {
          OR: [{ qrToken: cleanToken }, { qrTokenHash: tokenHash }],
        },
        include: {
          student: {
            select: { id: true, fullName: true, sprStudentId: true, status: true },
          },
        },
      }),
    ]);

    if (!order) {
      return NextResponse.json(
        { error: 'Order not found.' },
        { status: 404, headers: AUTH_NO_CACHE_HEADERS }
      );
    }

    if (order.status !== 'PENDING') {
      return NextResponse.json(
        { error: `Order ${order.orderNumber} is already ${order.status}.` },
        { status: 400, headers: AUTH_NO_CACHE_HEADERS }
      );
    }

    if (!tokenRecord || !tokenRecord.student) {
      return NextResponse.json(
        { error: 'Invalid QR code. No matching student ID card found.' },
        { status: 404, headers: AUTH_NO_CACHE_HEADERS }
      );
    }

    if (tokenRecord.status === 'REVOKED') {
      return NextResponse.json(
        { error: 'This student ID card QR code has been revoked.' },
        { status: 410, headers: AUTH_NO_CACHE_HEADERS }
      );
    }

    if (tokenRecord.status !== 'ACTIVE') {
      return NextResponse.json(
        { error: `This QR code is currently ${tokenRecord.status.toLowerCase()}.` },
        { status: 403, headers: AUTH_NO_CACHE_HEADERS }
      );
    }

    if (tokenRecord.studentId !== order.studentId) {
      return NextResponse.json(
        {
          error: `Wrong student ID card! Scanned card belongs to ${tokenRecord.student.fullName} (${tokenRecord.student.sprStudentId || 'N/A'}), expected ${order.student.fullName} (${order.student.sprStudentId || 'N/A'}).`,
          mismatch: true,
        },
        { status: 403, headers: AUTH_NO_CACHE_HEADERS }
      );
    }

    const verifiedAt = new Date().toISOString();
    const verificationToken = jwt.sign(
      {
        purpose: 'STORE_ORDER_QR_VERIFY',
        orderId: order.id,
        studentId: order.studentId,
        adminId: user.id,
        verifiedAt,
      } satisfies OrderQrVerificationPayload,
      getJwtSecret(),
      { expiresIn: '15m' }
    );

    return NextResponse.json(
      {
        success: true,
        verified: true,
        orderId: order.id,
        studentName: order.student.fullName,
        sprStudentId: order.student.sprStudentId,
        verifiedAt,
        verificationToken,
      },
      { headers: AUTH_NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    console.error('Order QR verification error:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to verify student QR code.' },
      { status: 500, headers: AUTH_NO_CACHE_HEADERS }
    );
  }
}
