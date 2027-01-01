'use client';

import React, { useEffect, useRef, useState } from 'react';

interface ScrollRevealProps {
  children: React.ReactNode;
  unlocked: boolean;
  delay?: number;
  className?: string;
  direction?: 'up' | 'fade' | 'scale';
  immediate?: boolean;
}

export default function ScrollReveal({
  children,
  unlocked,
  delay = 0,
  className = '',
  direction = 'up',
  immediate = false,
}: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    if (!unlocked) {
      setInView(false);
      return;
    }

    if (immediate) {
      setInView(true);
      return;
    }

    const el = ref.current;
    if (!el) return;

    // Immediately reveal if already above or inside the viewport once unlocked
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.96) {
      setInView(true);
      return;
    }

    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) {
      setInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setInView(true);
            observer.disconnect();
          }
        });
      },
      {
        threshold: 0.06,
        rootMargin: '0px 0px -30px 0px',
      }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [unlocked, immediate]);

  const visible = unlocked && inView;

  const transformClasses =
    direction === 'fade'
      ? ''
      : visible
      ? 'translate-y-0 scale-100 will-change-transform'
      : direction === 'up'
      ? 'translate-y-10 will-change-transform'
      : 'translate-y-6 scale-[0.98] will-change-transform';

  return (
    <div
      ref={ref}
      style={{
        transitionDelay: visible ? `${delay}ms` : '0ms',
        transitionDuration: '520ms',
        transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
      }}
      className={`transition-all max-sm:!opacity-100 max-sm:!translate-y-0 max-sm:!scale-100 max-sm:!pointer-events-auto max-sm:!transition-none ${
        visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      } ${transformClasses} ${className}`}
    >
      {children}
    </div>
  );
}
