"use client";

import { useEffect, useRef } from "react";

/** The sky between two parts of the page. The sun sets, or rises, as it scrolls past. */
export function Dusk({ rising = false }: { rising?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const p = (window.innerHeight - r.top) / (window.innerHeight + r.height);
      el.style.setProperty("--p", Math.min(1, Math.max(0, p)).toFixed(3));
    };
    const later = () => {
      raf ||= requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", later, { passive: true });
    window.addEventListener("resize", later);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", later);
      window.removeEventListener("resize", later);
    };
  }, []);
  return (
    <div ref={ref} className={rising ? "ld-sky is-dawn" : "ld-sky"} aria-hidden="true">
      <i className="ld-sun" />
    </div>
  );
}
