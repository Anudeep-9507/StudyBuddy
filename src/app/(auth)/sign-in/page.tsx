import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthCard } from "../AuthCard";
import { SignInForm } from "./SignInForm";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <AuthCard
      title="Welcome back"
      lead="Sign in to pick up where you left off."
      footer={
        <>
          New here?{" "}
          <Link className="sb-link" href="/sign-up">
            Create an account
          </Link>
        </>
      }
    >
      {/* The form is in the static shell; the query (where to go next, link errors) arrives at request time. */}
      <Suspense fallback={<SignInForm />}>
        <SignInWithParams searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function SignInWithParams({ searchParams }: { searchParams: PageProps<"/sign-in">["searchParams"] }) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  const error = typeof params.error === "string" ? params.error : undefined;
  return <SignInForm next={next} error={error} />;
}
