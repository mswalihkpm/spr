'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { RefreshCw } from 'lucide-react';

function playBounceNotificationSound(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      // Browser blocked autoplay before user interaction
      ctx.close().catch(() => {});
      return false;
    }

    const now = ctx.currentTime;

    // Two gentle bouncy chime notes simulating a subtle notification bounce
    const notes = [
      { start: 0, freqStart: 520, freqEnd: 780, duration: 0.14, gain: 0.12 },
      { start: 0.16, freqStart: 660, freqEnd: 990, duration: 0.18, gain: 0.08 },
      { start: 0.36, freqStart: 880, freqEnd: 1040, duration: 0.14, gain: 0.045 },
    ];

    notes.forEach(({ start, freqStart, freqEnd, duration, gain }) => {
      const osc = ctx.createOscillator();
      const vol = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqStart, now + start);
      osc.frequency.exponentialRampToValueAtTime(freqEnd, now + start + duration * 0.55);
      osc.frequency.exponentialRampToValueAtTime(freqStart * 1.15, now + start + duration);

      vol.gain.setValueAtTime(0.0001, now + start);
      vol.gain.linearRampToValueAtTime(gain, now + start + 0.02);
      vol.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);

      osc.connect(vol);
      vol.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + duration + 0.02);
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 900);

    return true;
  } catch {
    return false;
  }
}

export default function AppUpdateNotification() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [latestVersionInfo, setLatestVersionInfo] = useState<{
    version?: string;
    buildId?: string;
  } | null>(null);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const soundPlayedRef = useRef(false);

  // Check for app updates via API and ServiceWorker
  const checkForUpdates = useCallback(async () => {
    try {
      // 1. Fetch latest server build information
      const res = await fetch(`/api/app-version?t=${Date.now()}`, {
        cache: 'no-store',
        headers: { Pragma: 'no-cache', 'Cache-Control': 'no-cache' },
      });

      if (res.ok) {
        const data = await res.json();
        const serverBuild = data.buildId || data.version;

        if (serverBuild && typeof window !== 'undefined') {
          const storedBuild = localStorage.getItem('spr_app_version_build');

          if (!storedBuild) {
            // Initial save on first app opening
            localStorage.setItem('spr_app_version_build', serverBuild);
          } else if (storedBuild !== serverBuild) {
            // New version detected on server
            setLatestVersionInfo({ version: data.version, buildId: serverBuild });
            setUpdateAvailable(true);
            return;
          }
        }
      }
    } catch {
      // Silently proceed if network is temporarily unavailable
    }

    // 2. Check ServiceWorker registration update
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          reg.update().catch(() => {});

          if (reg.waiting) {
            setWaitingWorker(reg.waiting);
            setUpdateAvailable(true);
          }

          reg.addEventListener('updatefound', () => {
            const newWorker = reg.installing;
            if (newWorker) {
              newWorker.addEventListener('statechange', () => {
                if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                  setWaitingWorker(newWorker);
                  setUpdateAvailable(true);
                }
              });
            }
          });
        }
      } catch {}
    }
  }, []);

  useEffect(() => {
    // Initial check on app opening after a gentle delay
    const timer = setTimeout(() => {
      checkForUpdates();
    }, 1500);

    // Re-check when user focuses back to the window
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkForUpdates();
      }
    };

    window.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', checkForUpdates);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', checkForUpdates);
    };
  }, [checkForUpdates]);

  // Play bouncing notification sound when update dot appears (with gesture unlock fallback)
  useEffect(() => {
    if (!updateAvailable || soundPlayedRef.current) return;

    const played = playBounceNotificationSound();
    if (played) {
      soundPlayedRef.current = true;
      return;
    }

    const handleFirstGesture = () => {
      if (!soundPlayedRef.current) {
        if (playBounceNotificationSound()) {
          soundPlayedRef.current = true;
        }
      }
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };

    window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
    window.addEventListener('keydown', handleFirstGesture, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };
  }, [updateAvailable]);

  const handleUpdateNow = async () => {
    if (isUpdating) return;
    setIsUpdating(true);

    try {
      // 1. Tell service worker to activate new version
      if (waitingWorker) {
        waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      }

      // 2. Clear browser cache storage
      if (typeof window !== 'undefined' && 'caches' in window) {
        try {
          const cacheKeys = await caches.keys();
          await Promise.all(cacheKeys.map((key) => caches.delete(key)));
        } catch {}
      }

      // 3. Mark the new build version in localStorage so the dot clears
      if (latestVersionInfo?.buildId) {
        localStorage.setItem('spr_app_version_build', latestVersionInfo.buildId);
      }

      // 4. Reload the application
      setTimeout(() => {
        window.location.reload();
      }, 350);
    } catch {
      window.location.reload();
    }
  };

  if (!updateAvailable) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={handleUpdateNow}
      disabled={isUpdating}
      aria-label="Update available — click to refresh"
      title={latestVersionInfo?.version ? `Update ready (v${latestVersionInfo.version}) — click to refresh` : 'Update ready — click to refresh'}
      className="fixed top-3 left-1/2 -translate-x-1/2 z-[1000] p-2 flex items-center justify-center cursor-pointer focus:outline-none group"
    >
      <span className="relative flex h-4 w-4 items-center justify-center animate-bounce">
        <span className="absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75 animate-ping" />
        <span className="relative inline-flex h-3.5 w-3.5 rounded-full bg-gradient-to-tr from-amber-500 via-amber-400 to-yellow-300 border-2 border-white shadow-[0_0_16px_rgba(245,158,11,0.9)] group-hover:scale-125 transition-transform items-center justify-center">
          {isUpdating && <RefreshCw className="w-2.5 h-2.5 text-slate-950 animate-spin" />}
        </span>
      </span>
    </button>
  );
}
