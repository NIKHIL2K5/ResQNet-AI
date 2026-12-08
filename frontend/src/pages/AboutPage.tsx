import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ScrollToPlugin } from 'gsap/ScrollToPlugin';
import { Flip } from 'gsap/Flip';
import { Draggable } from 'gsap/Draggable';
import { InertiaPlugin } from 'gsap/InertiaPlugin';
import { Observer } from 'gsap/Observer';
import { SplitText } from 'gsap/SplitText';
import { ScrambleTextPlugin } from 'gsap/ScrambleTextPlugin';
import { TextPlugin } from 'gsap/TextPlugin';
import {
  ArrowLeft, ArrowRight, ArrowDown, ArrowUp, ShieldCheck, Cpu, CloudRain, Truck,
  Route, Package, MessageSquare, CheckCircle2, Lock, Database, Cloud, Activity,
  Move, LayoutGrid, Rows3, RotateCcw
} from 'lucide-react';
import { RAGFloatingAssistant } from '../components/rag/RAGFloatingAssistant';
import { BrandMark, BrandName } from '../components/ui/BrandMark';

gsap.registerPlugin(
  ScrollTrigger,
  ScrollToPlugin,
  Flip,
  Draggable,
  InertiaPlugin,
  Observer,
  SplitText,
  ScrambleTextPlugin,
  TextPlugin
);

const PIPELINE_STEPS = [
  {
    step: '01',
    title: 'Real-Time Intake & Weather Sync',
    desc: 'Combines manual emergency reports, Cloudinary field evidence, and live Open-Meteo telemetry while flagging stale or conflicting signals.',
    accent: 'text-[#2563EB] bg-blue-50 border-blue-200',
  },
  {
    step: '02',
    title: 'Deterministic Impact & Demand Math',
    desc: 'Calculates supply needs from verified population counts and configurable per-person rates—never allowing LLMs to invent statistics.',
    accent: 'text-[#0D9488] bg-teal-50 border-teal-200',
  },
  {
    step: '03',
    title: 'Hazard-Filtered Routing & Fleet Check',
    desc: 'Cross-checks OSRM driving routes against flooded, blocked, or restricted road segments and enforces vehicle payload and GPS freshness.',
    accent: 'text-[#2563EB] bg-blue-50 border-blue-200',
  },
  {
    step: '04',
    title: 'Multi-Agent Swarm + LLM Failover',
    desc: '8 typed agents collaborate via a bounded finite-state machine backed by automatic failover across Gemini, Groq, Cloudflare, OpenRouter, and deterministic fallback.',
    accent: 'text-[#0D9488] bg-teal-50 border-teal-200',
  },
  {
    step: '05',
    title: 'Human Approval & Atomic Dispatch',
    desc: 'Coordinators inspect allocations, unmet demand, and excluded roads before Neon PostgreSQL transactions reserve stock and dispatch deliveries.',
    accent: 'text-[#DC2626] bg-red-50 border-red-200',
  },
];

const AGENTS = [
  { id: 'monitoring', group: 'discovery', name: 'Monitoring Agent', role: 'Validates incoming reports & detects stale weather signals', icon: CloudRain },
  { id: 'assessment', group: 'discovery', name: 'Assessment Agent', role: 'Evaluates severity & urgency from supplied population data', icon: Activity },
  { id: 'resource', group: 'discovery', name: 'Resource Agent', role: 'Discovers eligible non-expired stock & supplier backups', icon: Package },
  { id: 'fleet', group: 'discovery', name: 'Fleet Agent', role: 'Inspects vehicle capacity, water-fording & driver status', icon: Truck },
  { id: 'route', group: 'discovery', name: 'Route Agent', role: 'Filters OSRM routes against flooded & blocked roads', icon: Route },
  { id: 'coordination', group: 'decision', name: 'Coordination Agent', role: 'Synthesizes explainable zone-prioritized relief plans', icon: Cpu },
  { id: 'supervisor', group: 'decision', name: 'Supervisor Agent', role: 'Enforces deterministic policy constraints & human gate', icon: ShieldCheck },
  { id: 'communication', group: 'decision', name: 'Communication Agent', role: 'Drafts clear operator briefings & operational alerts', icon: MessageSquare },
];

