"use client";

import { useEffect, useRef, type CSSProperties } from "react";

const STUDIES = [
  {
    count: 317,
    unit: "experiments",
    title: "Spread it out",
    found: "The longer people had to remember something, the wider the best gap between study sessions became.",
    here: "So your revisions land on days 1, 3, 7, 14 and 30.",
    source: "Cepeda and colleagues, 2006",
    href: "https://pubmed.ncbi.nlm.nih.gov/16719566/",
  },
  {
    count: 94,
    unit: "tests",
    title: "Decide when",
    found: "People who settled when, where and how they would act reached their goals more often. The effect was medium to large.",
    here: "So every slot has one topic and a start time.",
    source: "Gollwitzer and Sheeran, 2006",
    href: "https://kops.uni-konstanz.de/entities/publication/2e749bfb-8533-437c-8203-7e788c910c5f",
  },
  {
    count: 138,
    unit: "studies",
    title: "Keep score",
    found: "Checking progress helped people reach goals, and helped more when it was written down or shared.",
    here: "So every minute is logged, and rooms let friends see you\u2019re at it.",
    source: "Harkin and colleagues, 2016",
    href: "https://eprints.whiterose.ac.uk/id/eprint/87431/",
  },
];

/** Three reviews of research and the part of StudyBuddy built on each. One tick is one experiment, test or study. */
export function Research() {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          (e.target as HTMLElement).dataset.seen = "true";
          io.unobserve(e.target);
        }
      },
      { threshold: 0.35 },
    );
    ref.current?.querySelectorAll("li").forEach((li) => io.observe(li));
    return () => io.disconnect();
  }, []);

  return (
    <ol ref={ref} className="ld-studies" data-perch data-size="112" data-size-phone="64" data-x="0.98">
      {STUDIES.map((s) => (
        <li key={s.title}>
          <div className="ld-study-count" style={{ "--n": s.count } as CSSProperties}>
            <p>
              <strong>{s.count}</strong> {s.unit}
            </p>
            <span className="ld-ticks" aria-hidden="true" />
          </div>
          <div className="ld-study-text">
            <h3>{s.title}</h3>
            <p>{s.found}</p>
            <p className="ld-study-here">{s.here}</p>
            <a href={s.href} target="_blank" rel="noreferrer">
              {s.source}
            </a>
          </div>
        </li>
      ))}
    </ol>
  );
}
