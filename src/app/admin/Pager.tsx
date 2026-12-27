import Link from "next/link";
import { PAGE_SIZE } from "@/lib/admin/types";

/** The page number in an address, or 1. */
export const pageOf = (v: string | string[] | undefined): number => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 && n < 100_000 ? n : 1;
};

/** Previous and next for a list longer than one page. Nothing otherwise. */
export function Pager({ page, total, href }: { page: number; total: number; href: (page: number) => string }) {
  const pages = Math.ceil(total / PAGE_SIZE);
  if (pages <= 1) return null;
  return (
    <nav className="ad-pager" aria-label="Pages">
      {page > 1 && (
        <Link className="st-btn st-btn-tint st-btn-h8" href={href(page - 1)}>
          Previous
        </Link>
      )}
      <span className="st-meta">
        Page {page} of {pages}
      </span>
      {page < pages && (
        <Link className="st-btn st-btn-tint st-btn-h8" href={href(page + 1)}>
          Next
        </Link>
      )}
    </nav>
  );
}
