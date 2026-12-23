"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { cx } from "@/lib/cx";
import { SoundToggle } from "./SoundToggle";

/** The menu floats over the opening; once that has gone by it narrows and attaches to the top of the window. */
export function LandingNav() {
  const [docked, setDocked] = useState(false);
  useEffect(() => {
    const hero = document.getElementById("top");
    if (!hero) return;
    // The opening is "past" once its last tenth is all that shows.
    const io = new IntersectionObserver(([e]) => setDocked(!e.isIntersecting), { rootMargin: "-10% 0px 0px 0px" });
    io.observe(hero);
    return () => io.disconnect();
  }, []);

  return (
    <header className={cx("ld-nav", docked && "is-docked")}>
      <a className="sb-brand" href="#top">
        <Image src="/brand/studybuddy-icon.png" alt="" width={32} height={32} priority />
        StudyBuddy
      </a>
      <nav aria-label="On this page">
        <a href="#syllabus">How it works</a>
        <a href="#research">Research</a>
        <a href="#rooms">Rooms</a>
        <a href="#questions">Questions</a>
      </nav>
      <div className="ld-nav-end">
        <SoundToggle />
        <Link className="ld-signin" href="/sign-in">
          Sign in
        </Link>
        <Link className="sb-btn sb-btn-primary sb-btn-md" href="/sign-up">
          Start day one
        </Link>
      </div>
    </header>
  );
}
