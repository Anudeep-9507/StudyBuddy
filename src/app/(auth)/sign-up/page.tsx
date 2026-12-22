import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "../AuthCard";
import { SignUpForm } from "./SignUpForm";

export const metadata: Metadata = { title: "Create your account" };

export default function SignUpPage() {
  return (
    <AuthCard
      title="Start studying with Buddy"
      lead="Track your syllabus, revise on time and keep a steady streak."
      footer={
        <>
          Already have an account?{" "}
          <Link className="sb-link" href="/sign-in">
            Sign in
          </Link>
        </>
      }
    >
      <SignUpForm />
    </AuthCard>
  );
}