const PROVIDERS = [
  { rank: '01', name: 'Google Gemini', note: 'Primary multimodal & JSON structured reasoning', tone: 'border-l-[#2563EB]' },
  { rank: '02', name: 'GroqCloud', note: 'Ultra-low-latency Llama inference failover', tone: 'border-l-[#0D9488]' },
  { rank: '03', name: 'Cloudflare Workers AI', note: 'Edge inference redundancy on 429/5xx', tone: 'border-l-[#2563EB]' },
  { rank: '04', name: 'OpenRouter', note: 'Free-tier model routing safety net', tone: 'border-l-[#0D9488]' },
  { rank: '05', name: 'Cerebras (Optional)', note: 'Promotional high-speed inference when configured', tone: 'border-l-slate-400' },
  { rank: 'FB', name: 'Deterministic Fallback Engine', note: '100% operational continuity if all cloud LLMs fail', tone: 'border-l-[#DC2626]' },
];

const DISPATCH_STREAM_LINES = [
  '[01] Open-Meteo Telemetry Synced · Precipitation & Wind Verified',
  '[02] Concurrent Resource + Fleet Discovery Completed in 42ms',
  '[03] Flooded Moosi River Causeway Excluded from OSRM Convoy Path',
  '[04] Supervisor Policy Check Passed · Human Coordinator Approval Ready',
];

