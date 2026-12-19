/** @type {import('next').NextConfig} */

const isDev = process.env.NODE_ENV === "development";

// The browser talks to Supabase Auth directly; allow only that origin (or any
// Supabase project when the env var is not available at config time).
const supabaseOrigin = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin;
  } catch {
    return "https://*.supabase.co";
  }
})();

const contentSecurityPolicy = [
  "default-src 'self'",
  // Next.js hydrates pages with inline scripts, so 'unsafe-inline' is needed
  // unless a nonce-based CSP is wired through the proxy. Dev adds 'unsafe-eval'
  // for React/Turbopack tooling.
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self' ${supabaseOrigin}${isDev ? " ws://localhost:* ws://127.0.0.1:*" : ""}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'"
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()"
  }
];

const nextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Keep the UI unobstructed in development; real errors still surface.
  devIndicators: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders
      },
      {
        // The home page embeds the signed-in user's conversation history.
        source: "/",
        headers: [
          { key: "Cache-Control", value: "private, no-store, max-age=0" }
        ]
      },
      {
        // API responses are per-user and must never be stored by shared caches.
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-store" }]
      }
    ];
  }
};

export default nextConfig;
