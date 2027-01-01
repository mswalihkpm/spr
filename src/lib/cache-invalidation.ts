import { revalidatePath, revalidateTag } from 'next/cache';
import { invalidateEngineCache } from '@/lib/spr-engine';
import { scheduleClearLeaderboardSnapshots } from '@/lib/leaderboard-snapshot';

/**
 * Centralized cache invalidation helpers for Vercel CDN Edge Cache
 * and in-memory server state.
 */

function safeRevalidate(pathOrTag: string, type?: 'page' | 'layout') {
  // Execute asynchronously without blocking route response execution
  setTimeout(() => {
    try {
      if (type) {
        revalidatePath(pathOrTag, type);
      } else {
        revalidatePath(pathOrTag);
      }
    } catch (err) {
      // Graceful fallback if called outside active Next.js request lifecycle
    }
  }, 0);
}

export function triggerCategoriesRevalidation() {
  invalidateEngineCache();
  safeRevalidate('/api/categories');
  safeRevalidate('/api/subcategories');
  safeRevalidate('/api/leaderboard');
  safeRevalidate('/api/display');
  safeRevalidate('/categories');
  safeRevalidate('/leaderboard');
}

export function triggerSubcategoriesRevalidation() {
  invalidateEngineCache();
  safeRevalidate('/api/subcategories');
  safeRevalidate('/api/categories');
  safeRevalidate('/subcategories');
}

export function triggerWeightsRevalidation() {
  invalidateEngineCache();
  safeRevalidate('/api/weights');
  safeRevalidate('/api/categories');
  safeRevalidate('/api/leaderboard');
  safeRevalidate('/api/display');
  safeRevalidate('/weights');
  safeRevalidate('/leaderboard');
}

const bootstrapInvalidationListeners: Array<() => void> = [];

export function onInvalidateBootstrapCache(cb: () => void) {
  bootstrapInvalidationListeners.push(cb);
}

export function invalidateBootstrapCache() {
  bootstrapInvalidationListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // Ignore listener errors
    }
  });
}

export function triggerNewsRevalidation() {
  invalidateBootstrapCache();
  safeRevalidate('/api/news');
  safeRevalidate('/api/bootstrap');
  safeRevalidate('/updates');
  safeRevalidate('/');
}

export function triggerSettingsRevalidation() {
  safeRevalidate('/api/settings');
  safeRevalidate('/api/display');
  safeRevalidate('/settings');
  safeRevalidate('/display');
}

export function triggerAcademicRevalidation() {
  invalidateEngineCache();
  safeRevalidate('/api/academic');
  safeRevalidate('/api/exams');
  safeRevalidate('/api/terms');
  safeRevalidate('/api/weights');
  safeRevalidate('/api/leaderboard');
  safeRevalidate('/api/display');
  safeRevalidate('/leaderboard');
}

export function triggerLeaderboardRevalidation() {
  invalidateEngineCache();
  scheduleClearLeaderboardSnapshots();
  safeRevalidate('/api/leaderboard');
  safeRevalidate('/api/bootstrap');
  safeRevalidate('/api/public/leaderboard-settings');
  safeRevalidate('/api/display');
  safeRevalidate('/leaderboard');
  safeRevalidate('/display');
  safeRevalidate('/');
}
