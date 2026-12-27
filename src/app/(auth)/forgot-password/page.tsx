import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthCard } from "../AuthCard";
import { FormError } from "../FormBits";
import { ForgotPasswordForm } from "./ForgotPasswordForm";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPasswordPage({ searchParams }: PageProps<"/forgot-password">) {
  return (
    <AuthCard
      title="Reset your password"
      lead="We'll email you a link to pick a new one. It may land in your spam folder."
      mood="curious"
      footer={
        <Link className="sb-link" href="/login">
          Back to login
        </Link>
      }
    >
      {/* Only the message waits for the query, so the form is never replaced under someone who is typing. */}
      <ForgotPasswordForm
        notice={
          <Suspense fallback={null}>
            <LinkError searchParams={searchParams} />
          </Suspense>
        }
      />
    </AuthCard>
  );
}

async function LinkError({ searchParams }: Pick<PageProps<"/forgot-password">, "searchParams">) {
  const { error } = await searchParams;
  return error === "link" && <FormError message="That link has expired or was already used. Send yourself a new one." />;
}
