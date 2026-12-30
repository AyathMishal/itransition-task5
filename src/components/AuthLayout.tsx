import React from 'react';

interface AuthLayoutProps {
  children: React.ReactNode;
}

/**
 * Split-screen layout for authentication pages (Sign In and Sign Up).
 *
 * Important: Left column hosts the brand header and centered form; right column displays
 * a clean geometric pattern on large viewports and hides automatically on mobile.
 * Note: Uses Bootstrap grid utilities for responsive behavior across all screen sizes.
 * Nota bene: No wallpaper is ever placed behind the user management table; this panel is auth-only.
 */
export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="container-fluid min-vh-100 bg-white">
      <div className="row min-vh-100">
        <div className="col-12 col-lg-6 d-flex flex-column justify-content-between p-4 p-md-5">
          <div>
            <span className="app-brand fs-4">THE APP</span>
          </div>

          <div className="mx-auto w-100" style={{ maxWidth: '380px' }}>
            {children}
          </div>

          <div className="text-muted small">&copy; {new Date().getFullYear()} The App</div>
        </div>

        <div className="col-lg-6 d-none d-lg-block auth-pattern-panel" aria-hidden="true" />
      </div>
    </div>
  );
}
