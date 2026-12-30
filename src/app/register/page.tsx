'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AuthLayout } from '@/components/AuthLayout';

/**
 * Public user registration page (/register).
 *
 * Important: Registers users immediately and displays a confirmation message while the
 * server sends the verification e-mail asynchronously.
 * Note: Accepts any non-empty password (even a single character).
 * Nota bene: Duplicate e-mail errors originate from the PostgreSQL unique index and are
 * displayed clearly in the form alert banner.
 */
export default function RegisterPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  /**
   * Submits registration details to POST /api/auth/register.
   *
   * Important: Does not perform a client-side uniqueness pre-check; relies on the server
   * and database unique index to enforce uniqueness.
   * Note: Clears form inputs upon successful registration.
   * Nota bene: Never uses browser alerts for feedback.
   */
  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccessMessage(null);
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.error || 'Registration failed.');
        return;
      }

      setSuccessMessage(
        data.message || 'Registration successful! A confirmation e-mail has been sent.'
      );
      setName('');
      setEmail('');
      setPassword('');
    } catch {
      setError('Network error while registering. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <div className="mb-4">
        <p className="text-muted small mb-1">Start your journey</p>
        <h1 className="h4 fw-bold mb-0">Create an Account</h1>
      </div>

      {error && (
        <div className="alert alert-danger py-2 px-3 small" role="alert">
          <i className="bi bi-exclamation-triangle-fill me-2" />
          {error}
        </div>
      )}

      {successMessage && (
        <div className="alert alert-success py-2 px-3 small" role="alert">
          <i className="bi bi-check-circle-fill me-2" />
          {successMessage}{' '}
          <Link href="/login" className="alert-link">
            Sign in now
          </Link>
          .
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <div className="mb-3">
          <label htmlFor="register-name" className="form-label small text-muted mb-1">
            Name
          </label>
          <div className="input-group">
            <input
              id="register-name"
              type="text"
              className="form-control"
              placeholder="Clare, Alex"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              autoComplete="name"
            />
            <span className="input-group-text bg-white text-muted">
              <i className="bi bi-person" />
            </span>
          </div>
        </div>

        <div className="mb-3">
          <label htmlFor="register-email" className="form-label small text-muted mb-1">
            E-mail
          </label>
          <div className="input-group">
            <input
              id="register-email"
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

        <div className="mb-4">
          <label htmlFor="register-password" className="form-label small text-muted mb-1">
            Password
          </label>
          <div className="input-group">
            <input
              id="register-password"
              type={showPassword ? 'text' : 'password'}
              className="form-control"
              placeholder="Any non-empty password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="new-password"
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

        <button
          type="submit"
          className="btn btn-primary w-100 py-2 fw-medium"
          disabled={isSubmitting}
        >
          {isSubmitting ? 'Creating Account...' : 'Sign Up'}
        </button>
      </form>

      <div className="mt-4 small text-muted">
        Already have an account?{' '}
        <Link href="/login" className="text-decoration-none">
          Sign in
        </Link>
      </div>
    </AuthLayout>
  );
}
