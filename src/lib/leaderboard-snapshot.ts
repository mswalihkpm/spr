import { prisma } from './prisma';

let inFlightClear: Promise<void> | null = null;
let missingTableWarned = false;

function handleSnapshotError(op: string, err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes('LeaderboardSnapshot') || message.includes('does not exist') || message.includes('P2021')) {
    if (!missingTableWarned) {
      missingTableWarned = true;
      console.warn(
        `[LeaderboardSnapshot] Table not yet available during ${op}. Falling back cleanly to spr-engine.ts. Run the LeaderboardSnapshot SQL migration in Supabase to enable snapshots.`
      );
    }
    return;
  }
  console.error(`[LeaderboardSnapshot] ${op} failed:`, message);
}

/**
 * Produces a deterministic snapshot cacheKey matching spr-engine's '{}' convention
 * for the default overall leaderboard.
 */
export function buildLeaderboardSnapshotKey(
  prefix: 'OVERALL' | 'CLASS' | 'ACTIVE',
  filters: Record<string, string | number | undefined>
): string {
  const sorted: Record<string, string | number> = {};
  for (const key of Object.keys(filters).sort()) {
    const val = filters[key];
    if (val !== undefined && val !== '') {
      sorted[key] = val;
    }
  }
  const serialized = JSON.stringify(sorted);
  if (prefix === 'OVERALL') {
    return serialized; // '{}' for default overall leaderboard
  }
  return `${prefix}:${serialized}`;
}

export async function getLeaderboardSnapshot<T = any>(cacheKey: string): Promise<T | null> {
  try {
    const row = await prisma.leaderboardSnapshot.findUnique({
      where: { cacheKey },
      select: { payload: true },
    });
    if (!row || row.payload == null) return null;
    return row.payload as T;
  } catch (err) {
    handleSnapshotError(`read(${cacheKey})`, err);
    return null;
  }
}

export async function saveLeaderboardSnapshot(cacheKey: string, payload: unknown): Promise<void> {
  try {
    await prisma.leaderboardSnapshot.upsert({
      where: { cacheKey },
      create: {
        cacheKey,
        payload: payload as any,
      },
      update: {
        payload: payload as any,
      },
    });
  } catch (err) {
    handleSnapshotError(`write(${cacheKey})`, err);
  }
}

/**
 * Marks all cached leaderboard snapshots stale by removing them so the very next
 * cold request rebuilds and saves each requested view once.
 * Deduped so bursts of mutations execute a single DELETE.
 */
export async function clearLeaderboardSnapshots(): Promise<void> {
  if (inFlightClear) {
    return inFlightClear;
  }
  inFlightClear = (async () => {
    try {
      await prisma.leaderboardSnapshot.deleteMany({});
    } catch (err) {
      handleSnapshotError('clear', err);
    } finally {
      inFlightClear = null;
    }
  })();
  return inFlightClear;
}

export function scheduleClearLeaderboardSnapshots(): void {
  void clearLeaderboardSnapshots();
}
