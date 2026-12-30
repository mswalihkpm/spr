export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { lookupPublicStudentByQrToken } from '@/lib/public-qr-lookup';

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  if (rateLimitMap.size > 2000) {
    rateLimitMap.forEach((entry, key) => {
      if (entry.resetAt <= now) rateLimitMap.delete(key);
    });
  }
  const existing = rateLimitMap.get(ip);
  if (!existing || existing.resetAt <= now) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (existing.count >= RATE_LIMIT_MAX_REQUESTS) {
    return false;
  }
  existing.count += 1;
  return true;
}

function buildCorsHeaders(req: NextRequest): Record<string, string> {
  const allowedOriginsRaw = process.env.QR_PUBLIC_ALLOWED_ORIGINS || '';
  const allowedOrigins = allowedOriginsRaw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const requestOrigin = req.headers.get('origin') || '';

  let allowOrigin = '*';
  if (allowedOrigins.length > 0) {
    allowOrigin = allowedOrigins.includes(requestOrigin) ? requestOrigin : allowedOrigins[0];
  }

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
    'X-Robots-Tag': 'noindex, nofollow',
    'X-Content-Type-Options': 'nosniff',
  };
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: buildCorsHeaders(req),
  });
}

export async function GET(
  req: NextRequest,
  context: { params: { token?: string } }
) {
  const baseHeaders = buildCorsHeaders(req);
  const noStoreHeaders = {
    ...baseHeaders,
    'Cache-Control': 'no-store',
  };

  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.ip ||
    'unknown';

  if (!checkRateLimit(ip)) {
    return NextResponse.json(
      { verified: false, error: 'Too many requests. Please wait a moment and try again.' },
      { status: 429, headers: noStoreHeaders }
    );
  }

  const result = await lookupPublicStudentByQrToken(context.params?.token || '');

  if (!result.ok) {
    return NextResponse.json(
      {
        verified: false,
        ...(result.verificationStatus
          ? { verificationStatus: result.verificationStatus }
          : {}),
        error: result.error,
      },
      { status: result.status, headers: noStoreHeaders }
    );
  }

  return NextResponse.json(result.data, {
    status: 200,
    headers: {
      ...baseHeaders,
      'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120',
    },
  });
}
