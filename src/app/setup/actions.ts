"use server";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { startSession } from "@/lib/auth";
import { seedCatalog } from "@/lib/catalog";
import { getSettings } from "@/lib/settings";

export async function createFirstAdmin(_: string | null, fd: FormData) {
  if (await db.user.count({ where: { role: "OWNER" } })) redirect("/login");
  const name = String(fd.get("name") ?? "").trim();
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  if (!name || !email.includes("@")) return "Enter your name and email.";
  if (password.length < 8) return "Use a password with at least 8 characters.";
  await getSettings();
  await seedCatalog(db);
  const user = await db.user.create({ data: { name, email, passwordHash: await bcrypt.hash(password, 10), passwordSetAt: new Date(), role: "OWNER", color: "#EECC60" } });
  await startSession({ uid: user.id, role: "OWNER", name: user.name });
  redirect("/admin");
}
