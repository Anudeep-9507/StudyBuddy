import "server-only";

/**
 * Reads started together with the session check instead of after it, which saves a round trip. Without a valid
 * session its redirect to login wins over whatever the reads ran into.
 */
export async function alongside<V, T>(viewer: Promise<V>, reads: Promise<T>): Promise<[V, T]> {
  await Promise.allSettled([viewer, reads]);
  return [await viewer, await reads];
}

type Result<T> = { data: T; error: { message: string } | null };

/** Supabase returns at most this many rows per request. */
const PAGE = 1000;

/**
 * The data of a read, or a thrown error. Screens must not render a failed read as an empty account: the error
 * reaches (app)/error.tsx, which offers a retry.
 */
export function must<T>(res: Result<T>): T {
  if (res.error) throw new Error(`Could not load your study data: ${res.error.message}`);
  return res.data;
}

/** Every row of a read that can pass the 1000-row limit. The query needs a stable order (end it with the id). */
export async function selectAll<T>(query: (from: number, to: number) => PromiseLike<Result<T[] | null>>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const page = must(await query(rows.length, rows.length + PAGE - 1)) ?? [];
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}
