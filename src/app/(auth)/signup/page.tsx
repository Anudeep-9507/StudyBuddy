import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "../AuthCard";
import { SignupForm } from "./SignupForm";

export const metadata: Metadata = { title: "Sign up" };

export default function SignupPage() {
  return (
    <AuthCard
      title="Sign up"
      lead="Create your account and start studying with Buddy."
      footer={
        <>
          Already have an account?{" "}
          <Link className="sb-link" href="/login">
            Login
          </Link>
        </>
      }
    >
      <SignupForm />
    </AuthCard>
  );
}
