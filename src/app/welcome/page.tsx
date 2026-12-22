import type { Metadata } from "next";
import { Caveat } from "next/font/google";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getViewer } from "@/lib/auth/viewer";
import { localDate } from "@/lib/study-loop/dates";
import { WelcomeFlow } from "./WelcomeFlow";
import "./welcome.css";

export const metadata: Metadata = { title: "Welcome" };

/** Buddy's handwriting, used only on his sketchpad. */
const pencil = Caveat({ subsets: ["latin"], weight: ["600"], variable: "--font-pencil" });

/** The first thing a new account sees after signing in. `?replay=1` shows it again without saving anything. */
export default function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  return (
    <div className={`ob ${pencil.variable}`}>
      <Suspense fallback={null}>
        <Welcome searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Welcome({ searchParams }: Pick<PageProps<"/welcome">, "searchParams">) {
  const [viewer, params] = await Promise.all([getViewer(), searchParams]);
  const replay = !viewer.needsOnboarding && params.replay === "1";
  if (!viewer.needsOnboarding && !replay) redirect("/today");
  return <WelcomeFlow name={viewer.name} today={localDate(new Date(), viewer.timezone || "UTC")} replay={replay} />;
}
