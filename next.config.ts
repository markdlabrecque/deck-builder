import type { NextConfig } from 'next';

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';
const nextConfig: NextConfig = {
  ...(basePath ? { output: 'export', basePath, trailingSlash: true, images: { unoptimized: true } } : {}),
};

export default nextConfig;
