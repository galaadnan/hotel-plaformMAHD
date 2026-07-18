import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Server actions and other defaults are fine for MVP.
  // Do not expose server-side env vars to the browser.
  serverExternalPackages: ['@prisma/client'],
};

export default nextConfig;
