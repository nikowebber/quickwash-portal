"use server";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { endSession, startSession } from "@/lib/auth";

export async function login(_: string | null, fd: FormData) {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const user = await db.user.findUnique({ where: { email } });
  if (!user || !user.active || !(await bcrypt.compare(String(fd.get("password") ?? ""), user.passwordHash)))
    return "That email and password don't match.";
  await startSession({ uid: user.id, role: user.role, name: user.name });
  redirect(user.role === "OWNER" ? "/admin/calendar" : "/worker");
}

export async function logout() {
  await endSession();
  redirect("/login");
}
