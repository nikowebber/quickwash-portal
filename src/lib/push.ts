import "server-only";
import { sendNotification, setVapidDetails, WebPushError } from "web-push";
import { db } from "./db";

/**
 * Web push for the owner and crew (the portal added to their home screen).
 * Needs VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in Vercel. Without them nothing is sent.
 */
export function pushConfig() {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim() || "";
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() || "";
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:info@quickwashct.com";
  return { configured: Boolean(publicKey && privateKey), publicKey, privateKey, subject };
}

let ready = false;
function init() {
  const c = pushConfig();
  if (!c.configured) return false;
  if (!ready) {
    setVapidDetails(c.subject.includes(":") ? c.subject : `mailto:${c.subject}`, c.publicKey, c.privateKey);
    ready = true;
  }
  return true;
}

export type PushMessage = { title: string; body: string; url?: string; tag?: string };

/** Send one alert to every device of each user. Dead devices are cleaned up. Never throws. */
export async function pushToUsers(userIds: string[], msg: PushMessage) {
  if (!userIds.length || !init()) return 0;
  const subs = await db.pushSubscription.findMany({ where: { userId: { in: [...new Set(userIds)] } } });
  const payload = JSON.stringify({ ...msg, url: msg.url ?? "/" });
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 12, urgency: "high" });
        sent++;
        await db.pushSubscription.update({ where: { id: s.id }, data: { lastUsedAt: new Date() } }).catch(() => {});
      } catch (e) {
        const code = e instanceof WebPushError ? e.statusCode : 0;
        if (code === 404 || code === 410) await db.pushSubscription.delete({ where: { id: s.id } }).catch(() => {});
        else console.error("push failed", code, e instanceof Error ? e.message : e);
      }
    }),
  );
  return sent;
}
