'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { ChevronDown } from 'lucide-react';

const TOTAL_FRAMES = 55;

function getFramePath(index: number): string {
  const padded = String(index + 1).padStart(3, '0');
  return `/hero-frames/frame-${padded}.webp`;
}

interface MosqueScrollHeroProps {
  onProgressChange?: (progress: number) => void;
  onReachEnd?: (reached: boolean) => void;
  children?: React.ReactNode;
}

export default function MosqueScrollHero({
  onProgressChange,
  onReachEnd,
  children,
}: MosqueScrollHeroProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imagesRef = useRef<(HTMLImageElement | null)[]>(new Array(TOTAL_FRAMES).fill(null));
  const loadedFlagsRef = useRef<boolean[]>(new Array(TOTAL_FRAMES).fill(false));
  const targetFrameRef = useRef<number>(0);
  const currentFrameRef = useRef<number>(0);
  const lastDrawnFrameRef = useRef<number>(-1);
  const lastProgressRef = useRef<number>(-1);
  const lastReachedRef = useRef<boolean>(false);
  const rafRef = useRef<number | null>(null);
  const autoScrollRafRef = useRef<number | null>(null);
  const isAutoScrollingRef = useRef<boolean>(false);
  const lastAutoFinishRef = useRef<number>(0);
  const lastScrollYRef = useRef<number>(0);

  const [progress, setProgress] = useState(0);
  const [firstFrameReady, setFirstFrameReady] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);

  // Enable frame preloading and scroll-linked animation strictly on PC/desktop (>= 640px)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 640px)');
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Draw the requested frame (or closest loaded fallback) with object-cover framing
  const drawFrame = useCallback((frameFloat: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const clamped = Math.max(0, Math.min(TOTAL_FRAMES - 1, Math.round(frameFloat)));

    // Pick exact loaded frame or nearest available loaded frame
    let imgToDraw: HTMLImageElement | null = null;
    if (loadedFlagsRef.current[clamped] && imagesRef.current[clamped]) {
      imgToDraw = imagesRef.current[clamped];
    } else {
      for (let offset = 1; offset < TOTAL_FRAMES; offset++) {
        const lower = clamped - offset;
        const upper = clamped + offset;
        if (lower >= 0 && loadedFlagsRef.current[lower] && imagesRef.current[lower]) {
          imgToDraw = imagesRef.current[lower];
          break;
        }
        if (upper < TOTAL_FRAMES && loadedFlagsRef.current[upper] && imagesRef.current[upper]) {
          imgToDraw = imagesRef.current[upper];
          break;
        }
      }
    }

    if (!imgToDraw || !imgToDraw.naturalWidth || !imgToDraw.naturalHeight) return;

    const cw = canvas.width;
    const ch = canvas.height;
    const iw = imgToDraw.naturalWidth;
    const ih = imgToDraw.naturalHeight;

    const canvasAspect = cw / ch;
    const imgAspect = iw / ih;

    let sx = 0;
    let sy = 0;
    let sw = iw;
    let sh = ih;

    if (imgAspect > canvasAspect) {
      // Image is wider than viewport: crop sides evenly, keeping center minarets/dome framed
      sw = ih * canvasAspect;
      sx = (iw - sw) / 2;
    } else {
      // Image is taller than viewport: anchor higher so minarets and golden dome stay nicely framed
      sh = iw / canvasAspect;
      sy = (ih - sh) * 0.25;
    }

    ctx.drawImage(imgToDraw, sx, sy, sw, sh, 0, 0, cw, ch);
    lastDrawnFrameRef.current = clamped;
  }, []);

  // Keep canvas crisp on resize & HiDPI screens
  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      drawFrame(currentFrameRef.current);
    }
  }, [drawFrame]);

  // Progressive preload: PC only — skip downloading all 55 frames on mobile
  useEffect(() => {
    if (!isDesktop) return;
    let cancelled = false;

    const loadSingleFrame = (index: number): Promise<void> => {
      return new Promise((resolve) => {
        if (cancelled || loadedFlagsRef.current[index]) {
          resolve();
          return;
        }
        const img = new window.Image();
        img.decoding = 'async';
        if (index === 0) {
          img.fetchPriority = 'high';
        }
        img.onload = () => {
          if (cancelled) {
            resolve();
            return;
          }
          imagesRef.current[index] = img;
          loadedFlagsRef.current[index] = true;
          if (index === 0) {
            setFirstFrameReady(true);
            resizeCanvas();
            drawFrame(currentFrameRef.current);
          } else if (Math.abs(Math.round(currentFrameRef.current) - index) <= 1) {
            drawFrame(currentFrameRef.current);
          }
          resolve();
        };
        img.onerror = () => resolve();
        img.src = getFramePath(index);
      });
    };

    const runPreload = async () => {
      // 1. Load frame 001 immediately so the initial view is razor-sharp right at open
      await loadSingleFrame(0);
      if (cancelled) return;

      // 2. Build prioritized queue: last frame + evenly spaced keyframes, then every remaining frame
      const queue: number[] = [];
      const seen = new Set<number>([0]);
      const push = (i: number) => {
        if (i >= 0 && i < TOTAL_FRAMES && !seen.has(i)) {
          seen.add(i);
          queue.push(i);
        }
      };

      push(TOTAL_FRAMES - 1);
      for (let i = 4; i < TOTAL_FRAMES; i += 4) push(i);
      for (let i = 2; i < TOTAL_FRAMES; i += 4) push(i);
      for (let i = 1; i < TOTAL_FRAMES; i++) push(i);

      // Load in gentle concurrent batches of 6 so the main thread stays buttery smooth
      const concurrency = 6;
      for (let i = 0; i < queue.length; i += concurrency) {
        if (cancelled) break;
        const batch = queue.slice(i, i + concurrency);
        await Promise.all(batch.map((idx) => loadSingleFrame(idx)));
      }
    };

    runPreload();

    return () => {
      cancelled = true;
    };
  }, [isDesktop, drawFrame, resizeCanvas]);

  // Bind scroll, wheel, resize listeners + fast auto-complete hero scroll (PC only)
  useEffect(() => {
    if (!isDesktop) return;

    const getScrollableEnd = () => {
      const container = containerRef.current;
      if (!container) return 0;
      // Full height of hero section (past the sticky last frame) so standings appear immediately below the fixed header
      return Math.max(container.offsetTop + container.offsetHeight - 12, 1);
    };

    const computeScrollProgress = () => {
      const container = containerRef.current;
      if (!container) return 0;
      const rect = container.getBoundingClientRect();
      const scrollable = Math.max(container.offsetHeight - window.innerHeight, 1);
      return Math.max(0, Math.min(1, -rect.top / scrollable));
    };

    const cancelAutoScroll = () => {
      if (autoScrollRafRef.current) {
        cancelAnimationFrame(autoScrollRafRef.current);
        autoScrollRafRef.current = null;
      }
      isAutoScrollingRef.current = false;
    };

    const animateScrollTo = (targetY: number, durationMs = 620, unlockImmediately = false) => {
      if (isAutoScrollingRef.current) return;
      cancelAutoScroll();
      isAutoScrollingRef.current = true;

      if (unlockImmediately && !lastReachedRef.current) {
        lastReachedRef.current = true;
        onReachEnd?.(true);
      }

      const startY = window.scrollY;
      const delta = targetY - startY;
      if (Math.abs(delta) < 4) {
        isAutoScrollingRef.current = false;
        return;
      }

      const startTime = performance.now();
      const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

      const step = (now: number) => {
        const elapsed = now - startTime;
        const ratio = Math.min(1, elapsed / durationMs);
        const eased = easeOutCubic(ratio);
        window.scrollTo({ top: Math.round(startY + delta * eased), behavior: 'instant' as ScrollBehavior });

        if (ratio < 1) {
          autoScrollRafRef.current = requestAnimationFrame(step);
        } else {
          autoScrollRafRef.current = null;
          isAutoScrollingRef.current = false;
          lastAutoFinishRef.current = performance.now();
          lastScrollYRef.current = window.scrollY;
        }
      };

      autoScrollRafRef.current = requestAnimationFrame(step);
    };

    const triggerSnapDown = () => {
      const endY = getScrollableEnd();
      if (endY > 0) animateScrollTo(endY, 760, true);
    };

    const handleScroll = () => {
      const currentY = window.scrollY;
      const prevY = lastScrollYRef.current;
      const scrollingDown = currentY > prevY + 2;
      lastScrollYRef.current = currentY;

      const p = computeScrollProgress();
      targetFrameRef.current = p * (TOTAL_FRAMES - 1);

      if (Math.abs(p - lastProgressRef.current) > 0.002 || p === 0 || p === 1) {
        lastProgressRef.current = p;
        setProgress(p);
        onProgressChange?.(p);
      }

      const reached = p >= 0.65 ? true : p < 0.45 ? false : lastReachedRef.current;
      if (reached !== lastReachedRef.current) {
        lastReachedRef.current = reached;
        onReachEnd?.(reached);
      }

      // If user starts scrolling down anywhere before standings land (including on the final sticky frame), auto-complete straight onto standings
      const cooldownOk = performance.now() - lastAutoFinishRef.current > 450;
      const standingsY = getScrollableEnd();
      if (scrollingDown && !isAutoScrollingRef.current && cooldownOk && currentY > 6 && currentY < standingsY - 24) {
        triggerSnapDown();
      }
    };

    const handleWheel = (e: WheelEvent) => {
      // Allow normal scrolling inside hero overlays (e.g. search results dropdown)
      if ((e.target as HTMLElement | null)?.closest('.overflow-y-auto')) return;

      const cooldownOk = performance.now() - lastAutoFinishRef.current > 450;
      if (isAutoScrollingRef.current) {
        e.preventDefault();
        return;
      }

      const endY = getScrollableEnd();
      const y = window.scrollY;

      // One downward scroll anywhere on the opening frame or final sticky frame immediately finishes all 55 frames & reveals standings
      if (e.deltaY > 0 && y < endY - 20 && cooldownOk) {
        e.preventDefault();
        triggerSnapDown();
      } else if (e.deltaY < 0 && y > 8 && y <= endY + 28 && cooldownOk) {
        // Scrolling back up from the very top of standings snaps smoothly back to Frame 001
        e.preventDefault();
        animateScrollTo(0, 620, false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const endY = getScrollableEnd();
      if ((e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') && window.scrollY < endY - 8) {
        e.preventDefault();
        triggerSnapDown();
      }
    };

    const tick = () => {
      const target = targetFrameRef.current;
      const current = currentFrameRef.current;
      const diff = target - current;

      if (Math.abs(diff) > 0.12) {
        // Fast, responsive interpolation so frames scrub rapidly with the auto-complete scroll
        const next = current + diff * 0.45;
        currentFrameRef.current = next;
        const rounded = Math.round(next);
        if (rounded !== lastDrawnFrameRef.current) {
          drawFrame(rounded);
        }
      } else if (Math.round(target) !== lastDrawnFrameRef.current) {
        currentFrameRef.current = target;
        drawFrame(target);
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    lastScrollYRef.current = window.scrollY;
    resizeCanvas();
    handleScroll();
    rafRef.current = requestAnimationFrame(tick);

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('wheel', handleWheel, { passive: false });
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', resizeCanvas, { passive: true });

    return () => {
      cancelAutoScroll();
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', resizeCanvas);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isDesktop, drawFrame, resizeCanvas, onProgressChange, onReachEnd]);

  // Smooth fade opacities tuned for a quick, punchy scroll transition
  const overlayOpacity = Math.max(0, 1 - progress / 0.38);
  const shadeOpacity = Math.max(0, 1 - progress / 0.55);
  const hintOpacity = Math.max(0, 1 - progress / 0.22);
  const lightBlendOpacity = Math.max(0, Math.min(1, (progress - 0.42) / 0.58));
  const darkBlendOpacity = Math.max(0, Math.min(1, (progress - 0.62) / 0.38));

  return (
    <section
      ref={containerRef}
      aria-label="Ma'din School of Excellence Showcase"
      className="hidden sm:block relative w-full h-[185vh] bg-[#f8fafc] dark:bg-[#072E55] print:hidden select-none"
    >
      <div className="sticky top-0 left-0 w-full h-[100svh] overflow-hidden bg-[#072E55]">
        {/* Zero-JS instant paint of Frame 001 so the very first frame appears immediately on open */}
        <img
          src="/hero-frames/frame-001.webp"
          alt="Ma'din School of Excellence Mosque"
          fetchPriority="high"
          className={`absolute inset-0 w-full h-full object-cover object-[50%_25%] transition-opacity duration-300 pointer-events-none ${
            firstFrameReady && progress > 0.001 ? 'opacity-0' : 'opacity-100'
          }`}
        />

        {/* High-FPS scroll-scrubbed frame sequence canvas (all 55 frames) */}
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full block pointer-events-none"
          aria-hidden="true"
        />

        {/* Rich Black Shade Overlay on First Frame for Crisp Readability of Hero Components */}
        <div
          className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/50 to-black/70 pointer-events-none"
          style={{ opacity: shadeOpacity }}
          aria-hidden="true"
        />

        {/* Subtle ambient top edge vignette for header legibility */}
        <div
          className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#04182E]/60 via-[#04182E]/20 to-transparent pointer-events-none dark:block"
          style={{ opacity: Math.max(0, 1 - lightBlendOpacity * 0.85) }}
          aria-hidden="true"
        />

        {/* LIGHT MODE: Large airy white/light shade sweeping across the last frame into #f8fafc light mode */}
        <div
          className="dark:hidden absolute inset-0 pointer-events-none"
          style={{
            opacity: lightBlendOpacity,
            background:
              'linear-gradient(to bottom, rgba(248, 250, 252, 0.25) 0%, rgba(248, 250, 252, 0.50) 35%, rgba(248, 250, 252, 0.82) 68%, rgba(248, 250, 252, 0.98) 90%, #f8fafc 100%)',
          }}
          aria-hidden="true"
        />
        <div
          className="dark:hidden absolute inset-x-0 bottom-0 h-[55vh] pointer-events-none"
          style={{
            opacity: Math.max(0, Math.min(1, (progress - 0.55) / 0.45)),
            background:
              'linear-gradient(to bottom, rgba(248, 250, 252, 0) 0%, rgba(248, 250, 252, 0.72) 55%, #f8fafc 100%)',
          }}
          aria-hidden="true"
        />

        {/* DARK MODE: Seamless twilight sapphire horizon blend emerging as frame 55 arrives */}
        <div
          className="hidden dark:block absolute inset-x-0 bottom-0 h-[58vh] pointer-events-none"
          style={{
            opacity: darkBlendOpacity,
            background:
              'linear-gradient(to bottom, rgba(14, 61, 107, 0) 0%, rgba(14, 61, 107, 0.58) 52%, rgba(14, 61, 107, 0.96) 88%, #0E3D6B 100%)',
          }}
          aria-hidden="true"
        />

        {/* Starting Hero Components (Displayed directly on Frame 001 with black shade, fades out quickly as zoom begins) */}
        {children && (
          <div
            className={`absolute inset-0 z-20 flex items-center justify-center pt-16 sm:pt-20 pb-24 sm:pb-20 px-4 sm:px-6 lg:px-8 transition-transform duration-100 ease-out ${
              overlayOpacity > 0.05 ? 'pointer-events-auto' : 'pointer-events-none'
            }`}
            style={{
              opacity: overlayOpacity,
              transform: `translateY(${-(1 - overlayOpacity) * 32}px) scale(${1 - (1 - overlayOpacity) * 0.03})`,
            }}
          >
            {children}
          </div>
        )}

        {/* Subtle bouncing down-arrow button on the very first frame (click jumps smoothly straight to leaderboards) */}
        <div
          className="absolute bottom-20 sm:bottom-6 inset-x-0 z-20 flex items-center justify-center pointer-events-none px-4"
          style={{
            opacity: hintOpacity,
            transform: `translateY(${(1 - hintOpacity) * 14}px)`,
          }}
        >
          <button
            type="button"
            onClick={() => {
              const container = containerRef.current;
              if (!container) return;
              const endY = Math.max(container.offsetTop + container.offsetHeight - 12, 0);
              onReachEnd?.(true);
              window.scrollTo({ top: endY, behavior: 'smooth' });
            }}
            aria-label="Jump to leaderboard standings"
            className="w-8 h-8 rounded-full border border-amber-300/60 bg-[#041427]/65 hover:bg-[#0B2A4E]/90 backdrop-blur-md flex items-center justify-center shadow-lg animate-bounce pointer-events-auto cursor-pointer transition"
          >
            <ChevronDown className="w-4 h-4 text-amber-300" />
          </button>
        </div>

        {/* Minimal golden scroll progress hairline along the bottom edge */}
        <div
          className="absolute bottom-0 inset-x-0 z-20 h-[2px] bg-white/10 pointer-events-none"
          aria-hidden="true"
        >
          <div
            className="h-full bg-gradient-to-r from-amber-300 via-amber-400 to-sky-300 origin-left transition-transform duration-75"
            style={{ transform: `scaleX(${progress})` }}
          />
        </div>
      </div>
    </section>
  );
}
