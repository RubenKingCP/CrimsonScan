import type { NextConfig } from "next";
import type { Header } from "next/dist/lib/load-custom-routes";

// Report-only for the first deploy. Change to "Content-Security-Policy" to enforce it.
const CSP_HEADER = "Content-Security-Policy-Report-Only";

// Same variable and fallback as src/api/client.ts. Read at build time.
const apiOrigin: string = new URL(process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").origin;
const isDev: boolean = process.env.NODE_ENV === "development";

// Static policy without nonces, so pages can stay prerendered.
const csp: string = [
  "default-src 'self'",
  // React needs eval in development only
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // The browser calls the API directly
  `connect-src 'self' ${apiOrigin}`,
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  // Would break a local API served over http
  ...(apiOrigin.startsWith("https:") ? ["upgrade-insecure-requests"] : []),
].join("; ");

/** Next.js configuration: sends the security headers on every route. */
const nextConfig: NextConfig = {
  poweredByHeader: false,
  headers: async (): Promise<Header[]> => [
    {
      source: "/(.*)",
      headers: [
        { key: CSP_HEADER, value: csp },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    },
  ],
};

export default nextConfig;
