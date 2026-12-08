"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "./auth";
import { db } from "./db";
import { pushToUsers } from "./push";

type Sub = { endpoint: string; keys?: { p256dh?: string; auth?: string } };

/** This phone said yes to alerts: remember it for the signed-in person. */
export async function savePushSubscription(sub: Sub, device?: string) {
  const s = await requireUser();
  if (!sub?.endpoint?.startsWith("https://") || !sub.keys?.p256dh || !sub.keys.auth) return { ok: false };
  await db.pushSubscription.upsert({
    where: { endpoint: sub.endpoint },
    update: { userId: s.uid, p256dh: sub.keys.p256dh, auth: sub.keys.auth, device: device?.slice(0, 120) },
    create: { userId: s.uid, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, device: device?.slice(0, 120) },
  });
  revalidatePath("/admin/preferences/notifications");
  return { ok: true };
}

export async function removePushSubscription(endpoint: string) {
  const s = await requireUser();
  await db.pushSubscription.deleteMany({ where: { endpoint, userId: s.uid } });
  revalidatePath("/admin/preferences/notifications");
  return { ok: true };
}

export async function sendTestPush() {
  const s = await requireUser();
  const n = await pushToUsers([s.uid], { title: "Quickwash alerts are on", body: "You'll get alerts like this on this phone.", url: s.role === "OWNER" ? "/admin" : "/worker", tag: "test" });
  return { sent: n };
}

const PREFS = ["pushBookings", "pushSchedule", "pushPayments", "pushCrew", "pushTexts", "pushConfirms"] as const;

export async function savePushPrefs(fd: FormData) {
  const s = await requireUser();
  const data = Object.fromEntries(PREFS.filter((k) => fd.has(`has_${k}`)).map((k) => [k, fd.get(k) === "on"]));
  await db.user.update({ where: { id: s.uid }, data });
  revalidatePath("/admin/preferences/notifications");
  revalidatePath("/worker");
}
