import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: '..',
  },
  // The shared workspace package is consumed as TypeScript source
  transpilePackages: ['@eventora/shared'],
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
      {
        protocol: 'https',
        hostname: '**.supabase.co',
      },
      {
        // Uploaded images served by the local backend in development
        protocol: 'http',
        hostname: 'localhost',
      },
    ],
    dangerouslyAllowLocalIP: true, // Allow localhost images in development
  },
};

export default nextConfig;
