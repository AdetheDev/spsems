import type { NextConfig } from "next";

/** The shared backend (../../Backend). Server-side only: the browser never sees this URL. */
const backendUrl = process.env.BACKEND_URL ?? "http://localhost:4000";

const nextConfig: NextConfig = {
  // Cache Components are off: every page is per-user (it reads the session cookies), so there is
  // nothing to cache, and OpenNext on Cloudflare doesn't support them yet (pages hang).
  turbopack: {
    root: __dirname,
  },
  // The browser calls /api/* on this app's own origin and Next.js forwards it to the backend,
  // so session cookies stay first-party and httpOnly and no CORS is needed.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${backendUrl}/console/:path*` }];
  },
};

export default nextConfig;
