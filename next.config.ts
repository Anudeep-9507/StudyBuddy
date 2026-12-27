import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

/** Supabase's address, for data and for live rooms (the same address as a web socket). */
function supabaseSources(): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return "";
  const { origin } = new URL(url);
  return `${origin} ${origin.replace(/^http/, "ws")}`;
}

/**
 * What a page may load and where it may send things: only StudyBuddy itself, Supabase, and Google's profile pictures.
 * Inline scripts stay allowed, because pages are built ahead of time and can't carry a one-time code (Next's CSP guide,
 * "Without Nonces"). A new outside service has to be added here, or the browser blocks it.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: https://*.googleusercontent.com",
  "font-src 'self'",
  `connect-src 'self' ${supabaseSources()}${isDev ? " ws:" : ""}`.trim(),
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // A screen seen in the last minute opens at once from the browser's memory. Every Server Action that saves
    // something calls refresh() or revalidatePath(), and those empty it. Screens that save straight from the browser
    // opt out with `unstable_dynamicStaleTime = 0` (Rooms, Settings).
    staleTimes: { dynamic: 60 },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          // Nobody can put StudyBuddy inside their own page and trick a student into clicking.
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Room invite codes sit in the address, so other sites only learn the site's name.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
        ],
      },
    ];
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
