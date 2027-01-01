export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { calculateAllLeaderboards, getCachedCategories, onInvalidateEngine } from '@/lib/spr-engine';
import { fetchOrGetAcademicMasterData } from '@/lib/academic-cache';
import { onInvalidateBootstrapCache } from '@/lib/cache-invalidation';
import { sanitizeSubcategoryLogo } from '@/lib/logo-utils';
import { getLeaderboardSnapshot, saveLeaderboardSnapshot } from '@/lib/leaderboard-snapshot';

let cachedBootstrap: { timestamp: number; payload: any } | null = null;
const BOOTSTRAP_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes in-memory warm cache (invalidated on mutations)
const EDGE_CACHE_HEADER = 'public, max-age=180, s-maxage=900, stale-while-revalidate=3600';

onInvalidateEngine(() => {
  cachedBootstrap = null;
});

onInvalidateBootstrapCache(() => {
  cachedBootstrap = null;
});

/**
 * Unified public cold-start bootstrap endpoint.
 * Replaces separate cold-start function invocations with a single edge-cached + memory-cached payload.
 * On serverless cold starts, reads the single-row '{}' LeaderboardSnapshot instead of running the
 * 9-query getActiveStudentsSnapshot() calculation whenever the snapshot row exists.
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const force = searchParams.get('force') === 'true' || searchParams.has('t');

    if (!force && cachedBootstrap && Date.now() - cachedBootstrap.timestamp < BOOTSTRAP_CACHE_TTL_MS) {
      return NextResponse.json(cachedBootstrap.payload, {
        headers: {
          'Cache-Control': EDGE_CACHE_HEADER,
          'X-SPR-Bootstrap': 'HIT',
        },
      });
    }

    const overallSnapshot = !force
      ? await getLeaderboardSnapshot<{ leaderboard: any[]; categories: any[]; totalStudents?: number }>('{}')
      : null;

    const leaderboardAndCategoriesPromise = overallSnapshot &&
      Array.isArray(overallSnapshot.leaderboard) &&
      Array.isArray(overallSnapshot.categories)
      ? Promise.resolve({
          categories: overallSnapshot.categories,
          leaderboard: overallSnapshot.leaderboard,
          fromSnapshot: true,
        })
      : Promise.all([getCachedCategories(), calculateAllLeaderboards({})]).then(
          async ([categories, leaderboard]) => {
            await saveLeaderboardSnapshot('{}', {
              leaderboard,
              categories,
              totalStudents: leaderboard.length,
            });
            return { categories, leaderboard, fromSnapshot: false };
          }
        );

    const [academic, lbBundle, news, rawSubcategories] = await Promise.all([
      fetchOrGetAcademicMasterData(force),
      leaderboardAndCategoriesPromise,
      prisma.news.findMany({
        where: { active: true },
        orderBy: { publishedAt: 'desc' },
        take: 30,
      }),
      prisma.subcategory.findMany({
        select: {
          id: true,
          categoryId: true,
          name: true,
          code: true,
          logoUrl: true,
          hasLevels: true,
          levelGroup: true,
          allowedLevelIds: true,
          hasMaxScore: true,
          maxScore: true,
          weight: true,
          displayOrder: true,
          active: true,
          createdAt: true,
          updatedAt: true,
          category: {
            select: { id: true, name: true, code: true },
          },
        },
        orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
      }),
    ]);

    const subcategories = rawSubcategories.map((sub: any) => ({
      ...sub,
      logoUrl: sanitizeSubcategoryLogo(sub.code, sub.logoUrl),
    }));

    const payload = {
      academic,
      categories: lbBundle.categories,
      leaderboard: lbBundle.leaderboard,
      news,
      subcategories,
    };

    if (!force) {
      cachedBootstrap = { timestamp: Date.now(), payload };
    }

    return NextResponse.json(payload, {
      headers: {
        'Cache-Control': force
          ? 'private, no-cache, no-store, must-revalidate'
          : EDGE_CACHE_HEADER,
        'X-SPR-Bootstrap': lbBundle.fromSnapshot ? 'SNAPSHOT' : 'MISS',
      },
    });
  } catch (error: any) {
    console.error('Bootstrap API error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to load SPR bootstrap data.' },
      { status: 500 }
    );
  }
}
