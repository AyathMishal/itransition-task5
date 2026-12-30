import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Note: Important for ensuring Prisma Client works cleanly in Vercel serverless functions.
  serverExternalPackages: ['@prisma/client', 'bcryptjs', 'nodemailer'],
};

export default nextConfig;
