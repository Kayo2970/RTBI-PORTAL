'use client';

import CodeSlots from '@/components/code-slots';
import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldAlert, LogIn, Mail, Lock, Eye, EyeOff, KeyRound, CheckCircle2, Clock, ArrowLeft, Send } from 'lucide-react';
import { logAuditEvent, requestPasswordReset, submitPasswordReset, submitAdminOverridePasswordReset, setSessionToken, getSessionToken } from '@/lib/local-data';
import { TermsModal } from '@/components/terms-modal';
import { PrivacyPolicyModal } from '@/components/privacy-policy-modal';
import { IosInstallPrompt } from '@/components/ios-install-prompt';
import { LoadingScreen } from '@/components/loading-screen';
import { SetupWizard } from '@/components/setup-wizard';

interface QuoteItem {
  quote: string;
  author: string;
  title: string;
}

const INSPIRATIONAL_QUOTES: QuoteItem[] = [
  {
    quote: "Be the change that you wish to see in the world.",
    author: "Mahatma Gandhi",
    title: "Leader of Indian Independence Movement",
  },
  {
    quote: "It always seems impossible until it's done.",
    author: "Nelson Mandela",
    title: "Former President of South Africa & Nobel Laureate",
  },
  {
    quote: "Dream is not that which you see while sleeping, it is something that does not let you sleep.",
    author: "Dr. A.P.J. Abdul Kalam",
    title: "Former President of India & Aerospace Scientist",
  },
  {
    quote: "The time is always right to do what is right.",
    author: "Martin Luther King Jr.",
    title: "Civil Rights Movement Leader",
  },
  {
    quote: "Arise, awake, and stop not till the goal is reached.",
    author: "Swami Vivekananda",
    title: "Philosopher & Spiritual Visionary",
  },
  {
    quote: "Spread love everywhere you go. Let no one ever come to you without leaving happier.",
    author: "Mother Teresa",
    title: "Nobel Peace Prize Laureate & Humanitarian",
  },
  {
    quote: "The best way to predict the future is to create it.",
    author: "Peter Drucker",
    title: "Management Visionary & Author",
  },
  {
    quote: "Innovation distinguishes between a leader and a follower.",
    author: "Steve Jobs",
    title: "Co-founder of Apple Inc.",
  },
  {
    quote: "If your actions inspire others to dream more, learn more, do more and become more, you are a leader.",
    author: "John Quincy Adams",
    title: "6th President of the United States",
  },
  {
    quote: "Let us remember: one book, one pen, one child, and one teacher can change the world.",
    author: "Malala Yousafzai",
    title: "Nobel Peace Prize Laureate & Education Activist",
  },
  {
    quote: "Education is the most powerful weapon which you can use to change the world.",
    author: "Nelson Mandela",
    title: "Former President of South Africa & Nobel Laureate",
  },
  {
    quote: "You have to dream before your dreams can come true.",
    author: "Dr. A.P.J. Abdul Kalam",
    title: "Former President of India & The People's President",
  },
  {
    quote: "Excellence is to do a common thing in an uncommon way.",
    author: "Booker T. Washington",
    title: "Educator & Founder of Tuskegee Institute",
  },
  {
    quote: "Leadership is hard to define and good leadership even harder. But if you can get people to follow you to the ends of the earth, you are a great leader.",
    author: "Indra Nooyi",
    title: "Former Chairman & CEO of PepsiCo",
  },
  {
    quote: "None can destroy iron, but its own rust can. Likewise, no one can destroy a person, but their own mindset can.",
    author: "Ratan Tata",
    title: "Former Chairman, Tata Sons",
  },
  {
    quote: "Change will not come if we wait for some other person or some other time. We are the ones we've been waiting for.",
    author: "Barack Obama",
    title: "44th President of the United States",
  },
  {
    quote: "The most difficult thing is the decision to act, the rest is merely tenacity.",
    author: "Amelia Earhart",
    title: "Aviation Pioneer",
  },
  {
    quote: "The future belongs to those who believe in the beauty of their dreams.",
    author: "Eleanor Roosevelt",
    title: "Former First Lady of the United States & Human Rights Advocate",
  },
  {
    quote: "The end-product of education should be a free creative man, who can battle against historical circumstances and adversities of nature.",
    author: "Dr. Sarvepalli Radhakrishnan",
    title: "Former President of India & Philosopher-Teacher",
  },
  {
    quote: "Leaders don't create followers, they create more leaders.",
    author: "Kiran Bedi",
    title: "India's First Woman IPS Officer",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showLoginSplash, setShowLoginSplash] = useState(false);
  const [themeLoaded, setThemeLoaded] = useState(false);
  const [isTermsOpen, setIsTermsOpen] = useState(false);
  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);

  // Dynamic Quotes state
  const [quoteIndex, setQuoteIndex] = useState(0);
  const [isQuoteFading, setIsQuoteFading] = useState(false);

  // Forgot Password Modal state
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotStep, setForgotStep] = useState<'REQUEST' | 'VERIFY'>('REQUEST');
  const [forgotEmail, setForgotEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpStatus, setOtpStatus] = useState<'idle' | 'error' | 'success'>('idle');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [forgotError, setForgotError] = useState('');
  const [forgotSuccess, setForgotSuccess] = useState('');
  const [isForgotLoading, setIsForgotLoading] = useState(false);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [timeLeftStr, setTimeLeftStr] = useState('05:00');

  // Super User Admin Override Modal state
  const [showAdminOverrideModal, setShowAdminOverrideModal] = useState(false);
  const [overrideEmail, setOverrideEmail] = useState('');
  const [overrideName, setOverrideName] = useState('');
  const [overrideNewPassword, setOverrideNewPassword] = useState('');
  const [overrideConfirmPassword, setOverrideConfirmPassword] = useState('');
  const [overrideError, setOverrideError] = useState('');
  const [overrideSuccess, setOverrideSuccess] = useState('');
  const [isOverrideLoading, setIsOverrideLoading] = useState(false);

  // Initial Setup Wizard detection state
  const [needsSetup, setNeedsSetup] = useState(false);
  const [isCheckingSetup, setIsCheckingSetup] = useState(true);
  const [isKeyConfigured, setIsKeyConfigured] = useState(false);
  const [suggestedKey, setSuggestedKey] = useState('');

  const forgotDialogRef = useRef<HTMLDialogElement>(null);
  const overrideDialogRef = useRef<HTMLDialogElement>(null);

  // Check if user is navigating with a pass serial parameter (e.g. from an invite link)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const searchParams = new URLSearchParams(window.location.search);
      const passSerial = searchParams.get('pass') || searchParams.get('passId') || searchParams.get('serial');
      if (passSerial) {
        router.replace(`/pass/${encodeURIComponent(passSerial)}`);
      }
    }
  }, [router]);

  // Check if system requires initial setup
  useEffect(() => {
    fetch('/api/setup')
      .then(res => res.json())
      .then(data => {
        if (data && data.needsSetup) {
          setNeedsSetup(true);
          setIsKeyConfigured(Boolean(data.isKeyConfigured));
          setSuggestedKey(data.suggestedKey || '');
        } else {
          setNeedsSetup(false);
        }
      })
      .catch(err => {
        console.error('Setup check failed:', err);
      })
      .finally(() => {
        setIsCheckingSetup(false);
      });
  }, []);

  // Auto-rotate quotes calmly every 8 seconds, respecting reduced motion
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let fadeTimeout: ReturnType<typeof setTimeout>;
    const timer = setInterval(() => {
      setIsQuoteFading(true);
      fadeTimeout = setTimeout(() => {
        setQuoteIndex(prev => (prev + 1) % INSPIRATIONAL_QUOTES.length);
        setIsQuoteFading(false);
      }, 200);
    }, 8000);

    return () => {
      clearInterval(timer);
      clearTimeout(fadeTimeout);
    };
  }, []);

  // Sync native <dialog> top-layer modal state
  useEffect(() => {
    const dialog = forgotDialogRef.current;
    if (showForgotModal && dialog && !dialog.open) {
      dialog.showModal();
    }
  }, [showForgotModal]);

  useEffect(() => {
    const dialog = overrideDialogRef.current;
    if (showAdminOverrideModal && dialog && !dialog.open) {
      dialog.showModal();
    }
  }, [showAdminOverrideModal]);

  useEffect(() => {
    const savedTheme = localStorage.getItem('theme');
    const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (savedTheme === 'dark' || (!savedTheme && systemDark)) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    setThemeLoaded(true);

    // Surface why the session ended, if the dashboard shell's inactivity
    // timer is what sent the user here (see dashboard-shell.tsx).
    if (localStorage.getItem('logoutReason') === 'inactivity') {
      setError('You were automatically logged out after 30 minutes of inactivity. Please sign in again.');
      localStorage.removeItem('logoutReason');
    } else if (localStorage.getItem('logoutReason') === 'terminated') {
      setError('Your account has been terminated and you have lost access to the portal. Contact your Centre Head if you believe this is a mistake.');
      localStorage.removeItem('logoutReason');
    } else if (localStorage.getItem('logoutReason') === 'session_expired') {
      setError('Your session has ended (for example after a password reset request). Please sign in again.');
      localStorage.removeItem('logoutReason');
    }

    // If already logged in with an active session token, route to home or target URL
    const currentUser = localStorage.getItem('user');
    const token = getSessionToken();
    if (currentUser && token) {
      const redirectTarget = sessionStorage.getItem('redirect_after_login') || '/dashboard/home';
      sessionStorage.removeItem('redirect_after_login');
      router.push(redirectTarget);
    } else if (currentUser && !token) {
      localStorage.removeItem('user');
    }
  }, [router]);

  // 5-minute countdown timer effect for OTP
  useEffect(() => {
    if (!expiresAt || forgotStep !== 'VERIFY') return;

    const interval = setInterval(() => {
      const remainingMs = expiresAt - Date.now();
      if (remainingMs <= 0) {
        setTimeLeftStr('00:00');
        setForgotError('The 5-minute verification code has expired. Please request a new code.');
        clearInterval(interval);
      } else {
        const totalSec = Math.floor(remainingMs / 1000);
        const mins = Math.floor(totalSec / 60);
        const secs = totalSec % 60;
        setTimeLeftStr(`${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [expiresAt, forgotStep]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    if (!password || password.length < 4) {
      setError('Please enter a valid password (minimum 4 characters).');
      setIsLoading(false);
      return;
    }

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();

      if (data.requiresPasswordReset) {
        setIsLoading(false);
        setOverrideEmail(data.email || email);
        setOverrideName(data.name || 'Member');
        setOverrideError('');
        setOverrideSuccess('');
        setOverrideNewPassword('');
        setOverrideConfirmPassword('');
        setShowAdminOverrideModal(true);
        return;
      }

      if (!res.ok) {
        setError(data.error || 'Login failed. Please try again.');
        setIsLoading(false);
        return;
      }

      // Save logged-in user + session token to localStorage
      localStorage.setItem('user', JSON.stringify(data.user));
      setSessionToken(data.token);
      logAuditEvent('USER_LOGIN', data.user.name, `Logged in successfully with role ${data.user.role} (Tier ${data.user.tier})`);

      setIsLoading(false);
      setShowLoginSplash(true);
    } catch {
      setError('Network error — could not reach the server. Please try again.');
      setIsLoading(false);
    }
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    setForgotSuccess('');
    setIsForgotLoading(true);

    if (!forgotEmail.trim()) {
      setForgotError('Please enter your registered email address.');
      setIsForgotLoading(false);
      return;
    }

    const res = await requestPasswordReset(forgotEmail.trim());
    setIsForgotLoading(false);

    if (res.adminOverride) {
      setShowForgotModal(false);
      setOverrideEmail(forgotEmail.trim());
      setOverrideName(res.name || 'Member');
      setOverrideError('');
      setOverrideSuccess('');
      setOverrideNewPassword('');
      setOverrideConfirmPassword('');
      setShowAdminOverrideModal(true);
      return;
    }

    if (!res.success) {
      setForgotError(res.error || 'Account not found or error requesting OTP.');
      return;
    }

    if (res.activationLinkSent) {
      setForgotSuccess(res.message || 'A fresh account setup link has been emailed to you.');
      return;
    }

    setForgotSuccess(res.message || 'OTP code sent! Valid for 5 minutes.');
    if (res.expiresAt) {
      setExpiresAt(res.expiresAt);
    } else {
      setExpiresAt(Date.now() + 5 * 60 * 1000);
    }
    setOtpCode('');
    setOtpStatus('idle');
    setForgotStep('VERIFY');
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    setForgotSuccess('');
    setIsForgotLoading(true);

    if (!otpCode.trim() || otpCode.trim().length !== 6) {
      setForgotError('Please enter the complete 6-digit OTP code.');
      setIsForgotLoading(false);
      return;
    }

    if (!newPassword || newPassword.length < 4) {
      setForgotError('New password must be at least 4 characters long.');
      setIsForgotLoading(false);
      return;
    }

    if (newPassword !== confirmPassword) {
      setForgotError('New password and confirmation do not match.');
      setIsForgotLoading(false);
      return;
    }

    const res = await submitPasswordReset(forgotEmail.trim(), otpCode.trim(), newPassword);
    setIsForgotLoading(false);

    if (!res.success) {
      setForgotError(res.error || 'Password reset failed.');
      if (/code/i.test(res.error || '')) setOtpStatus('error');
      return;
    }

    setOtpStatus('success');
    setForgotSuccess('Password reset successfully! Redirecting to login...');
    setTimeout(() => {
      setEmail(forgotEmail.trim());
      setPassword(newPassword);
      setShowForgotModal(false);
      setForgotStep('REQUEST');
      setOtpCode('');
      setOtpStatus('idle');
      setForgotError('');
      setForgotSuccess('');
    }, 1500);
  };

  const handleOverrideSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setOverrideError('');
    setOverrideSuccess('');
    setIsOverrideLoading(true);

    if (!overrideNewPassword || overrideNewPassword.length < 4) {
      setOverrideError('New password must be at least 4 characters long.');
      setIsOverrideLoading(false);
      return;
    }

    if (overrideNewPassword !== overrideConfirmPassword) {
      setOverrideError('New password and confirmation do not match.');
      setIsOverrideLoading(false);
      return;
    }

    const res = await submitAdminOverridePasswordReset(overrideEmail, overrideNewPassword);
    setIsOverrideLoading(false);

    if (!res.success) {
      setOverrideError(res.error || 'Failed to set new password.');
      return;
    }

    setOverrideSuccess('Password set successfully! Signing you in...');
    if (res.user) {
      localStorage.setItem('user', JSON.stringify(res.user));
      setSessionToken(res.token);
      logAuditEvent('USER_LOGIN', res.user.name, `Logged in after admin override password setup with role ${res.user.role}`);
      setTimeout(() => {
        setShowAdminOverrideModal(false);
        setShowLoginSplash(true);
      }, 1200);
    } else {
      setTimeout(() => {
        setEmail(overrideEmail);
        setPassword(overrideNewPassword);
        setShowAdminOverrideModal(false);
      }, 1200);
    }
  };

  if (!themeLoaded) return null;

  if (showLoginSplash) {
    const handleLoginComplete = () => {
      const redirectTarget = sessionStorage.getItem('redirect_after_login') || '/dashboard/home';
      sessionStorage.removeItem('redirect_after_login');
      router.push(redirectTarget);
    };

    return (
      <LoadingScreen
        duration={1000}
        subtitle="Signing you in..."
        onComplete={handleLoginComplete}
      />
    );
  }

  return (
    <div className="min-h-screen bg-space-theme flex flex-col items-center justify-center px-4 py-8 sm:py-12">
      {/* Focused Single-Column Auth / Setup Container */}
      <main className={needsSetup ? 'w-full max-w-md' : 'w-full max-w-[420px]'}>
        {needsSetup ? (
          <SetupWizard
            initialSuggestedKey={suggestedKey}
            isKeyConfigured={isKeyConfigured}
            onComplete={(_user) => {
              setShowLoginSplash(true);
            }}
          />
        ) : (
          <div className="glass-panel rounded-2xl p-6 sm:p-8 space-y-6">
            {/* Brand Header */}
            <div className="flex flex-col items-center text-center space-y-2.5">
              <img
                src="/images/rtbi-icon.png"
                alt="RTBI Logo"
                className="h-12 w-12 object-contain drop-shadow-[0_4px_10px_rgba(54,28,106,0.28)]"
              />
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-theme-text-primary leading-snug">
                  Ramaiah Technology Business Incubator
                </h1>
                <p className="text-xs text-theme-text-secondary mt-1">
                  Sign in with your MSRUAS email
                </p>
              </div>
            </div>

            {/* Error Alert Box */}
            {error && (
              <div role="alert" className="flex items-start gap-2.5 p-3 bg-danger/10 border border-danger/25 rounded-xl text-danger dark:text-danger-soft text-xs leading-relaxed">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Login Form */}
            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div className="space-y-1.5">
                <label htmlFor="email" className="block font-medium text-theme-text-secondary">
                  Email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-theme-text-secondary pointer-events-none" />
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    spellCheck={false}
                    enterKeyHint="next"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full pl-10 pr-4 py-2.5 bg-theme-background/40 border border-theme-card-border rounded-xl text-theme-text-primary placeholder-theme-text-secondary/70 focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent text-sm sm:text-xs transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <label htmlFor="password" className="block font-medium text-theme-text-secondary">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotEmail(email);
                      setForgotError('');
                      setForgotSuccess('');
                      setForgotStep('REQUEST');
                      setShowForgotModal(true);
                    }}
                    className="text-xs text-accent-strong dark:text-accent-soft hover:underline cursor-pointer font-medium"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-theme-text-secondary pointer-events-none" />
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    enterKeyHint="done"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-10 py-2.5 bg-theme-background/40 border border-theme-card-border rounded-xl text-theme-text-primary placeholder-theme-text-secondary/70 focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent text-sm sm:text-xs transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded text-theme-text-secondary hover:text-theme-text-primary transition-colors cursor-pointer"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-2.5 bg-accent hover:bg-primary-light text-white font-semibold rounded-xl transition-colors duration-200 shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed mt-2 text-xs"
              >
                {isLoading ? (
                  <span className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <LogIn className="h-4 w-4" />
                    Sign In
                  </>
                )}
              </button>
            </form>
          </div>
        )}
      </main>

      {/* Quiet, Non-Distracting Quote */}
      <figure
        aria-live="polite"
        className={`mt-6 max-w-md text-center px-4 transition-opacity duration-200 ${isQuoteFading ? 'opacity-0' : 'opacity-100'}`}
      >
        <blockquote className="text-xs text-theme-text-secondary italic leading-relaxed">
          &ldquo;{INSPIRATIONAL_QUOTES[quoteIndex].quote}&rdquo;
        </blockquote>
        <figcaption className="text-[11px] text-theme-text-secondary/80 font-medium mt-1">
          &mdash; {INSPIRATIONAL_QUOTES[quoteIndex].author}
        </figcaption>
      </figure>

      {/* Forgot Password Modal */}
      {showForgotModal && (
        <dialog
          ref={forgotDialogRef}
          aria-labelledby="forgot-dialog-title"
          onClose={() => setShowForgotModal(false)}
          className="m-auto w-full max-w-md bg-transparent p-4 border-0 outline-none backdrop:bg-black/70 backdrop:backdrop-blur-md"
        >
          <div className="glass-panel w-full rounded-2xl p-6 sm:p-7 flex flex-col space-y-5 relative">
            <div className="flex items-center justify-between border-b border-theme-card-border/60 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-accent/15 rounded-xl text-accent-strong dark:text-accent-soft">
                  <KeyRound className="h-5 w-5" />
                </div>
                <div>
                  <h1 id="forgot-dialog-title" className="text-sm font-bold text-theme-text-primary">
                    {forgotStep === 'REQUEST' ? 'Reset Account Password' : 'Verify OTP Code'}
                  </h1>
                  <p className="text-xs text-theme-text-secondary">
                    {forgotStep === 'REQUEST' ? 'Enter your registered MSRUAS email address' : 'Enter the 5-minute code sent to your email'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close password reset dialog"
                onClick={() => setShowForgotModal(false)}
                className="text-theme-text-secondary hover:text-theme-text-primary text-sm p-1.5 rounded-lg hover:bg-muted transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {forgotError && (
              <div role="alert" className="flex gap-2.5 p-3 bg-danger/15 border border-danger/30 rounded-xl text-danger dark:text-danger-soft text-xs leading-relaxed">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{forgotError}</span>
              </div>
            )}

            {forgotSuccess && (
              <div role="status" className="flex gap-2.5 p-3 bg-emerald-500/15 border border-emerald-500/30 rounded-xl text-emerald-700 dark:text-emerald-300 text-xs leading-relaxed">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{forgotSuccess}</span>
              </div>
            )}

            {forgotStep === 'REQUEST' ? (
              <form onSubmit={handleRequestOtp} className="space-y-4 text-xs">
                <div className="space-y-1.5">
                  <label htmlFor="forgot-email" className="block font-medium text-theme-text-secondary">
                    Registered Email Address
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-theme-text-secondary pointer-events-none" />
                    <input
                      id="forgot-email"
                      name="forgotEmail"
                      type="email"
                      autoComplete="email"
                      spellCheck={false}
                      autoFocus
                      required
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full pl-10 pr-4 py-2.5 bg-theme-background/40 border border-theme-card-border rounded-xl text-theme-text-primary placeholder-theme-text-secondary/70 focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent text-sm sm:text-xs"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(false)}
                    className="w-1/3 py-2.5 bg-muted hover:bg-muted/80 text-theme-text-secondary font-medium rounded-xl transition-colors text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isForgotLoading}
                    className="w-2/3 py-2.5 bg-accent hover:bg-primary-light text-white font-semibold rounded-xl transition-colors shadow-sm flex items-center justify-center gap-2 text-xs cursor-pointer disabled:opacity-50"
                  >
                    {isForgotLoading ? (
                      <span className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <Send className="h-3.5 w-3.5" />
                        Send 5-Min OTP
                      </>
                    )}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleResetSubmit} className="space-y-4 text-xs">
                <div className="p-3 bg-theme-background/50 border border-theme-card-border/80 rounded-xl flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs text-theme-text-secondary">
                    <Clock className="h-3.5 w-3.5 text-accent-strong dark:text-accent-soft animate-pulse" />
                    <span>OTP Expiry Timer:</span>
                  </div>
                  <span className="font-mono font-bold text-accent-strong dark:text-accent-soft text-sm tracking-wider bg-accent/10 px-2.5 py-0.5 rounded-lg border border-accent/20">
                    {timeLeftStr}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <label className="block font-medium text-theme-text-secondary">
                    6-Digit Verification OTP Code
                  </label>
                  <div className="flex justify-center">
                    <CodeSlots
                      length={6}
                      value={otpCode}
                      status={otpStatus}
                      autoFocus
                      onChange={(code: string) => {
                        setOtpCode(code);
                        if (code) setOtpStatus('idle');
                      }}
                      accentColor="var(--color-accent)"
                      inkColor="var(--color-accent)"
                      slotColor="color-mix(in srgb, var(--color-theme-background) 60%, transparent)"
                      digitColor="var(--text-primary)"
                      slotSize={42}
                      gap={8}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="forgot-new-password" className="block font-medium text-theme-text-secondary">
                    New Password
                  </label>
                  <input
                    id="forgot-new-password"
                    name="newPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password (min 4 chars)"
                    className="w-full px-3.5 py-2.5 bg-theme-background/40 border border-theme-card-border rounded-xl text-theme-text-primary focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent text-sm sm:text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="forgot-confirm-password" className="block font-medium text-theme-text-secondary">
                    Confirm New Password
                  </label>
                  <input
                    id="forgot-confirm-password"
                    name="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
                    className="w-full px-3.5 py-2.5 bg-theme-background/40 border border-theme-card-border rounded-xl text-theme-text-primary focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent text-sm sm:text-xs"
                  />
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setForgotStep('REQUEST')}
                    className="w-1/3 py-2.5 bg-muted hover:bg-muted/80 text-theme-text-secondary font-medium rounded-xl transition-colors text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={isForgotLoading}
                    className="w-2/3 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-xl transition-colors shadow-sm flex items-center justify-center gap-2 text-xs cursor-pointer disabled:opacity-50"
                  >
                    {isForgotLoading ? (
                      <span className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Update Password
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </dialog>
      )}

      {/* Super User Admin Override Modal (No OTP Required) */}
      {showAdminOverrideModal && (
        <dialog
          ref={overrideDialogRef}
          aria-labelledby="override-dialog-title"
          onClose={() => setShowAdminOverrideModal(false)}
          className="m-auto w-full max-w-md bg-transparent p-4 border-0 outline-none backdrop:bg-black/70 backdrop:backdrop-blur-md"
        >
          <div className="glass-panel w-full max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl p-5 sm:p-7 flex flex-col space-y-5 border border-amber-500/30 relative">
            <div className="flex items-center justify-between border-b border-theme-card-border/60 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-amber-500/20 rounded-xl text-amber-700 dark:text-amber-300 border border-amber-500/30">
                  <KeyRound className="h-5 w-5" />
                </div>
                <div>
                  <h1 id="override-dialog-title" className="text-sm font-bold text-theme-text-primary">
                    Admin Override — Set Up New Password
                  </h1>
                  <p className="text-xs text-theme-text-secondary">
                    Super User requested password setup for {overrideName || overrideEmail}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close admin override dialog"
                onClick={() => setShowAdminOverrideModal(false)}
                className="text-theme-text-secondary hover:text-theme-text-primary text-sm p-1.5 rounded-lg hover:bg-muted transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-3 bg-amber-500/10 border border-amber-500/25 rounded-xl text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
              Super User has enabled an admin override for your account. You can set up your new password directly below without an OTP code.
            </div>

            {overrideError && (
              <div role="alert" className="flex gap-2.5 p-3 bg-danger/15 border border-danger/30 rounded-xl text-danger dark:text-danger-soft text-xs leading-relaxed">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{overrideError}</span>
              </div>
            )}

            {overrideSuccess && (
              <div role="status" className="flex gap-2.5 p-3 bg-emerald-500/15 border border-emerald-500/30 rounded-xl text-emerald-700 dark:text-emerald-300 text-xs leading-relaxed">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{overrideSuccess}</span>
              </div>
            )}

            <form onSubmit={handleOverrideSubmit} className="space-y-4 text-xs">
              <div className="space-y-1.5">
                <label htmlFor="override-email" className="block font-medium text-theme-text-secondary">
                  Account Email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-theme-text-secondary pointer-events-none" />
                  <input
                    id="override-email"
                    type="email"
                    disabled
                    value={overrideEmail}
                    className="w-full pl-10 pr-4 py-2.5 bg-theme-background/60 border border-theme-card-border rounded-xl text-theme-text-primary opacity-80 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="override-new-password" className="block font-medium text-theme-text-secondary">
                  New Password
                </label>
                <input
                  id="override-new-password"
                  name="overrideNewPassword"
                  type="password"
                  autoComplete="new-password"
                  autoFocus
                  required
                  value={overrideNewPassword}
                  onChange={(e) => setOverrideNewPassword(e.target.value)}
                  placeholder="Enter new password (min 4 chars)"
                  className="w-full px-3.5 py-2.5 bg-theme-background/40 border border-theme-card-border rounded-xl text-theme-text-primary focus:outline-none focus:ring-2 focus:ring-amber-400/25 focus:border-amber-400 text-sm sm:text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="override-confirm-password" className="block font-medium text-theme-text-secondary">
                  Confirm New Password
                </label>
                <input
                  id="override-confirm-password"
                  name="overrideConfirmPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={overrideConfirmPassword}
                  onChange={(e) => setOverrideConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className="w-full px-3.5 py-2.5 bg-theme-background/40 border border-theme-card-border rounded-xl text-theme-text-primary focus:outline-none focus:ring-2 focus:ring-amber-400/25 focus:border-amber-400 text-sm sm:text-xs"
                />
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdminOverrideModal(false)}
                  className="w-1/3 py-2.5 bg-muted hover:bg-muted/80 text-theme-text-secondary font-medium rounded-xl transition-colors text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isOverrideLoading}
                  className="w-2/3 py-2.5 bg-amber-600 hover:bg-amber-500 text-white font-semibold rounded-xl transition-colors shadow-sm flex items-center justify-center gap-2 text-xs cursor-pointer disabled:opacity-50"
                >
                  {isOverrideLoading ? (
                    <span className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Set Password &amp; Sign In
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </dialog>
      )}

      {/* Compact Footer */}
      <footer className="mt-5 text-center text-[11px] text-theme-text-secondary space-y-1 max-w-md px-4">
        <p>
          <button
            type="button"
            onClick={() => setIsTermsOpen(true)}
            className="font-medium text-accent-strong dark:text-accent-soft hover:underline cursor-pointer"
          >
            Terms &amp; Conditions
          </button>
          {' · '}
          <button
            type="button"
            onClick={() => setIsPrivacyOpen(true)}
            className="font-medium text-accent-strong dark:text-accent-soft hover:underline cursor-pointer"
          >
            Privacy Policy
          </button>
          {' · '}
          &copy; 2026 RTBI (MSRUAS)
        </p>
        <p className="opacity-75">
          IP &amp; Licensing: <strong>Kayomarz Pavri</strong>
        </p>
      </footer>

      {/* Terms & Conditions Modal */}
      <TermsModal isOpen={isTermsOpen} onClose={() => setIsTermsOpen(false)} />
      {/* Privacy Policy Modal */}
      <PrivacyPolicyModal isOpen={isPrivacyOpen} onClose={() => setIsPrivacyOpen(false)} />

      {/* iOS "Add to Home Screen" nudge, shown here too so it reaches someone
          visiting on an iPhone/iPad before they've even logged in. */}
      <IosInstallPrompt />
    </div>
  );
}
