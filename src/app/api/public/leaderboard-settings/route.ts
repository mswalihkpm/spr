export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { getActiveLeaderboardSettings } from '@/lib/spr-engine';

const EDGE_CACHE_HEADER = 'public, max-age=180, s-maxage=900, stale-while-revalidate=3600';

/**
 * Public read-only endpoint for active leaderboard window settings.
 * Intentionally excludes admin identity fields (updatedBy) and avoids cookies/headers
 * so responses remain safely cacheable on Vercel Edge CDN and client localStorage.
 */
export async function GET() {
  try {
    const settings = await getActiveLeaderboardSettings();
    return NextResponse.json(
      {
        settings: {
          days: settings.days,
          mode: settings.mode,
          customDate: settings.customDate,
          cutoffDate: settings.cutoffDate,
          updatedAt: settings.updatedAt,
        },
      },
      {
        headers: {
          'Cache-Control': EDGE_CACHE_HEADER,
        },
      }
    );
  } catch (error) {
    console.error('Failed to get public leaderboard settings:', error);
    return NextResponse.json(
      { error: 'Failed to fetch active leaderboard settings.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
