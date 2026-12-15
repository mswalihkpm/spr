export const dynamic = 'force-dynamic';
export const maxDuration = 60;

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { authenticateApiRequest, AUTH_NO_CACHE_HEADERS } from '@/lib/auth';
import {
  BACKUP_MODELS_ORDER,
  OPTIONAL_JSON_FIELDS,
  type BackupModelName,
  type SprFullBackupPayload,
} from '@/lib/backup-models';
import {
  invalidateBootstrapCache,
  triggerCategoriesRevalidation,
  triggerWeightsRevalidation,
} from '@/lib/cache-invalidation';

interface RestoreRequestBody {
  mode?: 'PREVIEW' | 'REPLACE';
  confirmText?: string;
  backup?: SprFullBackupPayload;
}

function sanitizeRowsForCreateMany(modelName: BackupModelName, rows: any[]): any[] {
  const jsonFields = OPTIONAL_JSON_FIELDS[modelName];
  if (!jsonFields || jsonFields.length === 0) return rows;

  return rows.map((row) => {
    const copy = { ...row };
    for (const field of jsonFields) {
      if (copy[field] === null) {
        delete copy[field];
      }
    }
    return copy;
  });
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await authenticateApiRequest(req, 'ADMIN');
  if (errorResponse || !user) return errorResponse;

  try {
    const body = (await req.json()) as RestoreRequestBody;
    const mode = body.mode === 'REPLACE' ? 'REPLACE' : 'PREVIEW';
    const backup = body.backup;

    if (!backup || !backup.meta || backup.meta.app !== 'SPR' || !backup.data || typeof backup.data !== 'object') {
      return NextResponse.json(
        { error: 'Invalid backup file. Please upload a valid SPR Full Backup JSON file.' },
        { status: 400, headers: AUTH_NO_CACHE_HEADERS }
      );
    }

    const backupCounts: Record<string, number> = {};
    let totalBackupRecords = 0;
    for (const modelName of BACKUP_MODELS_ORDER) {
      const rows = Array.isArray(backup.data[modelName]) ? backup.data[modelName] : [];
      backupCounts[modelName] = rows.length;
      totalBackupRecords += rows.length;
    }

    if (mode === 'PREVIEW') {
      const currentCounts: Record<string, number> = {};
      let totalCurrentRecords = 0;
      for (const modelName of BACKUP_MODELS_ORDER) {
        const delegate = (prisma as any)[modelName];
        const count = delegate && typeof delegate.count === 'function' ? await delegate.count() : 0;
        currentCounts[modelName] = count;
        totalCurrentRecords += count;
      }

      return NextResponse.json(
        {
          ok: true,
          mode: 'PREVIEW',
          meta: backup.meta,
          totalBackupRecords,
          totalCurrentRecords,
          backupCounts,
          currentCounts,
        },
        { headers: AUTH_NO_CACHE_HEADERS }
      );
    }

    // mode === 'REPLACE'
    if (body.confirmText !== 'RESTORE') {
      return NextResponse.json(
        { error: 'Confirmation required: type RESTORE to execute a full database restore.' },
        { status: 400, headers: AUTH_NO_CACHE_HEADERS }
      );
    }

    const reverseModels = [...BACKUP_MODELS_ORDER].reverse();
    const restoredCounts: Record<string, number> = {};
    let totalRestored = 0;

    await prisma.$transaction(
      async (tx) => {
        // 1. Clear tables in reverse topological order (children -> parents)
        for (const modelName of reverseModels) {
          const delegate = (tx as any)[modelName];
          if (delegate && typeof delegate.deleteMany === 'function') {
            await delegate.deleteMany({});
          }
        }

        // 2. Insert tables in forward topological order (parents -> children) in safe chunks
        const CHUNK_SIZE = 500;
        for (const modelName of BACKUP_MODELS_ORDER) {
          const rawRows = Array.isArray(backup.data[modelName]) ? backup.data[modelName] : [];
          if (rawRows.length === 0) {
            restoredCounts[modelName] = 0;
            continue;
          }

          const delegate = (tx as any)[modelName];
          if (!delegate || typeof delegate.createMany !== 'function') {
            throw new Error(`Prisma delegate missing for restore model: ${modelName}`);
          }

          const sanitized = sanitizeRowsForCreateMany(modelName, rawRows);
          let insertedForModel = 0;

          for (let i = 0; i < sanitized.length; i += CHUNK_SIZE) {
            const chunk = sanitized.slice(i, i + CHUNK_SIZE);
            const result = await delegate.createMany({
              data: chunk,
              skipDuplicates: true,
            });
            insertedForModel += result?.count ?? chunk.length;
          }

          restoredCounts[modelName] = insertedForModel;
          totalRestored += insertedForModel;
        }
      },
      {
        maxWait: 10000,
        timeout: 60000,
      }
    );

    // Refresh server caches after full restore
    try {
      invalidateBootstrapCache();
      triggerCategoriesRevalidation();
      triggerWeightsRevalidation();
    } catch {
      // Non-blocking cache invalidation
    }

    return NextResponse.json(
      {
        ok: true,
        mode: 'REPLACE',
        totalRestored,
        restoredCounts,
        restoredAt: new Date().toISOString(),
        restoredBy: user.email,
      },
      { headers: AUTH_NO_CACHE_HEADERS }
    );
  } catch (err: any) {
    console.error('Full restore failed (rolled back):', err);
    return NextResponse.json(
      { error: err.message || 'Full restore failed. No changes were committed.' },
      { status: 500, headers: AUTH_NO_CACHE_HEADERS }
    );
  }
}
