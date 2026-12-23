import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    return [
      // Calendar's old address.
      { source: "/planner", destination: "/calendar", permanent: false },
      // The login screens' old addresses.
      { source: "/sign-in", destination: "/login", permanent: false },
      { source: "/sign-up", destination: "/signup", permanent: false },
    ];
  },
};

export default nextConfig;
