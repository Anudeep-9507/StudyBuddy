import type { Metadata } from "next";
import { Landing } from "@/components/landing/Landing";

const title = "StudyBuddy: remember what you study";
const description =
  "Plan your day in slots, focus with a timer, revise each topic before it fades and study beside friends. With Buddy, a very keen book.";

const site = process.env.NEXT_PUBLIC_SITE_URL;

export const metadata: Metadata = {
  // Without a public address yet, Next falls back to localhost for the share picture.
  metadataBase: site ? new URL(site) : undefined,
  title: { absolute: title },
  description,
  openGraph: { title, description, siteName: "StudyBuddy", type: "website" },
  twitter: { card: "summary_large_image", title, description },
};

/** Signed-in visitors are sent to Today by the proxy, so this page stays static. */
export default function HomePage() {
  return <Landing />;
}
