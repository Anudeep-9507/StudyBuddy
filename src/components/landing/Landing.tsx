import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/ui";
import { pencil } from "@/fonts/pencil";
import { DaysScene } from "./DaysScene";
import { Dusk } from "./Dusk";
import { Features } from "./Features";
import { FocusScene } from "./FocusScene";
import { Guide } from "./Guide";
import { HeroFade } from "./HeroFade";
import { LandingNav } from "./LandingNav";
import { MemoryScene } from "./MemoryScene";
import { Research } from "./Research";
import { RoomScene } from "./RoomScene";
import { SyllabusScene } from "./SyllabusScene";
import "./landing.css";

const QUESTIONS = [
  { q: "Is it only for exams?", a: "No. Buddy asks what you\u2019re working towards when you start: an exam, school or college, a new skill, a work project or simply a daily habit." },
  { q: "Do study rooms use my camera?", a: "Never. There is no camera, microphone or recording. People see your display name, your picture if you have one, whether you\u2019re focusing, your study time and your streak. You choose who sees what." },
  { q: "What if I miss a day?", a: "A streak freeze covers it, and your streak stays. You start with one, five study days in a row earn another, and you can hold three. With none left your streak starts again, but your hours, topics and revisions stay exactly where they were." },
  { q: "Can I pick my own revision days?", a: "Yes. Choose Balanced (days 1, 3, 7, 14, 30), Intensive (days 1, 2, 4, 7, 14) or type your own." },
  { q: "Can I turn Buddy off?", a: "Yes, though he\u2019ll miss you. Settings lets you quiet him or hide him." },
];

/** The signed-out home page: one study day from morning to the next, with every part there to try. */
export function Landing() {
  return (
    <div className={`ld ${pencil.variable}`} data-theme="light">
      <a className="ld-skip" href="#main">
        Skip to content
      </a>
      <LandingNav />

      <main id="main">
        <section id="top" className="ld-hero">
          <HeroFade />
        </section>

        <section id="syllabus" className="ld-scene ld-split">
          <div className="ld-say">
            <h2>Your syllabus, made manageable.</h2>
            <p>Put in your subjects, chapters and topics. Each tick makes the mountain smaller, and you always know what&rsquo;s left.</p>
          </div>
          <SyllabusScene />
        </section>

        <section id="focus" className="ld-scene ld-focus-scene">
          <div className="ld-say">
            <h2>Press start. Everything else goes quiet.</h2>
            <p>Plan the day in slots, each with one topic and one length. The timer runs them and logs every minute.</p>
          </div>
          <FocusScene />
        </section>

        <section id="memory" className="ld-scene ld-memory-scene">
          <div className="ld-say">
            <h2>A day later, two thirds of the work is gone.</h2>
            <p>That&rsquo;s memory doing its job. A short revision on the right day stops the slide, so tap the days and see.</p>
          </div>
          <MemoryScene />
        </section>

        <section id="more" className="ld-scene ld-more">
          <h2>Also on your desk</h2>
          <Features />
        </section>

        <Dusk />

        <div className="ld-night" data-theme="dark">
          <section id="rooms" className="ld-scene">
            <div className="ld-say">
              <h2>Some nights are easier together.</h2>
              <p>Take a desk in a room with your friends. One clock for everyone, a note on each desk, no camera and no microphone.</p>
            </div>
            <RoomScene />
          </section>
          <section id="days" className="ld-scene ld-days">
            <DaysScene />
          </section>
        </div>

        <Dusk rising />

        <section id="start" className="ld-start">
          <div className="ld-start-in">
            <span className="ld-start-perch" data-perch data-size="168" data-size-phone="128" data-x="0.5" data-x-phone="0" />
            <h2>Tomorrow can be day one. So can today.</h2>
            <p>Seven quick questions, and your plan is ready.</p>
            <Link className="sb-btn sb-btn-primary ld-btn ld-ask is-blue" href="/signup">
              Start today
            </Link>
          </div>
        </section>

        <section id="research" className="ld-scene ld-research">
          <div className="ld-say">
            <h2>Built on methods that have been tested.</h2>
            <p>Three large reviews of other people&rsquo;s research, and what each one changed here. They tested the methods, not StudyBuddy itself.</p>
          </div>
          <Research />
        </section>

        <section id="questions" className="ld-scene ld-questions">
          <div className="ld-questions-head">
            <h2>Good questions</h2>
            <span className="ld-questions-perch" data-perch data-size="150" data-size-phone="72" data-x="0" data-x-phone="1" />
          </div>
          <div>
            {QUESTIONS.map((q) => (
              <details key={q.q}>
                <summary>
                  {q.q}
                  <Icon name="plus" size={20} />
                </summary>
                <p>{q.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="ld-foot">
        <a className="sb-brand" href="#top">
          <Image src="/brand/studybuddy-icon.png" alt="" width={32} height={32} />
          StudyBuddy
        </a>
        <p>&copy; 2026 StudyBuddy. All rights reserved.</p>
        <nav aria-label="Account and legal">
          <Link href="/login">Login</Link>
          <Link href="/signup">Start today</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </nav>
      </footer>
      <Guide />
    </div>
  );
}
