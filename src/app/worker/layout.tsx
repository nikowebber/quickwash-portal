import { requireUser } from "@/lib/auth";

export default async function WorkerLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return <div className="theme-mono min-h-dvh bg-canvas font-sans text-ink">{children}</div>;
}
