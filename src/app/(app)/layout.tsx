import { AppShell } from "@/components/shell/AppShell";

/**
 * Every app screen shares the shell. The viewer is a placeholder until sign-in lands
 * (the data model and auth workstream replaces it with the signed-in profile).
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return <AppShell viewer={{ name: "Guest" }}>{children}</AppShell>;
}
