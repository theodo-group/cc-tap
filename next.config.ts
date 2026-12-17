import type { NextConfig } from "next";
import { readFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const packageRoot = path.dirname(fileURLToPath(import.meta.url));

const basePath = process.env.CC_TAP_BASE_PATH ?? '';
const { version } = JSON.parse(readFileSync(path.join(packageRoot, 'package.json'), 'utf8')) as { version: string };

const nextConfig: NextConfig = {
  basePath,
  allowedDevOrigins: ['127.0.0.1'],
  env: { CC_TAP_BASE_PATH: basePath, CC_TAP_VERSION: version },
  async redirects() {
    return basePath ? [{ source: '/', destination: basePath, basePath: false, permanent: false }] : [];
  },
  images: { unoptimized: true },
  agentRules: false,
  experimental: { agentUpgrade: false },
  compress: true,
  devIndicators: false,
  output: 'standalone',
  outputFileTracingRoot: packageRoot,
  outputFileTracingExcludes: {
    '*': [
      '.claude/**',
      '.git/**',
      'node_modules/.cache/**',
      '**/*.md',
      '**/*.png',
      '**/*.jpg',
    ],
  },
  turbopack: {
    root: packageRoot,
  },
};

export default nextConfig;
