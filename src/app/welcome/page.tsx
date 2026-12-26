import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { pencil } from "@/fonts/pencil";
import { safeNext } from "@/lib/auth/paths";
import { getViewer } from "@/lib/auth/viewer";
import { localDate } from "@/lib/study-loop/dates";
import { WelcomeFlow } from "./WelcomeFlow";
import "./welcome.css";

export const metadata: Metadata = { title: "Welcome" };

/** The first thing a new account sees after signing in. `?replay=1` shows it again without saving anything; `?next=` is where to go after it. */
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
  const next = safeNext(typeof params.next === "string" ? params.next : null);
  if (!viewer.needsOnboarding && !replay) redirect(next);
  return <WelcomeFlow name={viewer.name} today={localDate(new Date(), viewer.timezone || "UTC")} replay={replay} next={next} />;
}
