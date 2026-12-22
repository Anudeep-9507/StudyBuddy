import { cx } from "@/lib/cx";

export type Presence = "studying" | "break" | "done" | "away";

const PRESENCE_WORD: Record<Presence, string> = {
  studying: "studying",
  break: "on a break",
  done: "finished for today",
  away: "away",
};

function initials(name: string): string {
  return (name || "?")
    .split(/\s+/)
    .map((p) => p.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/** A person, with presence shown as a ring that differs in style, not only colour. */
export interface AvatarProps {
  name: string;
  src?: string;
  size?: "sm" | "md" | "lg";
  presence?: Presence;
  className?: string;
}

export function Avatar({ name, src, size = "md", presence, className }: AvatarProps) {
  const label = name + (presence ? `, ${PRESENCE_WORD[presence]}` : "");
  return (
    <span
      className={cx("sb-avatar", `sb-avatar-${size}`, presence && `sb-presence-${presence}`, className)}
      role="img"
      aria-label={label}
      title={label}
    >
      {src ? (
        // Avatars come from user storage at arbitrary sizes; a plain img keeps them out of the image optimizer.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" />
      ) : (
        <span aria-hidden="true">{size === "sm" ? initials(name).charAt(0) : initials(name)}</span>
      )}
    </span>
  );
}

export interface AvatarStackProps {
  people: AvatarProps[];
  /** Default 4. */
  max?: number;
  /** Everyone, including those not shown ("+211"). */
  total?: number;
  className?: string;
}

export function AvatarStack({ people = [], max = 4, total, className }: AvatarStackProps) {
  const shown = people.slice(0, max);
  const extra = (total ?? people.length) - shown.length;
  return (
    <span className={cx("sb-avatar-stack", className)}>
      {shown.map((p, i) => (
        <Avatar key={i} size="sm" {...p} />
      ))}
      {extra > 0 && (
        <span className="sb-avatar sb-avatar-sm sb-avatar-more" role="img" aria-label={`${extra} more`}>
          +{extra}
        </span>
      )}
    </span>
  );
}
