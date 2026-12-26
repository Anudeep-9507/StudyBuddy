import localFont from "next/font/local";

/** Google's Plus Jakarta Sans (one variable file), kept here so no build or dev server has to reach Google Fonts. */
export const jakarta = localFont({ src: "./jakarta-latin.woff2", weight: "400 800", style: "normal", variable: "--font-jakarta" });