const TACTICAL_NODES = [
  { id: 'uppal', title: 'Uppal Zone', meta: 'Priority 0.89 · 850 Pop', badge: 'CRITICAL', color: 'border-l-[#DC2626]' },
  { id: 'lbnagar', title: 'LB Nagar Zone', meta: 'Priority 0.76 · 700 Pop', badge: 'HIGH', color: 'border-l-amber-500' },
  { id: 'musheerabad', title: 'Musheerabad Zone', meta: 'Priority 0.65 · 450 Pop', badge: 'MODERATE', color: 'border-l-[#2563EB]' },
  { id: 'convoy', title: 'TS-09-RESQ-01 (4x4)', meta: '6,000 kg Water-Fording', badge: 'READY', color: 'border-l-[#0D9488]' },
];

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function AboutPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  const flipStateRef = useRef<Flip.FlipState | null>(null);
  const flipGridRef = useRef<HTMLDivElement>(null);

  const [agentFilter, setAgentFilter] = useState<'all' | 'discovery' | 'decision'>('all');
  const [agentLayout, setAgentLayout] = useState<'grid' | 'stack'>('grid');
  const [scrollDirection, setScrollDirection] = useState<'down' | 'up'>('down');
  const [scrollPct, setScrollPct] = useState(0);

  const visibleAgents = AGENTS.filter((a) => agentFilter === 'all' || a.group === agentFilter);

  const triggerFlipChange = (updater: () => void) => {
    if (flipGridRef.current && !prefersReducedMotion()) {
      flipStateRef.current = Flip.getState(flipGridRef.current.querySelectorAll('.flip-agent-card'));
    }
    updater();
  };

  useLayoutEffect(() => {
    if (!flipStateRef.current || prefersReducedMotion()) return;
    Flip.from(flipStateRef.current, {
      duration: 0.52,
      ease: 'power3.out',
      stagger: 0.035,
      scale: true,
      onEnter: (els) => gsap.fromTo(els, { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 0.35 }),
      onLeave: (els) => gsap.to(els, { opacity: 0, scale: 0.9, duration: 0.25 }),
    });
    flipStateRef.current = null;
  }, [agentFilter, agentLayout]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || prefersReducedMotion()) return;

    let splitInstance: SplitText | null = null;

    const ctx = gsap.context(() => {
      // 1. SplitText Hero Headline Choreography
      const headline = el.querySelector('.about-split-headline');
      if (headline) {
        splitInstance = new SplitText(headline, { type: 'words,chars' });
        gsap.fromTo(
          splitInstance.chars,
          { opacity: 0, y: 24, rotateX: -35 },
          {
            opacity: 1,
            y: 0,
            rotateX: 0,
            duration: 0.65,
            stagger: 0.016,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
          }
        );
      }

      gsap.fromTo(
        '.about-hero-el',
        { opacity: 0, y: 20 },
        {
          opacity: 1,
          y: 0,
          duration: 0.65,
          stagger: 0.1,
          delay: 0.15,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        }
      );

      // 2. ScrambleTextPlugin on Hero Telemetry Pill & Section Eyebrows
      gsap.to('.scramble-hero-pill', {
        duration: 1.2,
        scrambleText: {
          text: 'AUTONOMOUS EMERGENCY RESPONSE & LOGISTICS SWARM',
          chars: '01ABCDEF_#',
          speed: 0.55,
        },
      });

      gsap.utils.toArray<HTMLElement>('.scramble-eyebrow').forEach((badge) => {
        const targetText = badge.dataset.text || badge.textContent || '';
        ScrollTrigger.create({
          trigger: badge,
          start: 'top 86%',
          onEnter: () => {
            gsap.to(badge, {
              duration: 0.85,
              scrambleText: { text: targetText, chars: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ', speed: 0.6 },
            });
          },
        });
      });

      // 3. TextPlugin Live Crisis Dispatch Stream Replace Loop
      const streamTl = gsap.timeline({ repeat: -1 });
      DISPATCH_STREAM_LINES.forEach((line) => {
        streamTl
          .to('.dispatch-text-stream', {
            duration: 1.15,
            text: { value: line, delimiter: '' },
            ease: 'none',
          })
          .to({}, { duration: 1.6 });
      });

      // 4. ScrollTrigger Scrubbed Ambient Wave & Vertical SVG Pipeline
      gsap.to('.about-hero-wave', {
        yPercent: 18,
        ease: 'none',
        scrollTrigger: {
          trigger: '.about-hero-section',
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      });

      const line = el.querySelector('.pipeline-progress-line') as SVGPathElement | null;
      if (line && typeof line.getTotalLength === 'function') {
        const len = line.getTotalLength();
        gsap.set(line, { strokeDasharray: len, strokeDashoffset: len });
        gsap.to(line, {
          strokeDashoffset: 0,
          ease: 'none',
          scrollTrigger: {
            trigger: '.pipeline-section',
            start: 'top 70%',
            end: 'bottom 70%',
            scrub: 0.6,
          },
        });
      }

      gsap.utils.toArray<HTMLElement>('.pipeline-step-card').forEach((card, i) => {
        gsap.fromTo(
          card,
          { opacity: 0, x: i % 2 === 0 ? -28 : 28 },
          {
            opacity: 1,
            x: 0,
            duration: 0.6,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: card,
              start: 'top 82%',
              toggleActions: 'play none none reverse',
            },
          }
        );
      });

      // 5. Failover Cascade & Trust Pillars ScrollTrigger
      gsap.fromTo(
        '.failover-tier-card',
        { opacity: 0, x: -24 },
        {
          opacity: 1,
          x: 0,
          duration: 0.5,
          stagger: 0.08,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: '.failover-section',
            start: 'top 78%',
            toggleActions: 'play none none reverse',
          },
        }
      );

      gsap.fromTo(
        '.trust-pillar-card',
        { opacity: 0, y: 24 },
        {
          opacity: 1,
          y: 0,
          duration: 0.55,
          stagger: 0.1,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: '.trust-section',
            start: 'top 80%',
            toggleActions: 'play none none reverse',
          },
        }
      );

      // 6. Draggable + InertiaPlugin Interactive Tactical Priority Sandbox
      Draggable.create('.tactical-drag-node', {
        bounds: '.tactical-sandbox-bounds',
        inertia: true,
        edgeResistance: 0.72,
        dragResistance: 0.05,
        cursor: 'grab',
        activeCursor: 'grabbing',
        onDragStart() {
          gsap.to(this.target, { scale: 1.03, boxShadow: '0 18px 35px rgba(37, 99, 235, 0.18)', duration: 0.2 });
        },
        onDragEnd() {
          gsap.to(this.target, { scale: 1, boxShadow: '0 4px 16px rgba(18, 48, 74, 0.06)', duration: 0.3 });
        },
      });

      // 7. Observer for Real-Time Scroll Direction & Completion HUD
      Observer.create({
        target: window,
        type: 'wheel,touch,scroll',
        onDown: () => setScrollDirection('down'),
        onUp: () => setScrollDirection('up'),
        onChangeY: () => {
          const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
          setScrollPct(Math.min(100, Math.max(0, Math.round((window.scrollY / maxScroll) * 100))));
        },
      });
    }, rootRef);

    return () => {
      splitInstance?.revert();
      ctx.revert();
    };
  }, []);

  const scrollToSection = (id: string) => {
    if (prefersReducedMotion()) {
      document.getElementById(id)?.scrollIntoView();
      return;
    }
    gsap.to(window, {
      duration: 0.85,
      scrollTo: { y: `#${id}`, offsetY: 70 },
      ease: 'power3.inOut',
    });
  };

  const resetTacticalSandbox = () => {
    gsap.to('.tactical-drag-node', {
      x: 0,
      y: 0,
      duration: 0.55,
      stagger: 0.05,
      ease: 'back.out(1.4)',
    });
  };

  return (
    <>
    <div ref={rootRef} className="min-h-screen bg-[#F8FAFC] text-[#12304A]">
      {/* Sticky Minimal Header */}
      <header className="sticky top-0 z-40 border-b border-[#E2E8F0] bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <BrandMark size={32} />
            <BrandName className="text-base font-bold tracking-tight text-[#12304A]" />
          </div>

          <nav className="hidden items-center gap-6 text-xs font-medium text-[#64748B] md:flex">
            <button onClick={() => scrollToSection('pipeline')} className="hover:text-[#2563EB]">
              Architecture
            </button>
            <button onClick={() => scrollToSection('agents')} className="hover:text-[#2563EB]">
              8-Agent Flip
            </button>
            <button onClick={() => scrollToSection('sandbox')} className="hover:text-[#2563EB]">
              Tactical Sandbox
            </button>
            <button onClick={() => scrollToSection('failover')} className="hover:text-[#2563EB]">
              AI Failover
            </button>
            <button onClick={() => scrollToSection('safety')} className="hover:text-[#2563EB]">
              Safety
            </button>
          </nav>

          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#1D4ED8]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Sign In
          </Link>
        </div>
      </header>

      {/* Hero Section with SplitText + ScrambleText + TextPlugin Stream */}
      <section id="top" className="about-hero-section relative overflow-hidden border-b border-[#E2E8F0] bg-white py-16 sm:py-24">
        <div className="about-hero-wave pointer-events-none absolute -right-24 -top-24 h-[460px] w-[460px] rounded-full bg-gradient-to-br from-[#2563EB]/12 via-[#0D9488]/10 to-transparent blur-3xl" />
        <div className="about-hero-wave pointer-events-none absolute -bottom-24 -left-24 h-[380px] w-[380px] rounded-full bg-gradient-to-tr from-[#0D9488]/12 via-[#2563EB]/10 to-transparent blur-3xl" />

        <div className="relative mx-auto max-w-5xl px-4 text-center sm:px-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-1.5 font-mono text-[11px] font-semibold text-[#0D9488]">
            <span className="h-2 w-2 rounded-full bg-[#0D9488] animate-pulse" />
            <span className="scramble-hero-pill">AUTONOMOUS EMERGENCY RESPONSE & LOGISTICS SWARM</span>
          </div>

          <h1 className="about-split-headline mt-6 text-4xl font-bold tracking-tight text-[#12304A] sm:text-6xl">
            Coordinated Relief,{' '}
            <span className="font-serif text-5xl font-normal italic text-[#2563EB] sm:text-7xl">
              Engineered
            </span>{' '}
            for Crisis Speed
          </h1>

          <p className="about-hero-el mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-[#64748B] sm:text-base">
            ResQNet AI unifies live Open-Meteo weather telemetry, hazard-filtered OSRM routing,
            an 8-agent AI swarm with 5-provider LLM failover, deterministic resource optimization,
            and mandatory human approval before dispatch.
          </p>

          {/* TextPlugin Live Dispatch Stream Bar */}
          <div className="about-hero-el mx-auto mt-7 max-w-xl rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-left shadow-sm">
            <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2563EB]" />
              Live Dispatch Sequence
            </div>
            <div className="dispatch-text-stream mt-1 min-h-[20px] font-mono text-xs font-medium text-[#12304A]">
              {DISPATCH_STREAM_LINES[0]}
            </div>
          </div>

          <div className="about-hero-el mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={() => scrollToSection('pipeline')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#1D4ED8]"
            >
              Explore Platform Architecture
              <ArrowDown className="h-4 w-4" />
            </button>
            <Link
              to="/login"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-5 py-2.5 text-sm font-semibold text-[#12304A] transition-colors hover:bg-[#F8FAFC]"
            >
              Open Command Center
              <ArrowRight className="h-4 w-4 text-[#0D9488]" />
            </Link>
          </div>
        </div>
      </section>

      {/* Scroll-Scrubbed Pipeline Section */}
      <section id="pipeline" className="pipeline-section relative mx-auto max-w-5xl px-4 py-20 sm:px-6">
        <div className="text-center">
          <span
            data-text="END-TO-END WORKFLOW"
            className="scramble-eyebrow font-mono text-xs font-semibold uppercase tracking-widest text-[#0D9488]"
          >
            END-TO-END WORKFLOW
          </span>
          <h2 className="mt-2 text-3xl font-bold text-[#12304A] sm:text-4xl">
            From Emergency Signal to Verified Delivery
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-xs text-[#64748B] sm:text-sm">
            Every workflow transition is persisted in Neon Cloud PostgreSQL before real-time Socket.IO broadcast.
          </p>
        </div>

        <div className="relative mt-14">
          <svg
            className="pointer-events-none absolute left-6 top-0 hidden h-full w-4 md:left-1/2 md:block md:-translate-x-1/2"
            viewBox="0 0 16 600"
            preserveAspectRatio="none"
          >
            <path d="M 8 0 L 8 600" stroke="#E2E8F0" strokeWidth="3" />
            <path
              d="M 8 0 L 8 600"
              stroke="#2563EB"
              strokeWidth="3"
              className="pipeline-progress-line"
            />
          </svg>

          <div className="space-y-8">
            {PIPELINE_STEPS.map((item, idx) => (
              <div
                key={item.step}
                className={`pipeline-step-card relative flex flex-col md:flex-row ${
                  idx % 2 === 0 ? 'md:justify-start' : 'md:justify-end'
                }`}
              >
                <div className="resq-surface w-full rounded-2xl p-6 md:w-[46%]">
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex items-center rounded-lg border px-2.5 py-1 font-mono text-xs font-bold ${item.accent}`}
                    >
                      STEP {item.step}
                    </span>
                    <CheckCircle2 className="h-4 w-4 text-[#0D9488]" />
                  </div>
                  <h3 className="mt-3 text-base font-bold text-[#12304A]">{item.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Flip-Animated 8-Agent Swarm Explorer */}
      <section id="agents" className="agents-grid-section border-y border-[#E2E8F0] bg-white py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col items-center justify-between gap-4 text-center md:flex-row md:text-left">
            <div>
              <span
                data-text="INTERACTIVE 8-AGENT SWARM"
                className="scramble-eyebrow font-mono text-xs font-semibold uppercase tracking-widest text-[#2563EB]"
              >
                INTERACTIVE 8-AGENT SWARM
              </span>
              <h2 className="mt-1.5 text-3xl font-bold text-[#12304A]">
                Eight Specialized Agents. Zero Unchecked Autonomy.
              </h2>
            </div>

            {/* Flip Controls */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {(['all', 'discovery', 'decision'] as const).map((filterKey) => (
                <button
                  key={filterKey}
                  onClick={() => triggerFlipChange(() => setAgentFilter(filterKey))}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                    agentFilter === filterKey
                      ? 'border-[#2563EB] bg-[#2563EB] text-white'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:text-[#12304A]'
                  }`}
                >
                  {filterKey === 'all' ? 'All 8 Agents' : `${filterKey} Layer`}
                </button>
              ))}

              <button
                onClick={() =>
                  triggerFlipChange(() => setAgentLayout((l) => (l === 'grid' ? 'stack' : 'grid')))
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#12304A] hover:bg-[#F8FAFC]"
              >
                {agentLayout === 'grid' ? (
                  <>
                    <Rows3 className="h-3.5 w-3.5 text-[#0D9488]" /> Stack View
                  </>
                ) : (
                  <>
                    <LayoutGrid className="h-3.5 w-3.5 text-[#2563EB]" /> Grid View
                  </>
                )}
              </button>
            </div>
          </div>

          <div
            ref={flipGridRef}
            className={`mt-10 grid gap-4 ${
              agentLayout === 'grid'
                ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
                : 'mx-auto max-w-3xl grid-cols-1'
            }`}
          >
            {visibleAgents.map((ag) => {
              const Icon = ag.icon;
              return (
                <div
                  key={ag.id}
                  data-flip-id={ag.id}
                  className={`flip-agent-card resq-surface rounded-2xl p-5 ${
                    agentLayout === 'stack' ? 'flex items-center gap-4' : ''
                  }`}
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className={`text-sm font-bold text-[#12304A] ${agentLayout === 'grid' ? 'mt-3' : ''}`}>
                      {ag.name}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#64748B]">{ag.role}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Interactive Draggable + InertiaPlugin Tactical Priority Sandbox */}
      <section id="sandbox" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span
              data-text="TACTICAL DRAG & INERTIA SANDBOX"
              className="scramble-eyebrow font-mono text-xs font-semibold uppercase tracking-widest text-[#0D9488]"
            >
              TACTICAL DRAG & INERTIA SANDBOX
            </span>
            <h2 className="mt-1.5 text-3xl font-bold text-[#12304A]">
              Interactive Zone & Convoy Board
            </h2>
            <p className="mt-1 text-xs text-[#64748B]">
              Grab and throw any tactical priority node below with GSAP Draggable + Inertia physics.
            </p>
          </div>
          <button
            onClick={resetTacticalSandbox}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#12304A] shadow-sm hover:bg-[#F8FAFC]"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#2563EB]" />
            Reset Positions
          </button>
        </div>

        <div className="tactical-sandbox-bounds relative mt-6 min-h-[280px] overflow-hidden rounded-3xl border border-dashed border-[#CBD5E1] bg-white p-6 shadow-inner">
          <div className="pointer-events-none absolute right-4 top-3 flex items-center gap-1.5 font-mono text-[10px] text-[#64748B]">
            <Move className="h-3 w-3 text-[#2563EB]" /> DRAG WITH INERTIA
          </div>
          <div className="grid grid-cols-1 gap-4 pt-4 sm:grid-cols-2 lg:grid-cols-4">
            {TACTICAL_NODES.map((node) => (
              <div
                key={node.id}
                className={`tactical-drag-node resq-surface select-none rounded-2xl border-l-4 p-4 ${node.color}`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold text-[#64748B]">{node.badge}</span>
                  <Move className="h-3.5 w-3.5 text-[#94A3B8]" />
                </div>
                <div className="mt-2 text-sm font-bold text-[#12304A]">{node.title}</div>
                <div className="mt-1 font-mono text-xs text-[#64748B]">{node.meta}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Multi-Provider Failover Cascade */}
      <section id="failover" className="failover-section mx-auto max-w-5xl px-4 pb-20 sm:px-6">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <span
              data-text="5-PROVIDER FAILOVER CASCADE"
              className="scramble-eyebrow font-mono text-xs font-semibold uppercase tracking-widest text-[#0D9488]"
            >
              5-PROVIDER FAILOVER CASCADE
            </span>
            <h2 className="mt-2 text-3xl font-bold text-[#12304A]">
              Automatic 5-Provider LLM Failover
            </h2>
            <p className="mt-3 text-xs leading-relaxed text-[#64748B] sm:text-sm">
              HTTP 401 credential errors trip circuit breakers immediately without wasted retries.
              HTTP 429 rate limits and 5xx outages automatically fail over across providers—and if every
              cloud model is unreachable, ResQNet AI switches seamlessly to deterministic optimization.
            </p>
          </div>

          <div className="space-y-2.5 lg:col-span-7">
            {PROVIDERS.map((p) => (
              <div
                key={p.rank}
                className={`failover-tier-card resq-surface flex items-center justify-between rounded-xl border-l-4 px-4 py-3 ${p.tone}`}
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs font-bold text-[#64748B]">{p.rank}</span>
                  <div>
                    <div className="text-sm font-bold text-[#12304A]">{p.name}</div>
                    <div className="text-xs text-[#64748B]">{p.note}</div>
                  </div>
                </div>
                <span className="rounded-md bg-[#F8FAFC] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#0D9488]">
                  {p.rank === 'FB' ? 'GUARANTEED' : 'AUTO-FAILOVER'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Security, Cloud & Human-in-the-Loop Pillars */}
      <section id="safety" className="trust-section border-t border-[#E2E8F0] bg-white py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="text-center">
            <span
              data-text="SAFETY & CLOUD INFRASTRUCTURE"
              className="scramble-eyebrow font-mono text-xs font-semibold uppercase tracking-widest text-[#DC2626]"
            >
              SAFETY & CLOUD INFRASTRUCTURE
            </span>
            <h2 className="mt-2 text-3xl font-bold text-[#12304A]">
              Built for Accountability & Zero Overselling
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-3">
            <div className="trust-pillar-card resq-surface rounded-2xl p-6">
              <Lock className="h-6 w-6 text-[#2563EB]" />
              <h3 className="mt-3 text-base font-bold text-[#12304A]">Argon2id + 6-Role RBAC</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
                HttpOnly JWT cookies, CSRF double-submit protection, brute-force account lockouts, and strict page/API role separation.
              </p>
            </div>
            <div className="trust-pillar-card resq-surface rounded-2xl p-6">
              <Database className="h-6 w-6 text-[#0D9488]" />
              <h3 className="mt-3 text-base font-bold text-[#12304A]">Neon PostgreSQL ACID Locks</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
                Optimistic version checks and idempotency keys inside Prisma transactions prevent concurrent stock overselling and duplicate orders.
              </p>
            </div>
            <div className="trust-pillar-card resq-surface rounded-2xl p-6">
              <Cloud className="h-6 w-6 text-[#2563EB]" />
              <h3 className="mt-3 text-base font-bold text-[#12304A]">Cloudinary Cloud Evidence</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
                Incident photos and proof-of-delivery captures upload directly to Cloudinary with zero local disk persistence.
              </p>
            </div>
          </div>

          <div className="mt-14 rounded-3xl bg-[#12304A] p-8 text-center text-white sm:p-12">
            <h2 className="text-2xl font-bold sm:text-3xl">Ready to Command the Operations Center?</h2>
            <p className="mx-auto mt-2 max-w-lg text-xs text-blue-100/85 sm:text-sm">
              Sign in with any of the six operational roles to explore live incident assessments, multi-agent plans, and human-approved dispatch.
            </p>
            <Link
              to="/login"
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-6 py-3 text-sm font-semibold text-white shadow-lg transition-colors hover:bg-[#1D4ED8]"
            >
              Sign In to ResQNet AI
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Observer-Powered Floating Scroll Telemetry HUD */}
      <div className="fixed bottom-4 right-4 z-40 flex items-center gap-2.5 rounded-full border border-[#E2E8F0] bg-white/95 px-3.5 py-2 text-[11px] font-medium text-[#12304A] shadow-lg backdrop-blur-md">
        {scrollDirection === 'down' ? (
          <ArrowDown className="h-3.5 w-3.5 text-[#2563EB]" />
        ) : (
          <ArrowUp className="h-3.5 w-3.5 text-[#0D9488]" />
        )}
        <span className="font-mono font-semibold tabular-nums">{scrollPct}%</span>
        <button
          onClick={() => scrollToSection('top')}
          className="rounded-full bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-semibold text-[#2563EB] hover:bg-blue-50"
        >
          Top
        </button>
      </div>
    </div>
    <RAGFloatingAssistant className="bottom-20 sm:bottom-20" />
    </>
  );
}
