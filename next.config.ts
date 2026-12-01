import type { NextConfig } from 'next';

// ----------------------------------------------------------------------

/**
 * Static Exports in Next.js
 *
 * 1. Set `isStaticExport = true` in `next.config.{mjs|ts}`.
 * 2. This allows `generateStaticParams()` to pre-render dynamic routes at build time.
 *
 * For more details, see:
 * https://nextjs.org/docs/app/building-your-application/deploying/static-exports
 *
 * NOTE: Remove all "generateStaticParams()" functions if not using static exports.
 */
const isStaticExport = false;

const securityHeaders = [
  {
    key: 'Content-Security-Policy',
    value:
      "base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'; upgrade-insecure-requests",
  },
  // Google Identity Services needs to keep the opener relationship for its
  // popup fallback when FedCM is unavailable or disabled.
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
  { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
];

// ----------------------------------------------------------------------

const nextConfig: NextConfig = {
  allowedDevOrigins: ['127.0.0.1'],
  logging: {
    incomingRequests: {
      ignore: [/^\/auth\/marketplace\/callback(?:[/?]|$)/, /^\/auth\/marketplace-sso(?:[/?]|$)/],
    },
  },
  images: {
    dangerouslyAllowSVG: false,
  },
  trailingSlash: true,
  // LINE does not follow the 308 redirect returned for POST webhooks.
  // Accept both webhook URL forms instead of redirecting before the route handler.
  skipTrailingSlashRedirect: true,
  output: isStaticExport ? 'export' : undefined,
  env: {
    BUILD_STATIC_EXPORT: JSON.stringify(isStaticExport),
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      ...['/auth/marketplace/:path*', '/api/auth/marketplace/:path*'].map((source) => ({
        source,
        headers: [
          { key: 'Cache-Control', value: 'no-store' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
        ],
      })),
      {
        source: '/auth/marketplace/continue',
        // A native same-origin POST needs its Origin header for the CSRF check.
        headers: [{ key: 'Referrer-Policy', value: 'same-origin' }],
      },
    ];
  },
  // Without --turbopack (next dev)
  webpack(config, { isServer }) {
    if (!isServer) {
      // The unminified PDF.js build uses Webpack runtime names that collide when rebundled.
      config.resolve.alias['pdfjs-dist$'] = 'pdfjs-dist/build/pdf.min.mjs';

      config.module.rules.push({
        test: /\.(tsx|ts|jsx|js)$/,
        exclude: /node_modules/,
        use: [
          {
            loader: '@locator/webpack-loader',
            options: { env: 'development' },
          },
        ],
      });
    }

    config.module.rules.push({
      test: /\.svg$/,
      use: ['@svgr/webpack'],
    });

    return config;
  },
  // With --turbopack (next dev --turbopack)
  turbopack: {
    // Keep Next.js scoped to this project even when a parent directory has a lockfile.
    root: process.cwd(),
    rules: {
      '**/*.{tsx,jsx}': {
        loaders: [
          {
            loader: '@locator/webpack-loader',
            options: { env: 'development' },
          },
        ],
      },
      '*.svg': {
        loaders: ['@svgr/webpack'],
        as: '*.js',
      },
    },
  },
};

export default nextConfig;
