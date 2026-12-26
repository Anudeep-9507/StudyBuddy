import { LEGAL, PLACEHOLDER, type MissingDetail } from "@/lib/legal/details";

/** One fact from lib/legal/details.ts, or a marked placeholder while it is missing. */
export function Detail({ name }: { name: MissingDetail }) {
  const value: string | null = LEGAL[name];
  if (!value) return <mark className="lg-missing">[{PLACEHOLDER[name]}]</mark>;
  if (name === "contactEmail") {
    return (
      <a className="sb-link" href={`mailto:${value}`}>
        {value}
      </a>
    );
  }
  return <>{value}</>;
}
