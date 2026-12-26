import localFont from "next/font/local";

/** Buddy's handwriting: Google's Caveat at 600. Its own file, so only the pages that use it load it. */
export const pencil = localFont({ src: "./caveat-latin.woff2", weight: "600", style: "normal", variable: "--font-pencil" });
