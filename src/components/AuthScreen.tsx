import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
  type ConfirmationResult,
} from 'firebase/auth';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  KeyRound,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTheme } from '../contexts/ThemeContext';
import { auth, googleProvider } from '../lib/firebase';
import { LegalModal } from './LegalModal';

const HERO_IMAGE_PATH = '/src/assets/images/campus_courtyard_hero_1796965538802.jpg';

export function AuthScreen() {
  const { theme, toggleTheme } = useTheme();
  const [authTab, setAuthTab] = useState<'google' | 'phone'>('google');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);

  // Phone OTP state
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    return () => {
      if (recaptchaRef.current) {
        try {
          recaptchaRef.current.clear();
        } catch {
          // ignore cleanup error
        }
        recaptchaRef.current = null;
      }
    };
  }, []);

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('auth/popup-closed-by-user')) {
        setErrorMessage('Sign-in window was closed before completing authentication.');
      } else if (msg.includes('auth/popup-blocked')) {
        setErrorMessage('Your browser blocked the sign-in popup. Please allow popups for this site.');
      } else {
        setErrorMessage(`Google sign-in failed: ${msg}`);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const normalized = phoneNumber.replace(/[\s()-]/g, '');
    if (!/^\+[1-9]\d{6,14}$/.test(normalized)) {
      setErrorMessage(
        'Enter your phone number in international E.164 format including country code (for example, +14155550199 or +919876543210).'
      );
      return;
    }

    setLoading(true);
    try {
      if (!recaptchaRef.current) {
        recaptchaRef.current = new RecaptchaVerifier(auth, 'campusconnect-recaptcha', {
          size: 'invisible',
        });
      }
      const result = await signInWithPhoneNumber(auth, normalized, recaptchaRef.current);
      setConfirmationResult(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (recaptchaRef.current) {
        try {
          recaptchaRef.current.clear();
        } catch {
          // ignore
        }
        recaptchaRef.current = null;
      }
      if (msg.includes('auth/operation-not-allowed')) {
        setErrorMessage(
          'Phone OTP sign-in is not yet enabled in your Firebase Console. Open Firebase Console -> Authentication -> Sign-in method -> enable Phone, then try again (or use Google Sign-In now).'
        );
      } else if (msg.includes('auth/billing-not-enabled')) {
        setErrorMessage(
          'Live SMS delivery requires Firebase Authentication Phone billing or Firebase Console test phone numbers. Add a test number in Firebase Console -> Authentication -> Phone -> Phone numbers for testing, or sign in with Google.'
        );
      } else if (msg.includes('auth/too-many-requests')) {
        setErrorMessage('Too many OTP requests from this device. Please wait a few minutes and try again.');
      } else {
        setErrorMessage(`Could not send OTP: ${msg}`);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    if (!confirmationResult) return;
    setErrorMessage(null);

    const cleanCode = otpCode.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setErrorMessage('Enter the 6-digit verification code sent to your phone.');
      return;
    }

    setLoading(true);
    try {
      await confirmationResult.confirm(cleanCode);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('auth/invalid-verification-code')) {
        setErrorMessage('The 6-digit code is incorrect. Please check your SMS and try again.');
      } else if (msg.includes('auth/code-expired')) {
        setErrorMessage('That verification code has expired. Request a new OTP code.');
      } else {
        setErrorMessage(`OTP verification failed: ${msg}`);
      }
    } finally {
      setLoading(false);
    }
  };

  const resetPhoneFlow = () => {
    setConfirmationResult(null);
    setOtpCode('');
    setErrorMessage(null);
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-slate-50 dark:bg-slate-950">
      {/* Left Architectural Panel */}
      <div className="relative lg:col-span-7 min-h-[320px] lg:min-h-screen overflow-hidden bg-slate-900 flex flex-col justify-between p-8 sm:p-12">
        {!heroImgFailed ? (
          <img
            src={HERO_IMAGE_PATH}
            alt="Sunlit modern university courtyard with limestone colonnades and glass atrium"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-slate-950/25" />

        {/* Brand Wordmark */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-white">
            <Building2 className="w-5 h-5 text-blue-300" />
            <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
              CampusConnect
            </span>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="lg:hidden inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-white/90 bg-slate-950/50 border border-white/15 rounded-lg hover:bg-slate-950/70 transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {theme === 'dark' ? 'Light' : 'Dark'}
          </button>
        </div>

        {/* Hero Copy */}
        <div className="relative z-10 max-w-xl mt-16 lg:mt-0">
          <p className="text-xs font-medium text-blue-200 tracking-wide mb-3">
            Direct Student-to-Administration Portal
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-bold text-white tracking-tight leading-tight mb-4">
            Every Student Has a Voice.
          </h1>
          <p className="text-sm sm:text-base text-slate-200 leading-relaxed mb-8">
            Share campus ideas, report technical problems, submit formal feedback, and receive
            verified administrative responses directly inside one secure workspace—without composing
            a single email.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 border-t border-white/15 text-xs text-slate-200">
            <div>
              <p className="font-semibold text-white mb-1">Private by Choice</p>
              <p className="text-slate-300 leading-relaxed">
                Send confidential reports to administration or propose public campus ideas.
              </p>
            </div>
            <div>
              <p className="font-semibold text-white mb-1">Tracked Status</p>
              <p className="text-slate-300 leading-relaxed">
                Follow every contribution from initial receipt to review and resolution.
              </p>
            </div>
            <div>
              <p className="font-semibold text-white mb-1">Verified Governance</p>
              <p className="text-slate-300 leading-relaxed">
                Protected by Firebase Authentication and enforced Firestore Security Rules.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication Panel */}
      <div className="lg:col-span-5 flex flex-col justify-between p-6 sm:p-10 lg:p-12 bg-white dark:bg-slate-950 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800">
        <div className="hidden lg:flex items-center justify-end">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors whitespace-nowrap"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {theme === 'dark' ? 'Light theme' : 'Dark theme'}
          </button>
        </div>

        <div className="w-full max-w-md mx-auto my-auto py-8">
          <div className="mb-8">
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              Sign in to CampusConnect
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5">
              Choose Google Sign-In or Phone Number OTP to register or access your account.
            </p>
          </div>

          {/* Segmented Method Switcher */}
          <div
            className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg mb-6"
            role="tablist"
            aria-label="Authentication method"
          >
            <button
              type="button"
              role="tab"
              aria-selected={authTab === 'google'}
              onClick={() => {
                setAuthTab('google');
                setErrorMessage(null);
              }}
              className={`px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                authTab === 'google'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Google Sign-In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authTab === 'phone'}
              onClick={() => {
                setAuthTab('phone');
                setErrorMessage(null);
              }}
              className={`px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                authTab === 'phone'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Phone Number OTP
            </button>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-xs leading-relaxed flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {authTab === 'google' ? (
            <div className="space-y-4">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-3 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.48-1.69 4.35-5.27 4.35-3.17 0-5.76-2.63-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.18 14.69 3.3 12.17 3.3 7.1 3.3 3 7.4 3 12.56s4.1 9.26 9.17 9.26c5.3 0 8.81-3.72 8.81-8.97 0-.6-.06-1.15-.16-1.75z"
                  />
                </svg>
                {loading ? 'Signing in...' : 'Continue with Google'}
                {!loading && <ArrowRight className="w-4 h-4 shrink-0" />}
              </button>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Uses your verified Google account to create or load your CampusConnect identity.
                Email composition is never required.
              </p>
            </div>
          ) : !confirmationResult ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div>
                <label
                  htmlFor="phone-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Mobile Phone Number (E.164 Format)
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="phone-input"
                    type="tel"
                    required
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="+1 415 555 0199"
                    autoComplete="tel"
                    className="w-full min-h-[44px] pl-10 pr-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                  />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                  Include country code (e.g. +1 or +91). Your number is kept private and never shown
                  to other students.
                </p>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                {loading ? 'Sending OTP...' : 'Send Verification Code'}
                {!loading && <ArrowRight className="w-4 h-4 shrink-0" />}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <label
                  htmlFor="otp-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  6-Digit Verification Code sent to {phoneNumber}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="otp-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="123456"
                    className="w-full min-h-[44px] pl-10 pr-3.5 py-2 text-sm font-mono tracking-widest bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                {loading ? 'Verifying...' : 'Verify & Sign In'}
              </button>
              <button
                type="button"
                onClick={resetPhoneFlow}
                disabled={loading}
                className="w-full py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
              >
                Use a different phone number
              </button>
            </form>
          )}

          {/* Invisible reCAPTCHA container for Firebase Phone Auth */}
          <div id="campusconnect-recaptcha" />

          <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Administrator access is restricted exclusively to verified Firebase UIDs and
              pre-authorized admin accounts. Public sign-ups always receive standard student
              permissions.
            </p>
          </div>
        </div>

        {/* Footer Legal Links */}
        <footer className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span>CampusConnect</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setLegalModal('privacy')}
              className="hover:text-slate-900 dark:hover:text-slate-100 underline-offset-4 hover:underline transition-colors"
            >
              Privacy Notice
            </button>
            <button
              type="button"
              onClick={() => setLegalModal('terms')}
              className="hover:text-slate-900 dark:hover:text-slate-100 underline-offset-4 hover:underline transition-colors"
            >
              Terms of Use
            </button>
          </div>
        </footer>
      </div>

      <LegalModal mode={legalModal} onClose={() => setLegalModal(null)} />
    </div>
  );
}
