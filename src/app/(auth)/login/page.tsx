import type { Metadata } from "next";
import { Suspense } from "react";
import { LegalNote } from "@/components/legal/LegalNote";
import { AuthCard } from "../AuthCard";
import { AuthLead, AuthLink, nextFrom } from "../NextParam";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Login" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthCard
      title="Login"
      lead={
        <AuthLead query={searchParams} invited="You&rsquo;re invited to a study room. Login to see it.">
          Welcome back. Pick up where you left off.
        </AuthLead>
      }
      footer={
        <>
          New here?{" "}
          <AuthLink href="/signup" query={searchParams}>
            Sign up
          </AuthLink>
        </>
      }
      note={<LegalNote action="continuing" />}
    >
      {/* The form is in the static shell; the query (where to go next, link errors) arrives at request time. */}
      <Suspense fallback={<LoginForm />}>
        <LoginWithParams searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function LoginWithParams({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const params = await searchParams;
  const next = await nextFrom(searchParams);
  const error = typeof params.error === "string" ? params.error : undefined;
  return <LoginForm next={next} error={error} />;
}
