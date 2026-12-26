import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { isRoomInvite, withNext } from "@/lib/auth/paths";

/** The part of the address that says where to go after logging in. It arrives at request time, after the static shell. */
type Query = Promise<Record<string, string | string[] | undefined>>;

export async function nextFrom(query: Query): Promise<string | undefined> {
  const { next } = await query;
  return typeof next === "string" ? next : undefined;
}

/** The link between login and sign-up. It takes `next` along, so an invite isn't lost on the way. */
export function AuthLink({ href, query, children }: { href: string; query: Query; children: ReactNode }) {
  // Not a link until the address is known: a quick click would leave the invite behind.
  return (
    <Suspense fallback={<span className="sb-link">{children}</span>}>
      <Resolved query={query}>
        {(next) => (
          <Link className="sb-link" href={withNext(href, next)}>
            {children}
          </Link>
        )}
      </Resolved>
    </Suspense>
  );
}

/** The line under the title. Someone who opened a room invite is told that it is waiting for them. */
export function AuthLead({ query, invited, children }: { query: Query; invited: string; children: ReactNode }) {
  return (
    <Suspense fallback={children}>
      <Resolved query={query}>{(next) => (isRoomInvite(next) ? invited : children)}</Resolved>
    </Suspense>
  );
}

async function Resolved({ query, children }: { query: Query; children: (next: string | undefined) => ReactNode }) {
  return children(await nextFrom(query));
}
