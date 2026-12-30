'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AuthLayout } from '@/components/AuthLayout';

/**
 * Inner login form component reading query parameters for redirect reasons.
 *
 * Important: Displays contextual status messages when a user is redirected due to
 * being blocked, deleted, or unauthenticated.
 * Note: Allows any non-empty password (even a single character).
 * Nota bene: Never uses browser alerts; all errors render in a Bootstrap alert banner.
 */
function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const reason = searchParams.get('reason');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(() => {
    if (reason === 'blocked') {
      return 'Your account has been blocked. You have been signed out.';
    }
    if (reason === 'deleted') {
      return 'Your account has been deleted. You may register again if needed.';
    }
    return null;
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  /**
   * Submits login credentials to POST /api/auth/login.
   *
   * Important: Navigates to `/` on success and refreshes server components.
   * Note: Disables the submit button while the request is in flight.
   * Nota bene: Unverified users are allowed to sign in and manage users.
   */
  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, rememberMe }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.error || 'Sign in failed.');
        return;
      }

      router.push('/');
      router.refresh();
    } catch {
      setError('Network error while signing in. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <div className="mb-4">
        <p className="text-muted small mb-1">Start your journey</p>
        <h1 className="h4 fw-bold mb-0">Sign In to The App</h1>
      </div>

      {error && (
        <div className="alert alert-danger py-2 px-3 small" role="alert">
          <i className="bi bi-exclamation-triangle-fill me-2" />
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <div className="mb-3">
          <label htmlFor="login-email" className="form-label small text-muted mb-1">
            E-mail
          </label>
          <div className="input-group">
            <input
              id="login-email"
              type="email"
              className="form-control"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
            <span className="input-group-text bg-white text-muted">
              <i className="bi bi-envelope" />
            </span>
          </div>
        </div>

        <div className="mb-3">
          <label htmlFor="login-password" className="form-label small text-muted mb-1">
            Password
          </label>
          <div className="input-group">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              className="form-control"
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
            <button
              type="button"
              className="btn btn-outline-secondary bg-white text-muted border-start-0"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              title={showPassword ? 'Hide password' : 'Show password'}
            >
              <i className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`} />
            </button>
          </div>
        </div>

        <div className="form-check mb-4">
          <input
            id="login-remember"
            type="checkbox"
            className="form-check-input"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
          />
          <label htmlFor="login-remember" className="form-check-label small text-muted">
            Remember me
          </label>
        </div>

        <button
          type="submit"
          className="btn btn-primary w-100 py-2 fw-medium"
          disabled={isSubmitting}
        >
          {isSubmitting ? 'Signing In...' : 'Sign In'}
        </button>
      </form>

      <div className="d-flex justify-content-between align-items-center mt-4 small">
        <span className="text-muted">
          Don&apos;t have an account?{' '}
          <Link href="/register" className="text-decoration-none">
            Sign up
          </Link>
        </span>
      </div>
    </>
  );
}

/**
 * Public login page (/login).
 *
 * Important: Wraps the search-param-dependent form in Suspense for Next.js compatibility.
 * Note: Accessible to unauthenticated, blocked, and deleted users.
 * Nota bene: Uses AuthLayout for consistent split-screen presentation.
 */
export default function LoginPage() {
  return (
    <AuthLayout>
      <Suspense fallback={<div className="text-muted small">Loading...</div>}>
        <LoginFormContent />
      </Suspense>
    </AuthLayout>
  );
}
