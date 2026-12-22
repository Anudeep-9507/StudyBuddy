/** The streak pill's small flame. It flickers gently, and holds still when the student prefers less motion. */
export function StreakFlame() {
  return (
    <svg className="sb-flame" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        className="sb-flame-outer"
        d="M12.4 1.8c.5 3.3-1 5.1-2.7 7C8 10.6 6 12.5 6 15.7A6.2 6.2 0 0 0 12.2 22a6.2 6.2 0 0 0 6.3-6.3c0-2.6-1.2-4.7-2.5-6.3-.3 1.5-.9 2.5-1.9 3.2.4-4.3-.3-8.2-1.7-10.8Z"
      />
      <path
        className="sb-flame-inner"
        d="M12.3 12.6c.1 1.7-.7 2.4-1.5 3.2-.6.6-1.1 1.2-1.1 2.2a2.6 2.6 0 0 0 5.2 0c0-2.1-1.3-3.9-2.6-5.4Z"
      />
    </svg>
  );
}
