import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function Home() {
  const s = await getSession();
  if (!s && !(await db.user.count({ where: { role: "OWNER" } }))) redirect("/setup");
  redirect(!s ? "/login" : s.role === "OWNER" ? "/admin/calendar" : "/worker");
}
