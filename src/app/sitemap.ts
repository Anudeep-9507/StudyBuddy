import type { MetadataRoute } from "next";

/** The pages anyone can open without logging in. */
export default function sitemap(): MetadataRoute.Sitemap {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3100";
  return ["/", "/signup", "/login", "/privacy", "/terms"].map((path) => ({ url: new URL(path, site).toString() }));
}
