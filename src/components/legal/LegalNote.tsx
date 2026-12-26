import Link from "next/link";

/** The line under the login and signup forms. Google, once it is switched on, can create an account from either screen, so both show it. */
export function LegalNote({ action }: { action: string }) {
  return (
    <p className="sb-auth-legal">
      By {action}, you agree to the{" "}
      <Link className="sb-link" href="/terms">
        Terms of Service
      </Link>{" "}
      and confirm you&rsquo;ve read the{" "}
      <Link className="sb-link" href="/privacy">
        Privacy Policy
      </Link>
      .
    </p>
  );
}
