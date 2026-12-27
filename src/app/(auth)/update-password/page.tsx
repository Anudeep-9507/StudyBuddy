import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthCard } from "../AuthCard";
import { UpdatePasswordForm } from "./UpdatePasswordForm";

export const metadata: Metadata = { title: "Pick a new password" };

/** Reached from the reset email. The link's token comes along and is checked when the new password is saved. */
export default function UpdatePasswordPage({ searchParams }: PageProps<"/update-password">) {
  return (
    <AuthCard
      title="Pick a new password"
      lead="You'll use it the next time you log in."
      footer={
        <>
          Link not working?{" "}
          <Link className="sb-link" href="/forgot-password">
            Get a new one
          </Link>
        </>
      }
    >
      {/* No fallback form: without the token, a password sent early would fail. */}
      <Suspense fallback={null}>
        <UpdateWithParams searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function UpdateWithParams({ searchParams }: Pick<PageProps<"/update-password">, "searchParams">) {
  const { token_hash } = await searchParams;
  return <UpdatePasswordForm tokenHash={typeof token_hash === "string" ? token_hash : undefined} />;
}
