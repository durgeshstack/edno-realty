import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@real-estate/shared', '@real-estate/validation'],
};

export default nextConfig;
