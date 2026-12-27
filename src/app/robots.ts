import type { MetadataRoute } from "next";

const site = process.env.NEXT_PUBLIC_SITE_URL;

/** Search engines may show the home page and the legal pages. Everything else needs a login. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/auth/"] },
    ...(site && { sitemap: new URL("/sitemap.xml", site).toString() }),
  };
}
