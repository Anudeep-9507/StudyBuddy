import type { AdminStudentRow } from "@/lib/admin/types";

/** Only what is out of the ordinary about an account. Most have none. */
export function StudentChips({ student: s }: { student: Pick<AdminStudentRow, "suspended" | "confirmed" | "admin"> }) {
  return (
    <>
      {s.admin && <span className="ad-chip">Admin</span>}
      {s.suspended && <span className="ad-chip is-danger">Suspended</span>}
      {!s.confirmed && <span className="ad-chip is-warm">Email not confirmed</span>}
    </>
  );
}
