import Link from "next/link";

/** A dashboard zone's eyebrow label with its one text link. Zones are open sections, not cards. */
export function ZoneHead({ label, link }: { label: string; link?: { href: string; text: string } }) {
  return (
    <div className="sb-zone-head">
      <h2 className="sb-eyebrow">{label}</h2>
      {link && (
        <Link className="sb-link" href={link.href}>
          {link.text}
        </Link>
      )}
    </div>
  );
}
