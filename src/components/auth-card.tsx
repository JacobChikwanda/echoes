'use client';

import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { useViewStore } from '@/store/view-store';
import { Eye, EyeOff, ExternalLink } from 'lucide-react';
import { signUp, signIn, checkEmailConfirmation } from '@/app/actions/auth';
import { ForgotPasswordDialog } from '@/components/forgot-password-dialog';
import { useRouter, useSearchParams } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { ToastContainer } from '@/components/ui/toast';

interface AuthCardProps {
  defaultMode?: 'login' | 'signup';
}

export function AuthCard({ defaultMode = 'signup' }: AuthCardProps = {}) {
  const [isSignUp, setIsSignUp] = useState(defaultMode === 'signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [needsEmailConfirmation, setNeedsEmailConfirmation] = useState(false);
  const [signupEmail, setSignupEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const { setView } = useViewStore();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toasts, success, error: showError, info, removeToast } = useToast();
  const confirmationToastShown = useRef(false);

  // Listen for login form request from header
  useEffect(() => {
    const handleShowLogin = () => {
      setIsSignUp(false);
    };
    window.addEventListener('showLoginForm', handleShowLogin);
    return () => window.removeEventListener('showLoginForm', handleShowLogin);
  }, []);

  // Check if user just confirmed their email
  useEffect(() => {
    if (searchParams.get('confirmed') === 'true' && !confirmationToastShown.current) {
      if (searchParams.get('signin') === 'required') {
        // User needs to sign in after confirmation
        setIsSignUp(false);
        setNeedsEmailConfirmation(false);
        success('Email confirmed! Please sign in to continue.');
        confirmationToastShown.current = true;
      }
    }
  }, [searchParams, success]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      if (isSignUp) {
        const result = await signUp(email, password);
        if (result.error) {
          setError(result.error);
          showError(result.error);
          setIsLoading(false);
        } else if (result.needsEmailConfirmation) {
          setNeedsEmailConfirmation(true);
          setSignupEmail(email);
          info('Confirmation email sent! Check your email or Ethereal inbox.');
          setIsLoading(false);
        } else {
          success('Account created! Redirecting...');
          setShowSuccess(true);
          setTimeout(() => {
            router.push('/onboarding');
          }, 2000);
        }
      } else {
        const result = await signIn(email, password);
        if (result.error) {
          setError(result.error);
          showError(result.error);
          setIsLoading(false);
          // If email confirmation is needed, show the confirmation screen
          if (result.needsEmailConfirmation) {
            setNeedsEmailConfirmation(true);
            setSignupEmail(result.email || email);
          }
        } else {
          success('Signed in successfully!');
          router.push('/dashboard');
        }
      }
    } catch (err) {
      setError('Something went wrong. Please try again.');
      setIsLoading(false);
    }
  };

  if (needsEmailConfirmation) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-card border border-border rounded-2xl p-6 sm:p-8 shadow-lg w-full max-w-md mx-auto text-center"
      >
        <div className="space-y-4">
          <div className="text-4xl mb-4">📧</div>
          <h2 className="text-2xl font-bold text-foreground">
            Check your email!
          </h2>
          <p className="text-muted-foreground">
            We sent a confirmation link to <strong>{signupEmail}</strong>
          </p>
          <p className="text-sm text-muted-foreground">
            Click the link in the email to confirm your account. All confirmation emails are also available in the shared Ethereal inbox below.
          </p>
          <div className="pt-4 space-y-3">
            <a
              href="https://ethereal.email/login"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#38BDF8] text-white rounded-xl font-medium hover:bg-[#0EA5E9] transition-colors"
            >
              <span>Open Ethereal Inbox</span>
              <ExternalLink className="h-4 w-4" />
            </a>
            <div className="bg-muted rounded-xl p-3 text-xs text-muted-foreground">
              <p className="font-medium mb-1">Testing Credentials:</p>
              <p>Email: <code className="bg-background px-1 rounded">dwight.kshlerin@ethereal.email</code></p>
              <p>Password: <code className="bg-background px-1 rounded">bGUjknxJfyqSpU2juC</code></p>
            </div>
          </div>
          <div className="flex flex-col gap-3 mt-4">
            <button
              onClick={async () => {
                setIsLoading(true);
                setError(null);
                
                try {
                  // Use server action to check email confirmation status
                  // Pass the signup email so we can check even without a session
                  const result = await checkEmailConfirmation(signupEmail);
                  
                  if (result.confirmed) {
                    if (result.needsSignIn) {
                      // Email is confirmed but user needs to sign in
                      // Only show toast if we haven't already shown it from the redirect
                      if (!confirmationToastShown.current) {
                        success('Email confirmed! Please sign in to continue.');
                        confirmationToastShown.current = true;
                      }
                      setIsLoading(false);
                      // Switch to login mode
                      setTimeout(() => {
                        setNeedsEmailConfirmation(false);
                        setIsSignUp(false);
                        setEmail(signupEmail);
                      }, 1500);
                    } else {
                      // Email is confirmed and user has a session, proceed to onboarding
                      success('Email confirmed! Redirecting to onboarding...');
                      setNeedsEmailConfirmation(false);
                      setShowSuccess(true);
                      router.push('/onboarding');
                    }
                  } else {
                    // Email not confirmed yet
                    const errorMessage = result.error || 'Email not confirmed yet. Please check your email (or Ethereal inbox) and click the confirmation link.';
                    setError(errorMessage);
                    showError(errorMessage);
                    setIsLoading(false);
                  }
                } catch (err: any) {
                  const errorMessage = 'Something went wrong. Please try again.';
                  setError(errorMessage);
                  showError(errorMessage);
                  setIsLoading(false);
                }
              }}
              disabled={isLoading}
              className="px-4 py-2 bg-muted text-foreground rounded-xl font-medium hover:bg-muted/80 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? 'Checking...' : "I've confirmed my email"}
            </button>
            <button
              onClick={() => {
                setNeedsEmailConfirmation(false);
                setEmail('');
                setPassword('');
              }}
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Back to sign up
            </button>
          </div>
        </div>
      </motion.div>
    );
  }

  if (showSuccess) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-card border border-border rounded-2xl p-8 shadow-lg w-full max-w-md mx-auto text-center"
      >
        <div className="space-y-4">
          <div className="text-4xl mb-4">✨</div>
          <h2 className="text-2xl font-bold text-foreground">
            Welcome to the circle!
          </h2>
          <p className="text-muted-foreground">
            Let's get to know your social style.
          </p>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-card border border-border rounded-2xl p-6 sm:p-8 shadow-lg w-full max-w-md mx-auto"
    >
      <div className="flex gap-2 mb-6 p-1 bg-muted rounded-xl">
        <button
          onClick={() => setIsSignUp(true)}
          className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
            isSignUp
              ? 'bg-background text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          Sign Up
        </button>
        <button
          onClick={() => setIsSignUp(false)}
          className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
            !isSignUp
              ? 'bg-background text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          Log In
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label
            htmlFor="email"
            className="block text-sm font-medium text-foreground mb-2"
          >
            Email
          </label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="w-full px-4 py-3 bg-background border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:border-transparent"
            placeholder="you@example.com"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <label
              htmlFor="password"
              className="block text-sm font-medium text-foreground"
            >
              {isSignUp ? 'Choose a Password' : 'Password'}
            </label>
            {!isSignUp && (
              <button
                type="button"
                onClick={() => setShowForgotPassword(true)}
                className="text-xs text-[#38BDF8] hover:underline"
              >
                Forgot password?
              </button>
            )}
          </div>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="w-full px-4 py-3 pr-12 bg-background border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:border-transparent"
              placeholder="••••••••"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors p-1"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? (
                <EyeOff className="h-5 w-5" />
              ) : (
                <Eye className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 text-sm">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="w-full py-3 px-4 bg-[#38BDF8] text-white rounded-xl font-semibold hover:bg-[#0EA5E9] transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isLoading
            ? 'Please wait...'
            : isSignUp
              ? 'Create Account'
              : 'Sign In'}
        </button>
      </form>
      <ForgotPasswordDialog
        isOpen={showForgotPassword}
        onClose={() => setShowForgotPassword(false)}
      />
      <ToastContainer toasts={toasts} onClose={removeToast} />
    </motion.div>
  );
}

