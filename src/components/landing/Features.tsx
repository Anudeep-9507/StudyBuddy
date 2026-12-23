import { Icon } from "@/components/ui";
import { cx } from "@/lib/cx";

const TESTS = [
  { name: "Biology unit 3", when: "12 Jan", result: "86%" },
  { name: "Maths mock", when: "19 Jan", result: "91%" },
  { name: "History essay", when: "2 Feb", result: null },
];
/** A month with a topic studied on the 5th, so its revisions fall 1, 3, 7 and 14 days later. */
const STUDIED = 5;
const REVISED = [6, 8, 12, 19];

/** The rest of the app: six small working pictures of the real thing, each with its name and one line. */
export function Features() {
  return (
    <ul className="ld-features" data-perch data-size="84" data-size-phone="64" data-x="0.98">
      <li className="ld-feature is-exam">
        <div className="ld-art" aria-hidden="true">
          <p>
            <strong>42</strong> days to finals
          </p>
          <div className="ld-exam-line">
            <i />
            <b />
            <span>
              <Icon name="trophy" size={16} />
            </span>
          </div>
        </div>
        <h3>Exam countdown</h3>
        <p>The days left, on a line that moves with you.</p>
      </li>

      <li className="ld-feature is-tests">
        <div className="ld-art" aria-hidden="true">
          {TESTS.map((t) => (
            <p key={t.name}>
              <i className={cx(t.result && "is-taken")}>{t.result && <Icon name="check" size={12} />}</i>
              <span>{t.name}</span>
              <time>{t.when}</time>
              <strong>{t.result ?? "Soon"}</strong>
            </p>
          ))}
        </div>
        <h3>Test tracker</h3>
        <p>Every test, its date and how it went.</p>
      </li>

      <li className="ld-feature is-notes">
        <div className="ld-art" aria-hidden="true">
          <div className="ld-paper">
            <p>Respiration</p>
            <p>glucose + oxygen</p>
            <p>= energy, always!</p>
          </div>
        </div>
        <h3>Topic notes</h3>
        <p>One note per topic, there when you revise it.</p>
      </li>

      <li className="ld-feature is-break">
        <div className="ld-art" aria-hidden="true">
          <Icon name="coffee" size={40} />
          <strong>05:00</strong>
          <span>+5 min</span>
        </div>
        <h3>Real breaks</h3>
        <p>The clock stops, and a bell brings you back.</p>
      </li>

      <li className="ld-feature is-bell">
        <div className="ld-art" aria-hidden="true">
          <div className="ld-nudge">
            <span>
              <Icon name="bell" size={20} />
            </span>
            <p>
              <strong>Integrals starts in 5 min</strong>
              Maths, 30 minutes
            </p>
          </div>
        </div>
        <h3>Reminders</h3>
        <p>A nudge before each slot, while StudyBuddy is open.</p>
      </li>

      <li className="ld-feature is-month">
        <div className="ld-art" aria-hidden="true">
          {Array.from({ length: 28 }, (_, i) => (
            <i key={i} className={cx(i + 1 === STUDIED && "is-studied", REVISED.includes(i + 1) && "is-due")}>
              {i + 1}
            </i>
          ))}
        </div>
        <h3>Calendar</h3>
        <p>Every revision has its day. See the whole month at a glance.</p>
      </li>
    </ul>
  );
}
