import type { Metadata, Viewport } from "next";
import { jakarta } from "@/fonts/jakarta";
import { themeScript } from "@/lib/preferences/store";
import "@/styles/fonts.css";
import "@/styles/tokens.css";
import "@/styles/kit.css";
import "@/styles/desk.css";
import "@/styles/buddy.css";
import "@/styles/app.css";
import "@/styles/studio.css";
import "@/styles/mobile.css";

export const metadata: Metadata = {
  title: { default: "StudyBuddy", template: "%s · StudyBuddy" },
  description: "A calm study tracker: your syllabus, revision, focus mode, calendar and study partners in one place.",
  applicationName: "StudyBuddy",
  appleWebApp: { title: "StudyBuddy", statusBarStyle: "default" },
  formatDetection: { telephone: false, date: false, address: false, email: false },
};

export const viewport: Viewport = {
  // The canvas. Signed-in screens set it again for the student's own theme (MobileTitle).
  themeColor: "#e4eefc",
  // Lets the bars reach the edges of a phone with rounded corners; they pad themselves by the safe area.
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-theme="light" className={jakarta.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
