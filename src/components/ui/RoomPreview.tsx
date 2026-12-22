import { cx } from "@/lib/cx";
import { AvatarStack, type AvatarProps } from "./Avatar";
import { Button } from "./Button";
import { Icon } from "./Icon";

/** A live study room row. Render inside <ul className="sb-list">. Two or three on Today, never a browsing grid. */
export interface RoomPreviewProps {
  name: string;
  privacy?: "public" | "private";
  phase?: "focus" | "break";
  phaseLeft?: string;
  people?: AvatarProps[];
  count?: number;
  /** Make Join the primary button (the room you're expected in). */
  primary?: boolean;
  onJoin?: () => void;
  className?: string;
}

export function RoomPreview({ name, privacy, phase = "focus", phaseLeft, people = [], count, primary, onJoin, className }: RoomPreviewProps) {
  const isPrivate = privacy === "private";
  return (
    <li className={cx("sb-room", className)}>
      <div className="sb-room-text">
        <p className="sb-room-name">{name}</p>
        <p className="sb-room-meta">
          <Icon name={isPrivate ? "lock" : "globe"} size={14} />
          <span>{`${isPrivate ? "Private" : "Public"} \u00b7 `}</span>
          <span className={`sb-room-phase sb-room-phase-${phase}`}>{phase === "break" ? "Break" : "Silent focus"}</span>
          {phaseLeft && <span>{` \u00b7 ${phaseLeft}`}</span>}
        </p>
      </div>
      <AvatarStack people={people} total={count} max={3} />
      <Button size="sm" variant={primary ? "primary" : "soft"} onClick={onJoin} aria-label={`Join ${name}`}>
        Join
      </Button>
    </li>
  );
}
