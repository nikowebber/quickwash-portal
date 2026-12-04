import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { db } from "./db";
import { buttonEmail, emailLive, sendEmail } from "./email";

export { emailLive };

export type LinkKind = "invite" | "reset";

/** Invites last a week so a new hire has time to open it; resets last an hour. */
const LIFETIME_MS: Record<LinkKind, number> = { invite: 7 * 24 * 3600e3, reset: 3600e3 };
export const INVITE_SUBJECT = "You've been added to the Quickwash Portal";

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function siteOrigin() {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "portal.quickwashct.com";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Make a fresh one-time link. Any older unused link of the same person stops working. */
export async function createLoginLink(userId: string, kind: LinkKind) {
  const token = randomBytes(32).toString("base64url");
  await db.$transaction([
    db.loginLink.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } }),
    db.loginLink.create({ data: { userId, kind, tokenHash: hash(token), expiresAt: new Date(Date.now() + LIFETIME_MS[kind]) } }),
  ]);
  return `${await siteOrigin()}/${kind === "invite" ? "invite" : "reset"}/${token}`;
}

/** The link's person if it's still good, or why not. */
type LinkCheck =
  | { error: "invalid" | "used" | "expired" | "disabled" }
  | { error?: undefined; link: { id: string; kind: string }; user: { id: string; name: string; email: string; role: "OWNER" | "WORKER" } };

export async function checkLoginLink(token: string): Promise<LinkCheck> {
  const link = await db.loginLink.findUnique({ where: { tokenHash: hash(token) }, include: { user: true } });
  if (!link) return { error: "invalid" };
  if (link.usedAt) return { error: "used" };
  if (link.expiresAt < new Date()) return { error: "expired" };
  if (!link.user.active) return { error: "disabled" };
  return { link, user: link.user };
}

export async function consumeLoginLink(id: string) {
  // Only one tab can use it: the update fails if it was used a moment ago.
  const r = await db.loginLink.updateMany({ where: { id, usedAt: null }, data: { usedAt: new Date() } });
  return r.count === 1;
}

/** Recent links for one person (to limit "forgot password" emails). */
export const recentLinks = (userId: string, sinceMs: number) =>
  db.loginLink.count({ where: { userId, createdAt: { gte: new Date(Date.now() - sinceMs) } } });

export function inviteEmail(name: string, url: string, invitedBy: string) {
  return buttonEmail(
    [
      `Hi ${name.split(" ")[0]},`,
      `${invitedBy} added you to the Quickwash Portal. It's where you'll see your schedule, job details and customer info.`,
      "Tap the button below to create your password. Then sign in any time with this email address.",
    ],
    { label: "Create my password", url },
    "This link works once and expires in 7 days. If it expires, ask for a new one.",
  );
}

export function resetEmail(name: string, url: string) {
  return buttonEmail(
    [`Hi ${name.split(" ")[0]},`, "Someone asked to reset your Quickwash Portal password. Tap below to choose a new one."],
    { label: "Choose a new password", url },
    "This link works once and expires in 1 hour. If you didn't ask for this, you can ignore this email; your password stays the same.",
  );
}

/** Email an invite (or a reset for someone who already has a password). Returns the link either way. */
export async function sendAccessLink(user: { id: string; name: string; email: string; passwordSetAt: Date | null }, invitedBy: string) {
  const kind: LinkKind = user.passwordSetAt ? "reset" : "invite";
  const url = await createLoginLink(user.id, kind);
  let emailed = false;
  let emailError: string | null = null;
  if (emailLive()) {
    const { text, html } = kind === "invite" ? inviteEmail(user.name, url, invitedBy) : resetEmail(user.name, url);
    const r = await sendEmail(user.email, kind === "invite" ? INVITE_SUBJECT : "Reset your Quickwash Portal password", text, html);
    emailed = r.ok;
    if (!r.ok) emailError = r.error;
  }
  return { url, kind, emailed, emailError };
}
