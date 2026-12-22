import Link from "next/link";
import { Buddy } from "@/components/buddy/Buddy";

export default function NotFound() {
  return (
    <main id="main" className="sb-screen" style={{ alignItems: "center", textAlign: "center" }}>
      <Buddy mood="curious" size={96} />
      <h1 className="sb-screen-title">This page isn&rsquo;t in the book</h1>
      <p className="sb-screen-lead">The link may be old. Today has everything you need to pick up where you left off.</p>
      <Link className="sb-link" href="/today">
        Go to Today
      </Link>
    </main>
  );
}
