import { cx } from "@/lib/cx";
import { Beads } from "./Beads";
import { Icon } from "./Icon";

/** A study group's shared commitment, one wide bead per member. Never ranks members. */
export interface GroupPulseProps {
  name: string;
  members: { name: string; kept: boolean }[];
  commitment?: string;
  className?: string;
}

export function GroupPulse({ name, members = [], commitment, className }: GroupPulseProps) {
  const kept = members.filter((m) => m.kept).length;
  return (
    <div className={cx("sb-group", className)}>
      <div className="sb-group-head">
        <span className="sb-group-name">
          <Icon name="users" size={16} />
          {name}
        </span>
        <span className="sb-group-count">
          {kept} of {members.length} kept today&rsquo;s commitment
        </span>
      </div>
      <span role="img" aria-label={members.map((m) => `${m.name}${m.kept ? " kept it" : " not yet"}`).join(", ")}>
        <Beads size="md" items={members.map((m) => ({ state: m.kept ? "done" : "empty", wide: true }))} />
      </span>
      {commitment && <p className="sb-group-commitment">{commitment}</p>}
    </div>
  );
}
