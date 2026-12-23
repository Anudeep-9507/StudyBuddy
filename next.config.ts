import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    return [
      // Calendar's old address.
      { source: "/planner", destination: "/calendar", permanent: false },
    ];
  },
};

export default nextConfig;
