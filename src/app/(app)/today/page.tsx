import type { Metadata } from "next";
import { PerchedBuddy } from "@/components/shell/PerchedBuddy";
import { ZoneHead } from "@/components/shell/ZoneHead";
import {
  AgendaItem,
  Button,
  DayHeader,
  FocusTimer,
  GroupPulse,
  Icon,
  PartnerItem,
  RevisionItem,
  RoomPreview,
  SubjectItem,
} from "@/components/ui";
import { sampleAgenda, sampleDay, sampleGroup, sampleRevisions, sampleSubjects } from "./sample-data";

export const metadata: Metadata = { title: "Today" };

/**
 * Today: the Desk spread. Left page is the day (commitment, plan, this week); right page is the work
 * (focus slab, revision inbox, desk mates). Folds into one column below 1100px via desk.css.
 */
export default function TodayPage() {
  return (
    <main id="main" className="sb-spread">
      <div className="sb-page">
        <section className="sb-zone sb-zone-day">
          <DayHeader {...sampleDay} status="on-track" />
        </section>

        <section className="sb-zone sb-zone-agenda">
          <ZoneHead label={`Today\u2019s plan \u00b7 ${sampleAgenda.length} blocks`} link={{ href: "/planner", text: "Open planner" }} />
          <ol className="sb-list">
            {sampleAgenda.map((a) => (
              <AgendaItem key={a.time} {...a} />
            ))}
          </ol>
        </section>

        <section className="sb-zone sb-zone-progress">
          <ZoneHead label="This week" link={{ href: "/syllabus", text: "Syllabus" }} />
          <p className="sb-week">
            <strong>14h 20m</strong> over 6 days, <strong>2h more</strong> than last week. You hit your daily goal 5 times.
          </p>
          <div>
            {sampleSubjects.map((s) => (
              <SubjectItem key={s.name} {...s} />
            ))}
          </div>
          <div className="sb-insight">
            <span className="sb-insight-icon">
              <Icon name="later" size={16} />
            </span>
            <div>
              <p>
                <strong>Organic chemistry needs attention. </strong>3 chapters are studied but never revised, the oldest 9
                days ago.
              </p>
              <Button size="sm" variant="soft" icon="plus">
                Plan revision for tomorrow
              </Button>
            </div>
          </div>
        </section>
      </div>

      <div className="sb-spine" aria-hidden="true" />

      <div className="sb-page">
        <section className="sb-zone sb-zone-focus bd-perch">
          <PerchedBuddy mood="focused" />
          <FocusTimer
            status="running"
            mode="focus"
            remaining={1068}
            technique="Pomodoro 25 / 5"
            subject="Chemistry"
            topic="Aldehydes and ketones"
            segments={[
              { kind: "focus", minutes: 25, state: "current", progress: 0.29 },
              { kind: "break", minutes: 5 },
              { kind: "focus", minutes: 25 },
              { kind: "break", minutes: 5 },
            ]}
            trackLabel="Pomodoro 1 of 2, 29% done"
            breakNote="5 min break at 18:59"
          />
        </section>

        <section className="sb-zone sb-zone-revision">
          <ZoneHead label={`Revision \u00b7 ${sampleRevisions.due.length} due today`} link={{ href: "/revision", text: "Calendar" }} />
          <ul className="sb-list">
            {sampleRevisions.due.map((r) => (
              <RevisionItem key={r.topic} {...r} status="due" />
            ))}
          </ul>
          <details className="sb-disclosure sb-disclosure-danger">
            <summary>
              <Icon name="alert" size={16} />
              {sampleRevisions.overdue.length} overdue, review these first
              <Icon name="chevron" size={16} />
            </summary>
            <ul className="sb-list">
              {sampleRevisions.overdue.map((r) => (
                <RevisionItem key={r.topic} {...r} status="overdue" />
              ))}
            </ul>
          </details>
          <p className="sb-hint">{sampleRevisions.upcoming}</p>
        </section>

        <section className="sb-zone sb-zone-people">
          <ZoneHead label="Desk mates" link={{ href: "/rooms", text: "Rooms" }} />
          <GroupPulse {...sampleGroup} />
          <ul className="sb-list">
            <PartnerItem name="Riya Sharma" presence="studying" activity="Studying Organic chemistry, 1h 10m in" progress={{ done: 190, goal: 240 }} />
            <PartnerItem name="Kabir Mehta" presence="break" activity="On a 10 min break" progress={{ done: 150, goal: 240 }} />
          </ul>
          <ul className="sb-list">
            <RoomPreview
              name="JEE 2027 squad"
              privacy="private"
              phase="break"
              phaseLeft="4 min left"
              count={3}
              people={[{ name: "Riya Sharma", presence: "studying" }, { name: "Meera Iyer" }, { name: "Kabir Mehta", presence: "break" }]}
            />
            <RoomPreview
              name="JEE 2027 silent focus"
              privacy="public"
              phase="focus"
              phaseLeft="18 min left"
              count={214}
              people={[{ name: "Ananya Rao" }, { name: "Ishaan K" }, { name: "Zoya F" }]}
            />
          </ul>
        </section>
      </div>
    </main>
  );
}
