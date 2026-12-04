import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { checkLoginLink } from "@/lib/loginLinks";
import { SetPasswordForm } from "./SetPasswordForm";

/** Shared by /invite/[token] and /reset/[token]. */
export async function LinkPage({ token, kind }: { token: string; kind: "invite" | "reset" }) {
  const r = await checkLoginLink(token);
  if (r.error) {
    const msg = {
      invalid: "This link isn't valid.",
      expired: "This link has expired.",
      used: "This link has already been used or replaced by a newer one.",
      disabled: "This login has been turned off.",
    }[r.error];
    return (
      <AuthShell below={<Link href="/login" className="font-medium text-ink underline underline-offset-4">Go to sign in</Link>}>
        <div className="card w-full max-w-[380px] space-y-3 bg-white p-6 sm:p-8">
          <h1 className="text-xl font-semibold tracking-tight">{msg}</h1>
          <p className="text-sm text-muted">
            {r.error === "disabled" ? "Ask the owner if you need access." : kind === "invite" ? "Ask the owner to send you a new invite. If you already set your password, just sign in." : <>You can <Link href="/forgot-password" className="text-ink underline underline-offset-4">ask for a new reset link</Link>.</>}
          </p>
        </div>
      </AuthShell>
    );
  }
  const first = r.user.name.split(" ")[0];
  const invite = r.link.kind === "invite";
  return (
    <AuthShell>
      <SetPasswordForm
        token={token}
        email={r.user.email}
        title={invite ? `Welcome, ${first}` : "Choose a new password"}
        intro={invite ? "Create your password to finish setting up your Quickwash Portal login." : `Pick a new password for ${r.user.email}.`}
        button={invite ? "Create password and sign in" : "Save and sign in"}
      />
    </AuthShell>
  );
}
