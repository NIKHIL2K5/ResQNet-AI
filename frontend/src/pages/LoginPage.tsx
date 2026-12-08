import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import gsap from 'gsap';
import { ShieldCheck, Users, Truck, Warehouse, Navigation, Eye, Loader2, ArrowRight, Sparkles } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { AuthUser, useAuthStore } from '../store/authStore';
import { BrandMark, BrandName } from '../components/ui/BrandMark';

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid operator email'),
  password: z.string().min(1, 'Password is required').max(128, 'Password too long'),
});

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  email: z.string().trim().toLowerCase().email('Enter a valid operator email'),
  password: z
    .string()
    .min(10, 'Password must be at least 10 characters')
    .max(128)
    .regex(/[A-Z]/, 'Must include an uppercase letter')
    .regex(/[a-z]/, 'Must include a lowercase letter')
    .regex(/[0-9]/, 'Must include a digit'),
});

type LoginForm = z.infer<typeof loginSchema>;
type RegisterForm = z.infer<typeof registerSchema>;

const DEMO_ACCOUNTS = [
  { label: 'Coordinator', email: 'coordinator@resqnet.demo', icon: ShieldCheck, iconColor: 'text-[#2563EB]' },
  { label: 'Super Admin', email: 'admin@resqnet.demo', icon: Users, iconColor: 'text-[#0D9488]' },
  { label: 'Logistics', email: 'logistics@resqnet.demo', icon: Truck, iconColor: 'text-[#2563EB]' },
  { label: 'Warehouse', email: 'warehouse@resqnet.demo', icon: Warehouse, iconColor: 'text-[#0D9488]' },
  { label: 'Field Ops', email: 'field@resqnet.demo', icon: Navigation, iconColor: 'text-[#2563EB]' },
  { label: 'Viewer', email: 'viewer@resqnet.demo', icon: Eye, iconColor: 'text-[#64748B]' },
];

function formatApiError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.details && typeof err.details === 'object') {
      const firstFieldErr = Object.values(err.details as Record<string, string[]>).flat()[0];
      if (firstFieldErr) return `${err.message}: ${firstFieldErr}`;
    }
    return err.message;
  }
  return err instanceof Error ? err.message : 'Authentication failed';
}

