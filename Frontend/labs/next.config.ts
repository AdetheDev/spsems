import type { NextConfig } from "next";
import { backendUrl } from "./lib/backend-url";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    root: __dirname,
  },
  // The browser calls /api/* on this app's own origin and Next.js forwards it to the backend,
  // so session cookies stay first-party and httpOnly and no CORS is needed.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${backendUrl}/labs/:path*` }];
  },
};

export default nextConfig;
