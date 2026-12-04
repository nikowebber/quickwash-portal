"use server";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { startSession } from "@/lib/auth";
import { checkLoginLink, consumeLoginLink, emailLive, recentLinks, resetEmail, createLoginLink } from "@/lib/loginLinks";
import { sendEmail } from "@/lib/email";

/** Set a password from an invite or reset link, then sign in. */
export async function setPasswordFromLink(_: string | null, fd: FormData) {
  const token = String(fd.get("token") ?? "");
  const password = String(fd.get("password") ?? "");
  if (password.length < 8) return "Use a password with at least 8 characters.";
  if (password !== String(fd.get("confirm") ?? "")) return "The two passwords don't match.";
  const r = await checkLoginLink(token);
  if (r.error) return r.error === "expired" ? "This link has expired. Ask for a new one." : "This link has already been used. Sign in, or ask for a new one.";
  if (!(await consumeLoginLink(r.link.id))) return "This link has already been used. Sign in, or ask for a new one.";
  const user = await db.user.update({ where: { id: r.user.id }, data: { passwordHash: await bcrypt.hash(password, 10), passwordSetAt: new Date() } });
  await startSession({ uid: user.id, role: user.role, name: user.name });
  redirect(user.role === "OWNER" ? "/admin/calendar" : "/worker");
}

/** "Forgot password": always answers the same way so it doesn't reveal who has an account. */
export async function requestReset(_: { sent: boolean; error?: string } | null, fd: FormData) {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  if (!email.includes("@")) return { sent: false, error: "Enter the email you sign in with." };
  if (!emailLive()) return { sent: false, error: "Password reset emails aren't turned on yet. Ask the owner to send you a reset link from Employees." };
  const user = await db.user.findUnique({ where: { email } });
  // At most 3 reset emails per person per hour.
  if (user?.active && (await recentLinks(user.id, 3600e3)) < 3) {
    const url = await createLoginLink(user.id, "reset");
    const { text, html } = resetEmail(user.name, url);
    await sendEmail(user.email, "Reset your Quickwash Portal password", text, html);
  }
  return { sent: true };
}
