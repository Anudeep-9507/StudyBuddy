import type { MetadataRoute } from "next";

/** Lets a phone add StudyBuddy to the home screen and open it without the browser around it. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "StudyBuddy",
    short_name: "StudyBuddy",
    description: "Your syllabus, revision, focus mode, calendar and study rooms in one place.",
    start_url: "/today",
    display: "standalone",
    background_color: "#e4eefc",
    theme_color: "#e4eefc",
    icons: [
      { src: "/icon.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/studybuddy-icon.png", sizes: "256x256", type: "image/png" },
    ],
  };
}
