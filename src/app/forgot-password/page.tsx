import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { ForgotForm } from "./ForgotForm";

export const metadata: Metadata = { title: "Forgot password | Quickwash" };

export default function ForgotPasswordPage() {
  return (
    <AuthShell below={<Link href="/login" className="font-medium text-ink underline decoration-[var(--line)] underline-offset-4 hover:decoration-ink">Back to sign in</Link>}>
      <ForgotForm />
    </AuthShell>
  );
}
