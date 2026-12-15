export const dynamic = 'force-dynamic';
export const maxDuration = 60;

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { authenticateApiRequest, AUTH_NO_CACHE_HEADERS } from '@/lib/auth';
import { BACKUP_MODELS_ORDER, type SprFullBackupPayload } from '@/lib/backup-models';

export async function GET(req: NextRequest) {
  const { user, errorResponse } = await authenticateApiRequest(req, 'ADMIN');
  if (errorResponse || !user) return errorResponse;

  try {
    const data: Record<string, any[]> = {};
    const modelCounts: Record<string, number> = {};
    let totalRecords = 0;

    for (const modelName of BACKUP_MODELS_ORDER) {
      const delegate = (prisma as any)[modelName];
      if (!delegate || typeof delegate.findMany !== 'function') {
        throw new Error(`Prisma delegate missing for backup model: ${modelName}`);
      }
      const rows = await delegate.findMany();
      data[modelName] = rows;
      modelCounts[modelName] = rows.length;
      totalRecords += rows.length;
    }

    const payload: SprFullBackupPayload = {
      meta: {
        version: '1.0',
        app: 'SPR',
        exportedAt: new Date().toISOString(),
        exportedBy: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
        totalRecords,
        modelCounts,
      },
      data,
    };

    const jsonString = JSON.stringify(payload, (_key, value) =>
      typeof value === 'bigint' ? value.toString() : value
    );

    const dateTag = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const filename = `SPR_Full_Backup_${dateTag}.json`;

    return new NextResponse(jsonString, {
      status: 200,
      headers: {
        ...AUTH_NO_CACHE_HEADERS,
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'X-Total-Records': String(totalRecords),
      },
    });
  } catch (err: any) {
    console.error('Full backup export failed:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to generate full application backup.' },
      { status: 500, headers: AUTH_NO_CACHE_HEADERS }
    );
  }
}
