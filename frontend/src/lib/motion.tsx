import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Hardware-accelerated GSAP stagger container for command grids, KPI cards, and feed lists.
 * Animates only transform (y/scale) + opacity with automatic cleanup via gsap.context().
 */
export function StaggerReveal({
  children,
  className,
  selector = '.gsap-item',
  stagger = 0.045,
  y = 14,
}: {
  children: React.ReactNode;
  className?: string;
  selector?: string;
  stagger?: number;
  y?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || prefersReducedMotion()) return;

    const ctx = gsap.context(() => {
      const targets = el.querySelectorAll(selector);
      if (targets.length === 0) return;
      gsap.fromTo(
        targets,
        { opacity: 0, y, scale: 0.985 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.48,
          stagger,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        }
      );
    }, containerRef);

    return () => ctx.revert();
  }, [selector, stagger, y]);

  return (
    <div ref={containerRef} className={className}>
      {children}
    </div>
  );
}

/**
 * Smooth GSAP route/panel reveal wrapper.
 */
export function PageReveal({
  children,
  routeKey,
  className,
}: {
  children: React.ReactNode;
  routeKey: string;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        el,
        { opacity: 0, y: 10 },
        { opacity: 1, y: 0, duration: 0.36, ease: 'power2.out', clearProps: 'transform,opacity' }
      );
    }, ref);

    return () => ctx.revert();
  }, [routeKey]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

/**
 * Zero-re-render GSAP interpolated numeric KPI counter (tabular-nums).
 */
export function AnimatedNumber({
  value,
  formatter = (v: number) => Math.round(v).toLocaleString(),
  className,
}: {
  value: number;
  formatter?: (v: number) => string;
  className?: string;
}) {
  const spanRef = useRef<HTMLSpanElement>(null);
  const currentValRef = useRef<{ val: number }>({ val: 0 });

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;

    if (prefersReducedMotion()) {
      el.textContent = formatter(value);
      currentValRef.current.val = value;
      return;
    }

    const tween = gsap.to(currentValRef.current, {
      val: value,
      duration: 0.75,
      ease: 'power3.out',
      onUpdate: () => {
        if (spanRef.current) {
          spanRef.current.textContent = formatter(currentValRef.current.val);
        }
      },
    });

    return () => {
      tween.kill();
    };
  }, [value, formatter]);

  return (
    <span ref={spanRef} className={className}>
      {formatter(value)}
    </span>
  );
}

/**
 * Wispr-inspired flowing vector signal line for live AI / Telemetry headers.
 */
export function TelemetryFlowSignal({ active = true }: { active?: boolean }) {
  return (
    <svg width="42" height="14" viewBox="0 0 42 14" fill="none" className="shrink-0">
      <path
        d="M1 7 C 8 2, 14 12, 21 7 C 28 2, 34 12, 41 7"
        stroke="rgba(13, 148, 136, 0.25)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {active && (
        <path
          d="M1 7 C 8 2, 14 12, 21 7 C 28 2, 34 12, 41 7"
          stroke="#0D9488"
          strokeWidth="1.75"
          strokeLinecap="round"
          className="resq-flow-path"
        />
      )}
    </svg>
  );
}
