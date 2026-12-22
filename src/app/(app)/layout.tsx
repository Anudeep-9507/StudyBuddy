import { AppShell } from "@/components/shell/AppShell";
import { getViewer } from "@/lib/auth/viewer";

/**
 * Every app screen shares the shell. proxy.ts keeps signed-out visitors out; the viewer read here is started
 * without awaiting it, so the shell renders at once and only the parts that show the student wait for it.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return <AppShell viewer={getViewer()}>{children}</AppShell>;
}
