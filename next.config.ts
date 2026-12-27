import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // A screen seen in the last minute opens at once from the browser's memory. Every Server Action that saves
    // something calls refresh() or revalidatePath(), and those empty it. Screens that save straight from the browser
    // opt out with `unstable_dynamicStaleTime = 0` (Rooms, Settings).
    staleTimes: { dynamic: 60 },
  },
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
