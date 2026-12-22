import type { Metadata } from "next";
import { AuthCard } from "../AuthCard";
import { UpdatePasswordForm } from "./UpdatePasswordForm";

export const metadata: Metadata = { title: "Pick a new password" };

/** Reached from the reset email, which signs the student in first (proxy.ts requires a session here). */
export default function UpdatePasswordPage() {
  return (
    <AuthCard title="Pick a new password" lead="You'll use it the next time you sign in.">
      <UpdatePasswordForm />
    </AuthCard>
  );
}
