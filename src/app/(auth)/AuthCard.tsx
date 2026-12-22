import type { ReactNode } from "react";
import { Buddy } from "@/components/ui";

/** The card every auth screen uses: Buddy, still, at 96px; a display headline; a lead line; the form; a footer. */
export function AuthCard({
  title,
  lead,
  mood = "happy",
  footer,
  children,
}: {
  title: string;
  lead?: string;
  mood?: "happy" | "curious" | "idle";
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="sb-card sb-card-elevated sb-auth-card" aria-labelledby="auth-title">
      <div className="sb-auth-head">
        <Buddy mood={mood} size={96} />
        <h1 id="auth-title" className="sb-auth-title">
          {title}
        </h1>
        {lead && <p className="sb-auth-lead">{lead}</p>}
      </div>
      {children}
      {footer && <p className="sb-auth-footer">{footer}</p>}
    </section>
  );
}
