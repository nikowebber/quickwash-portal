import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { SetupForm } from "./SetupForm";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  if (await db.user.count({ where: { role: "OWNER" } })) redirect("/login");
  return <SetupForm />;
}
