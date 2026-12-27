"use client";

import { DemoDot } from "@/components/rooms/DemoDot";
import { Icon } from "@/components/ui";
import { ago, CHEERS, news, type NewsItem } from "@/lib/rooms/lively";
import type { Cheer, StudyRoom } from "@/lib/rooms/types";

const LINES = 6;
/** Half of the lines are kept for real people, who would be lost between the simulated ones. */
function latest(all: NewsItem[]): NewsItem[] {
  const real = all.filter((n) => !n.demo);
  const demo = all.filter((n) => n.demo);
  const kept = real.slice(0, Math.max(LINES / 2, LINES - demo.length));
  return [...kept, ...demo.slice(0, LINES - kept.length)].sort((a, b) => b.id - a.id);
}

/** What just happened in the room, each with the one answer that fits. */
export function RoomNews({ room, viewerId, now, busy, onCheer }: { room: StudyRoom; viewerId: string; now: number | null; busy: boolean; onCheer: (kind: Cheer, to: string) => void }) {
  const items = now === null ? [] : latest(news(room, viewerId, now, LINES, LINES));
  return (
    <section className="rm-card rm-news" aria-label="In the room">
      <h2 className="rm-card-title rm-sm">In the room</h2>
      {items.length === 0 ? (
        <p className="rm-mate-empty">Quiet so far. When someone sits down, starts or finishes, you{"\u2019"}ll see it here.</p>
      ) : (
        <ul>
          {items.map((n) => (
            <li key={n.id}>
              <Icon name={n.icon} size={16} className="rm-muted" />
              <p>
                {n.demo && <DemoDot id={n.demo} />}
                {n.text} <span className="rm-news-time">{ago(n.at, now!)}</span>
              </p>
              {n.reply && (
                <button type="button" className="rm-reply" disabled={busy} onClick={() => onCheer(n.reply!.kind, n.reply!.to)}>
                  <Icon name={CHEERS[n.reply.kind].icon} size={14} />
                  {n.reply.label}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
