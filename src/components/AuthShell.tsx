import { Badge, Logo } from "./Logo";

/** Centered card used by sign in, invite and reset pages. */
export function AuthShell({ children, below }: { children: React.ReactNode; below?: React.ReactNode }) {
  return (
    <main className="theme-mono flex min-h-dvh flex-col items-center justify-center bg-canvas px-4 py-10 font-sans text-ink">
      <div className="mb-8 flex items-center gap-2.5">
        <Badge className="h-9 w-9" />
        <Logo className="h-6" />
      </div>
      {children}
      {below && <div className="mt-6 text-center text-sm text-muted">{below}</div>}
    </main>
  );
}

export function AuthError({ children }: { children: React.ReactNode }) {
  return <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{children}</p>;
}
