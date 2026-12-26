import type { Metadata } from "next";
import { Suspense } from "react";
import { LegalNote } from "@/components/legal/LegalNote";
import { AuthCard } from "../AuthCard";
import { AuthLead, AuthLink, nextFrom } from "../NextParam";
import { SignupForm } from "./SignupForm";

export const metadata: Metadata = { title: "Sign up" };

export default function SignupPage({ searchParams }: PageProps<"/signup">) {
  return (
    <AuthCard
      title="Sign up"
      lead={
        <AuthLead query={searchParams} invited="You&rsquo;re invited to a study room. Create your account to see it.">
          Create your account and start studying with Buddy.
        </AuthLead>
      }
      footer={
        <>
          Already have an account?{" "}
          <AuthLink href="/login" query={searchParams}>
            Login
          </AuthLink>
        </>
      }
      note={<LegalNote action="signing up" />}
    >
      <Suspense fallback={<SignupForm />}>
        <SignupWithNext searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function SignupWithNext({ searchParams }: Pick<PageProps<"/signup">, "searchParams">) {
  return <SignupForm next={await nextFrom(searchParams)} />;
}
