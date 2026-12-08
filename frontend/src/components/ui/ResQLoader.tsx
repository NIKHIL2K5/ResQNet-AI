import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrambleTextPlugin } from 'gsap/ScrambleTextPlugin';
import { TextPlugin } from 'gsap/TextPlugin';
import { BrandMark } from './BrandMark';

gsap.registerPlugin(ScrambleTextPlugin, TextPlugin);

const TELEMETRY_PHASES = [
  'CALIBRATING GEOSPATIAL TELEMETRY...',
  'SYNCING REGIONAL WAREHOUSE RESERVES...',
  'INITIALIZING MULTI-PROVIDER AI GATEWAY...',
  'ARMING HUMAN-IN-THE-LOOP SAFETY GATES...',
];

export function ResQLoader({
  title = 'ResQNet AI Command',
  subtitle,
  fullScreen = false,
}: {
  title?: string;
  subtitle?: string;
  fullScreen?: boolean;
}) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const ctx = gsap.context(() => {
      // Sonar radar pulse rings
      gsap.fromTo(
        '.resq-radar-ring',
        { scale: 0.45, opacity: 0.75 },
        {
          scale: 1.65,
          opacity: 0,
          duration: 2.1,
          stagger: 0.65,
          repeat: -1,
          ease: 'power2.out',
        }
      );

      // Rotating radar sweep arc
      gsap.to('.resq-radar-sweep', {
        rotation: 360,
        duration: 2.8,
        repeat: -1,
        ease: 'none',
        transformOrigin: '50% 50%',
      });

      // Flowing progress indicator
      gsap.fromTo(
        '.resq-loader-bar',
        { xPercent: -100 },
        { xPercent: 220, duration: 1.5, repeat: -1, ease: 'power2.inOut' }
      );

      // ScrambleText / TextPlugin live operational status cycle
      if (!subtitle) {
        const tl = gsap.timeline({ repeat: -1 });
        TELEMETRY_PHASES.forEach((phrase) => {
          tl.to('.resq-loader-status', {
            duration: 0.9,
            scrambleText: { text: phrase, chars: '0123456789ABCDEF', speed: 0.6 },
          }).to({}, { duration: 0.9 });
        });
      }
    }, rootRef);

    return () => ctx.revert();
  }, [subtitle]);

  return (
    <div
      ref={rootRef}
      className={`flex flex-col items-center justify-center bg-[#F8FAFC] px-6 text-center ${
        fullScreen ? 'min-h-screen w-full' : 'min-h-[360px] w-full rounded-2xl border border-[#E2E8F0] bg-white'
      }`}
    >
      {/* Tactical Radar Beacon */}
      <div className="relative flex h-28 w-28 items-center justify-center">
        <div className="resq-radar-ring absolute inset-0 rounded-full border-2 border-[#2563EB]/45" />
        <div className="resq-radar-ring absolute inset-0 rounded-full border-2 border-[#0D9488]/45" />

        <svg className="resq-radar-sweep absolute inset-0 h-full w-full" viewBox="0 0 100 100">
          <defs>
            <linearGradient id="sweepGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#2563EB" stopOpacity="0" />
              <stop offset="100%" stopColor="#0D9488" stopOpacity="0.65" />
            </linearGradient>
          </defs>
          <circle cx="50" cy="50" r="42" fill="none" stroke="#E2E8F0" strokeWidth="1" />
          <path d="M50 50 L50 8 A42 42 0 0 1 88 34 Z" fill="url(#sweepGrad)" />
        </svg>

        <BrandMark size={48} className="relative z-10 drop-shadow-md" />
      </div>

      {/* Title & Scramble Status */}
      <div className="mt-5 text-sm font-bold tracking-tight text-[#12304A]">{title}</div>
      <div className="resq-loader-status mt-1.5 min-h-[18px] font-mono text-[11px] font-medium tracking-wider text-[#0D9488]">
        {subtitle || TELEMETRY_PHASES[0]}
      </div>

      {/* Smooth Arctic Progress Track */}
      <div className="mt-4 h-1.5 w-56 overflow-hidden rounded-full bg-[#E2E8F0]">
        <div className="resq-loader-bar h-full w-24 rounded-full bg-gradient-to-r from-[#2563EB] to-[#0D9488]" />
      </div>

      <div className="mt-3 font-mono text-[10px] text-[#64748B]">
        SECTOR 17.3850° N · 78.4867° E · ENCRYPTED TELEMETRY
      </div>
    </div>
  );
}
