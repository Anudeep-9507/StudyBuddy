import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    // Today is home until a signed-out landing page exists.
    return [
      { source: "/", destination: "/today", permanent: false },
      // Calendar's old address.
      { source: "/planner", destination: "/calendar", permanent: false },
    ];
  },
};

export default nextConfig;
