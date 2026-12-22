import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AppShell } from "@/components/shell/AppShell";
import { getViewer } from "@/lib/auth/viewer";

/**
 * Every app screen shares the shell. proxy.ts keeps signed-out visitors out; the viewer read here is started
 * without awaiting it, so the shell renders at once and only the parts that show the student wait for it.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <AppShell viewer={getViewer()}>
      <Suspense fallback={null}>
        <WelcomeFirst />
      </Suspense>
      {children}
    </AppShell>
  );
}

/** Someone new meets the welcome screens first, however they got here. */
async function WelcomeFirst() {
  if ((await getViewer()).needsOnboarding) redirect("/welcome");
  return null;
}
