import { isDemo } from "@/lib/rooms/demo-id";
import "./demo-dot.css";

/** The blue dot at the name of a simulated person (lib/rooms/demo.ts). Nothing for real ones. */
export function DemoDot({ id }: { id: string }) {
  return isDemo(id) && <span className="sg-demo" role="img" aria-label="Demo person, not a real student" title="Demo person, not a real student" />;
}
