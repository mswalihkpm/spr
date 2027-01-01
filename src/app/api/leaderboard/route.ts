export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import {
  calculateAllLeaderboards,
  calculateClassRankingLeaderboard,
  calculateActiveLeaderboard,
  getCachedCategories,
  onInvalidateEngine,
} from '@/lib/spr-engine';
import {
  buildLeaderboardSnapshotKey,
  getLeaderboardSnapshot,
  saveLeaderboardSnapshot,
} from '@/lib/leaderboard-snapshot';

const EDGE_CACHE_HEADER = 'public, max-age=180, s-maxage=900, stale-while-revalidate=3600';
const NO_CACHE_HEADER = 'private, no-cache, no-store, must-revalidate';
const MEMORY_CACHE_TTL_MS = 15 * 60 * 1000;

const responseMemoryCache = new Map<string, { timestamp: number; payload: any }>();

onInvalidateEngine(() => {
  responseMemoryCache.clear();
});

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const viewType = searchParams.get('type') || searchParams.get('view') || '';
    const classId = searchParams.get('classId') || undefined;
    const schoolId = searchParams.get('schoolId') || undefined;
    let categoryId = searchParams.get('categoryId') || searchParams.get('cat') || undefined;
    const subcategoryId = searchParams.get('subcategoryId') || searchParams.get('sub') || undefined;
    const stream = searchParams.get('stream') || undefined;
    const fest = searchParams.get('fest') || undefined;
    const academicYearId = searchParams.get('academicYearId') || undefined;

    const isFresh = searchParams.get('fresh') === 'true' || searchParams.has('t');
    const makeHeaders = (source: 'MEMORY' | 'SNAPSHOT' | 'COMPUTED') => ({
      'Cache-Control': isFresh ? NO_CACHE_HEADER : EDGE_CACHE_HEADER,
      'X-SPR-Leaderboard-Source': source,
    });

    // 1. Handle Active Leaderboard Request (Last X Days / Cutoff Date)
    const isActiveMode =
      viewType.toLowerCase() === 'active' ||
      searchParams.get('mode')?.toLowerCase() === 'active' ||
      searchParams.get('active') === 'true';

    if (isActiveMode) {
      const parsedDays = searchParams.get('days') ? parseInt(searchParams.get('days')!, 10) : undefined;
      const customDays = parsedDays !== undefined && !Number.isNaN(parsedDays) ? parsedDays : undefined;
      const customDate = searchParams.get('date') || searchParams.get('sinceDate') || undefined;

      const snapshotKey = buildLeaderboardSnapshotKey('ACTIVE', {
        days: customDays,
        customDate,
        classId,
        schoolId,
        academicYearId,
        categoryId,
        subcategoryId,
      });

      if (!isFresh) {
        const mem = responseMemoryCache.get(snapshotKey);
        if (mem && Date.now() - mem.timestamp < MEMORY_CACHE_TTL_MS) {
          return NextResponse.json(mem.payload, { headers: makeHeaders('MEMORY') });
        }

        const snapshot = await getLeaderboardSnapshot(snapshotKey);
        if (snapshot) {
          responseMemoryCache.set(snapshotKey, { timestamp: Date.now(), payload: snapshot });
          return NextResponse.json(snapshot, { headers: makeHeaders('SNAPSHOT') });
        }
      }

      const [categories, activeResult] = await Promise.all([
        getCachedCategories(),
        calculateActiveLeaderboard({
          days: customDays,
          customDate,
          classId,
          schoolId,
          academicYearId,
          categoryId,
          subcategoryId,
        }),
      ]);

      const payload = {
        type: 'ACTIVE_LEADERBOARD',
        leaderboard: activeResult.leaderboard,
        categories,
        totalStudents: activeResult.totalStudents,
        activeSettings: activeResult.activeSettings,
      };

      responseMemoryCache.set(snapshotKey, { timestamp: Date.now(), payload });
      await saveLeaderboardSnapshot(snapshotKey, payload);

      return NextResponse.json(payload, { headers: makeHeaders('COMPUTED') });
    }

    // 2. Handle Class Ranking Leaderboard Request
    const isClassRanking =
      viewType.toLowerCase() === 'class' ||
      viewType.toLowerCase() === 'classes' ||
      categoryId === 'CLASS_RANKING' ||
      categoryId === 'CLASSES';

    if (isClassRanking) {
      const snapshotKey = buildLeaderboardSnapshotKey('CLASS', { academicYearId });

      if (!isFresh) {
        const mem = responseMemoryCache.get(snapshotKey);
        if (mem && Date.now() - mem.timestamp < MEMORY_CACHE_TTL_MS) {
          return NextResponse.json(mem.payload, { headers: makeHeaders('MEMORY') });
        }

        const snapshot = await getLeaderboardSnapshot(snapshotKey);
        if (snapshot) {
          responseMemoryCache.set(snapshotKey, { timestamp: Date.now(), payload: snapshot });
          return NextResponse.json(snapshot, { headers: makeHeaders('SNAPSHOT') });
        }
      }

      const [categories, classRankings] = await Promise.all([
        getCachedCategories(),
        calculateClassRankingLeaderboard({ academicYearId }),
      ]);

      const payload = {
        type: 'CLASS_RANKING',
        leaderboard: classRankings,
        categories,
        totalClasses: classRankings.length,
        totalStudents: classRankings.reduce((sum, c) => sum + c.totalStudents, 0),
      };

      responseMemoryCache.set(snapshotKey, { timestamp: Date.now(), payload });
      await saveLeaderboardSnapshot(snapshotKey, payload);

      return NextResponse.json(payload, { headers: makeHeaders('COMPUTED') });
    }

    // 3. Standard Overall / Filtered Leaderboard Request
    // Only load categories early if we need to translate a category code (e.g. 'ISLAMIC') to its ID
    let resolvedCategories: any[] | null = null;
    if (categoryId && !categoryId.startsWith('cm')) {
      resolvedCategories = await getCachedCategories();
      const targetCode = categoryId.toUpperCase();
      const matchedCat = resolvedCategories.find((c: any) => c.code === targetCode);
      if (matchedCat) {
        categoryId = matchedCat.id;
      }
    }

    const snapshotKey = buildLeaderboardSnapshotKey('OVERALL', {
      classId,
      schoolId,
      categoryId,
      subcategoryId,
      stream,
      fest,
      academicYearId,
    });

    if (!isFresh) {
      const mem = responseMemoryCache.get(snapshotKey);
      if (mem && Date.now() - mem.timestamp < MEMORY_CACHE_TTL_MS) {
        return NextResponse.json(mem.payload, { headers: makeHeaders('MEMORY') });
      }

      const snapshot = await getLeaderboardSnapshot(snapshotKey);
      if (snapshot) {
        responseMemoryCache.set(snapshotKey, { timestamp: Date.now(), payload: snapshot });
        return NextResponse.json(snapshot, { headers: makeHeaders('SNAPSHOT') });
      }
    }

    const [categories, entries] = await Promise.all([
      resolvedCategories ? Promise.resolve(resolvedCategories) : getCachedCategories(),
      calculateAllLeaderboards({
        classId,
        schoolId,
        categoryId,
        subcategoryId,
        stream,
        fest,
        academicYearId,
      }),
    ]);

    const payload = {
      leaderboard: entries,
      categories,
      totalStudents: entries.length,
    };

    responseMemoryCache.set(snapshotKey, { timestamp: Date.now(), payload });
    await saveLeaderboardSnapshot(snapshotKey, payload);

    return NextResponse.json(payload, { headers: makeHeaders('COMPUTED') });
  } catch (error: any) {
    console.error('Leaderboard calculation error:', error);
    return NextResponse.json({ error: 'Failed to calculate leaderboard.' }, { status: 500 });
  }
}
