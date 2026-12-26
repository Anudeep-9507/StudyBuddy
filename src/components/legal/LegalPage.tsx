import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import "./legal.css";

export interface LegalSection {
  /** The address of the section, as in /privacy#cookies. Links elsewhere may use it, so keep it when rewording. */
  id: string;
  title: string;
  body: ReactNode;
}

const PAGES = [
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms of Service" },
] as const;

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** The layout both legal pages share: brand and way back, title and date, contents, numbered sections. */
export function LegalPage({
  title,
  lead,
  updated,
  sections,
}: {
  title: string;
  lead: ReactNode;
  /** ISO date. */
  updated: string;
  sections: LegalSection[];
}) {
  const contents = (
    <ol>
      {sections.map((s) => (
        <li key={s.id}>
          <a href={`#${s.id}`}>{s.title}</a>
        </li>
      ))}
    </ol>
  );

  return (
    <div className="lg">
      <a className="sb-skip" href="#main">
        Skip to content
      </a>
      <header className="lg-top">
        <Link className="sb-brand" href="/">
          <Image src="/brand/studybuddy-icon.png" alt="" width={32} height={32} priority />
          StudyBuddy
        </Link>
        {/* "/" is the home page signed out and Today signed in. */}
        <Link className="sb-link lg-back" href="/">
          Back to StudyBuddy
        </Link>
      </header>

      <main id="main" className="lg-main">
        <div className="lg-head">
          <h1>{title}</h1>
          <p className="lg-updated">
            Last updated <time dateTime={updated}>{day.format(new Date(updated))}</time>
          </p>
          <div className="lg-lead">{lead}</div>
        </div>

        <nav className="lg-contents" aria-label="On this page">
          <h2>On this page</h2>
          {contents}
        </nav>
        <details className="lg-contents-phone">
          <summary>On this page</summary>
          {contents}
        </details>

        <div className="lg-body">
          {sections.map((s, i) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`}>
              <h2 id={`${s.id}-title`}>
                {i + 1}. {s.title}
              </h2>
              {s.body}
            </section>
          ))}
        </div>
      </main>

      <footer className="lg-foot">
        <p>&copy; 2026 StudyBuddy</p>
        <nav aria-label="Legal">
          {PAGES.map((p) => (
            <Link key={p.href} className="sb-link" href={p.href} aria-current={p.label === title ? "page" : undefined}>
              {p.label}
            </Link>
          ))}
        </nav>
      </footer>
    </div>
  );
}