export function LoginPage() {
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [quickSigningEmail, setQuickSigningEmail] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.auth-panel',
        { opacity: 0, y: 16, scale: 0.99 },
        { opacity: 1, y: 0, scale: 1, duration: 0.5, ease: 'power3.out', clearProps: 'transform,opacity' }
      );
      gsap.to('.arctic-wave-blob', {
        y: -14,
        scale: 1.04,
        duration: 4.5,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
    }, containerRef);
    return () => ctx.revert();
  }, []);

  const loginForm = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const registerForm = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', password: '' },
  });

  const onLogin = async (values: LoginForm) => {
    setServerError(null);
    try {
      const res = await apiFetch<{ user: AuthUser }>(
        '/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({
            email: values.email.trim().toLowerCase(),
            password: values.password,
          }),
        }
      );
      setSession(res.user);
      navigate('/');
    } catch (err) {
      setServerError(formatApiError(err));
    }
  };

  const onRegister = async (values: RegisterForm) => {
    setServerError(null);
    try {
      const res = await apiFetch<{ user: AuthUser }>(
        '/auth/register',
        {
          method: 'POST',
          body: JSON.stringify({
            fullName: values.fullName.trim(),
            email: values.email.trim().toLowerCase(),
            password: values.password,
          }),
        }
      );
      setSession(res.user);
      navigate('/');
    } catch (err) {
      setServerError(formatApiError(err));
    }
  };

  const directRoleLogin = async (email: string) => {
    const demoPassword = 'ResQNet@Demo2026!';
    setMode('login');
    setServerError(null);
    loginForm.setValue('email', email, { shouldValidate: true });
    loginForm.setValue('password', demoPassword, { shouldValidate: true });
    setQuickSigningEmail(email);
    try {
      await onLogin({ email, password: demoPassword });
    } finally {
      setQuickSigningEmail(null);
    }
  };

  return (
    <div
      ref={containerRef}
      className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4 sm:p-6"
    >
      <div className="auth-panel grid w-full max-w-5xl grid-cols-1 overflow-hidden rounded-3xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-xl lg:min-h-[640px] lg:grid-cols-2">
        {/* Left Column — Clean Auth Form */}
        <div className="flex flex-col justify-center px-6 py-8 sm:px-12 lg:px-14">
          <div className="mx-auto w-full max-w-sm">
            {/* Compact Mobile Brand Header */}
            <div className="mb-6 flex items-center gap-2 lg:hidden">
              <BrandMark size={32} />
              <BrandName className="text-base font-bold text-[#12304A]" />
            </div>

            <div className="text-center lg:text-left">
              <h1 className="text-2xl font-bold tracking-tight text-[#12304A]">
                {mode === 'login' ? 'Log in to your account' : 'Create your account'}
              </h1>
              <p className="mt-1.5 text-xs text-[#64748B]">
                {mode === 'login'
                  ? 'Welcome back! Please enter your details.'
                  : 'Register a Viewer account for ResQNet AI.'}
              </p>
            </div>

            {mode === 'login' ? (
              <form onSubmit={loginForm.handleSubmit(onLogin)} className="mt-6 space-y-4">
                <div>
                  <label htmlFor="login-email" className="block text-xs font-medium text-[#12304A]">Email</label>
                  <input
                    id="login-email"
                    type="email"
                    aria-invalid={Boolean(loginForm.formState.errors.email)}
                    aria-describedby={loginForm.formState.errors.email ? 'login-email-error' : undefined}
                    autoComplete="email"
                    {...loginForm.register('email')}
                    placeholder="coordinator@resqnet.demo"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3.5 text-sm text-[#12304A] placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                  {loginForm.formState.errors.email && (
                    <p id="login-email-error" role="alert" className="mt-1 text-xs text-[#DC2626]">{loginForm.formState.errors.email.message}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="login-password" className="block text-xs font-medium text-[#12304A]">Password</label>
                  <input
                    id="login-password"
                    type="password"
                    aria-invalid={Boolean(loginForm.formState.errors.password)}
                    aria-describedby={loginForm.formState.errors.password ? 'login-password-error' : undefined}
                    autoComplete="current-password"
                    {...loginForm.register('password')}
                    placeholder="••••••••••"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3.5 text-sm text-[#12304A] placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                  {loginForm.formState.errors.password && (
                    <p id="login-password-error" role="alert" className="mt-1 text-xs text-[#DC2626]">{loginForm.formState.errors.password.message}</p>
                  )}
                </div>

                <p className="text-[11px] font-medium text-[#0D9488]">One-click roles &amp; demo credentials below</p>

                {serverError && (
                    <div role="alert" aria-live="assertive" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626]">
                    {serverError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loginForm.formState.isSubmitting || Boolean(quickSigningEmail)}
                  className="h-10 w-full rounded-lg bg-[#2563EB] text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#1D4ED8] disabled:opacity-50"
                >
                  {loginForm.formState.isSubmitting ? 'Signing in...' : 'Sign in'}
                </button>
              </form>
            ) : (
              <form onSubmit={registerForm.handleSubmit(onRegister)} className="mt-6 space-y-4">
                <div>
                  <label htmlFor="register-name" className="block text-xs font-medium text-[#12304A]">Full Name</label>
                  <input
                    id="register-name"
                    type="text"
                    aria-invalid={Boolean(registerForm.formState.errors.fullName)}
                    aria-describedby={registerForm.formState.errors.fullName ? 'register-name-error' : undefined}
                    {...registerForm.register('fullName')}
                    placeholder="Operator Name"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3.5 text-sm text-[#12304A] placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                  {registerForm.formState.errors.fullName && (
                    <p id="register-name-error" role="alert" className="mt-1 text-xs text-[#DC2626]">{registerForm.formState.errors.fullName.message}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="register-email" className="block text-xs font-medium text-[#12304A]">Email</label>
                  <input
                    id="register-email"
                    type="email"
                    aria-invalid={Boolean(registerForm.formState.errors.email)}
                    aria-describedby={registerForm.formState.errors.email ? 'register-email-error' : undefined}
                    {...registerForm.register('email')}
                    placeholder="operator@organization.org"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3.5 text-sm text-[#12304A] placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                  {registerForm.formState.errors.email && (
                    <p id="register-email-error" role="alert" className="mt-1 text-xs text-[#DC2626]">{registerForm.formState.errors.email.message}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="register-password" className="block text-xs font-medium text-[#12304A]">Password</label>
                  <input
                    id="register-password"
                    type="password"
                    aria-invalid={Boolean(registerForm.formState.errors.password)}
                    aria-describedby={registerForm.formState.errors.password ? 'register-password-error' : undefined}
                    {...registerForm.register('password')}
                    placeholder="Min 10 chars, upper, lower, digit"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3.5 text-sm text-[#12304A] placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                  {registerForm.formState.errors.password && (
                    <p id="register-password-error" role="alert" className="mt-1 text-xs text-[#DC2626]">{registerForm.formState.errors.password.message}</p>
                  )}
                </div>

                {serverError && (
                    <div role="alert" aria-live="assertive" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626]">
                    {serverError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={registerForm.formState.isSubmitting}
                  className="h-10 w-full rounded-lg bg-[#2563EB] text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#1D4ED8] disabled:opacity-50"
                >
                  {registerForm.formState.isSubmitting ? 'Creating account...' : 'Create account'}
                </button>
              </form>
            )}

              <>
                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-[#E2E8F0]" />
                  <span className="text-[11px] font-medium text-[#64748B]">OR DIRECT DEMO LOGIN</span>
                  <div className="h-px flex-1 bg-[#E2E8F0]" />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {DEMO_ACCOUNTS.map((acc) => {
                    const Icon = acc.icon;
                    const isBusy = quickSigningEmail === acc.email;
                    return (
                      <button
                        key={acc.email}
                        type="button"
                        disabled={Boolean(quickSigningEmail) || loginForm.formState.isSubmitting}
                        onClick={() => directRoleLogin(acc.email)}
                        className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-left transition-colors hover:border-[#2563EB]/50 hover:bg-[#F8FAFC] disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#2563EB]" />
                        ) : (
                          <Icon className={`h-4 w-4 shrink-0 ${acc.iconColor}`} />
                        )}
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-[#12304A]">
                            {isBusy ? 'Signing in...' : acc.label}
                          </div>
                          <div className="truncate text-[10px] text-[#64748B]">{acc.email}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-center text-[11px] text-[#64748B]">
                  Demo password: <code className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[#12304A]">ResQNet@Demo2026!</code>
                </p>
              </>

            {import.meta.env.DEV && (
              <p className="mt-5 text-center text-xs text-[#64748B]">
                {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
                <button
                  type="button"
                  onClick={() => {
                    setMode(mode === 'login' ? 'register' : 'login');
                    setServerError(null);
                  }}
                  className="font-semibold text-[#2563EB] hover:underline"
                >
                  {mode === 'login' ? 'Sign up' : 'Log in'}
                </button>
              </p>
            )}

            <div className="mt-4 flex justify-center">
              <Link
                to="/about"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-1.5 text-xs font-semibold text-[#12304A] transition-colors hover:border-[#2563EB]/50 hover:text-[#2563EB]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#0D9488]" />
                Know about ResQNet AI
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Right Column — Flowing Arctic Blue + Teal Organic Wave Panel */}
        <div className="relative hidden overflow-hidden bg-[#12304A] lg:flex lg:items-center lg:justify-center">
          <svg
            viewBox="0 0 600 700"
            className="arctic-wave-blob absolute inset-0 h-full w-full scale-110"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="arcticWaveGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#2563EB" />
                <stop offset="55%" stopColor="#3B82F6" />
                <stop offset="100%" stopColor="#0D9488" />
              </linearGradient>
              <filter id="waveBlur" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="24" />
              </filter>
            </defs>
            <path
              d="M -40 160 C 90 10, 170 290, 295 230 C 420 170, 470 -20, 640 110 L 640 620 C 490 480, 410 380, 300 450 C 190 520, 110 660, -40 530 Z"
              fill="url(#arcticWaveGrad)"
              filter="url(#waveBlur)"
              opacity="0.95"
            />
          </svg>

          <div className="relative z-10 flex flex-col items-center text-center">
            <div className="flex items-center gap-3">
              <BrandMark size={48} className="rounded-2xl ring-1 ring-white/30 drop-shadow-lg" />
              <BrandName onDark className="text-3xl font-bold tracking-tight text-white" />
            </div>
            <p className="mt-3 max-w-xs text-xs font-medium text-blue-100/85">
              Intelligent Disaster Response · Coordinated Relief · Human-Controlled Execution
            </p>
            <Link
              to="/about"
              className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-2 text-xs font-semibold text-white backdrop-blur-md ring-1 ring-white/30 transition-colors hover:bg-white/25"
            >
              Know about ResQNet AI
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
