import type { Metadata } from 'next';
import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap-icons/font/bootstrap-icons.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'THE APP — User Management',
  description: 'User registration, authentication, and administration portal',
};

/**
 * Root application layout wrapping all pages with Bootstrap 5 styles.
 *
 * Important: Imports Bootstrap CSS and Bootstrap Icons globally so all forms,
 * tables, toolbars, and alerts render consistently across desktop and mobile.
 * Note: Animations are disabled in globals.css per application requirements.
 * Nota bene: Keep this layout minimal and server-rendered.
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="bg-light text-dark">{children}</body>
    </html>
  );
}
