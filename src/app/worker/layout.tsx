import { requireUser } from "@/lib/auth";

export default async function WorkerLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return <div className="min-h-dvh bg-[#0a1124] text-slate-100">{children}</div>;
}
