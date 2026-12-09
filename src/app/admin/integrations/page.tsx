import { headers } from "next/headers";
import Link from "next/link";
import { getConnection, listLocations, squareConfig, type SqLocation } from "@/lib/square";
import { disconnectSquare, setSquareLocation } from "@/lib/squareActions";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Icon } from "@/components/Icon";
import { TestTextForm } from "@/components/TestTextForm";
import { pushConfig } from "@/lib/push";
import { generateVAPIDKeys } from "web-push";
import { smsConfig } from "@/lib/sms";
import { emailConfig } from "@/lib/email";
import { getSettings } from "@/lib/settings";
import { db } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { calendarLinks, calendarToken } from "@/lib/calendarFeed";
import { siteOrigin } from "@/lib/loginLinks";
import { CalendarFeedCard } from "@/components/CalendarFeedCard";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  not_configured: "Square keys aren't set up on the server yet (see the steps below).",
  state: "That sign-in link expired. Please try Connect Square again.",
  connect_failed: "Square didn't accept the connection. Please try again.",
  bad_secret: "Square rejected the app secret. In your Square app (Production), open OAuth, copy the Application secret (starts with sq0csp-), paste it into SQUARE_APP_SECRET in Vercel, redeploy, then connect again.",
  bad_keys: "One of the Square keys in Vercel looks wrong (details below).",
};

function SquareMark() {
  return (
    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-black">
      <div className="flex h-8 w-8 items-center justify-center rounded-md border-[3px] border-white"><div className="h-3 w-3 rounded-sm bg-white" /></div>
    </div>
  );
}

export default async function IntegrationsPage({ searchParams }: { searchParams: Promise<{ connected?: string; error?: string; disconnected?: string; detail?: string }> }) {
  const q = await searchParams;
  const me = await requireOwner();
  const cal = calendarLinks(await siteOrigin(), await calendarToken(me.uid));
  const cfg = squareConfig();
  const conn = cfg.configured ? await getConnection() : null;
  let locations: SqLocation[] = [];
  let apiError: string | null = null;
  if (conn) {
    try { locations = await listLocations(); } catch (e) { apiError = e instanceof Error ? e.message : "Couldn't reach Square."; }
  }
  const host = (await headers()).get("host") ?? "portal.quickwashct.com";
  const push = pushConfig();
  const newKeys = push.configured ? null : generateVAPIDKeys();
  const sms = smsConfig();
  const mail = emailConfig();
  const settings = await getSettings();
  const [pushDevices, textsSent] = await Promise.all([
    db.pushSubscription.count(),
    db.textMessage.count({ where: { direction: "out", status: { not: "failed" }, createdAt: { gte: new Date(Date.now() - 30 * 864e5) } } }),
  ]);
  const code = (t: string) => <code className="break-all rounded bg-slate-100 px-1.5 py-0.5 text-ink">{t}</code>;
  const done = <span className="font-medium text-ok">Done ✓</span>;
  const origin = `https://${host}`;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="page-title">Integrations</h1>
      {q.connected && <div className="rounded-md bg-ok/10 px-4 py-3 text-sm font-medium text-ok">Square is connected.</div>}
      {q.disconnected && <div className="rounded-md bg-slate-100 px-4 py-3 text-sm text-slate-600">Square was disconnected.</div>}
      {q.error && <div className="rounded-md bg-rose-50 px-4 py-3 text-sm text-rose-700">{ERRORS[q.error] ?? q.error}{q.detail && <span className="mt-1 block text-xs">Square said: {q.detail}</span>}</div>}

      {cfg.keyProblem && <div className="rounded-md bg-rose-50 px-4 py-3 text-sm text-rose-700"><b>Check your Square keys in Vercel:</b> {cfg.keyProblem} After fixing it, redeploy.</div>}
      <section className="card overflow-hidden">
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
          <SquareMark />
          <div className="flex-1">
            <h2 className="flex items-center gap-2 text-lg font-semibold">Square {cfg.env === "sandbox" && <span className="chip bg-gold text-ink">Test mode</span>}</h2>
            <p className="text-sm text-slate-500">Send payable invoices, take cards (Apple Pay, Google Pay and Afterpay on invoices), save cards on file and refund, right from each job. No extra fee on top of Square&apos;s.</p>
          </div>
          {conn ? <span className="chip shrink-0 bg-emerald-50 text-emerald-700">Connected</span> : cfg.configured ? (
            <a href="/api/square/connect" className="btn-primary shrink-0">Connect Square</a>
          ) : <span className="chip shrink-0 bg-slate-200 text-slate-600">Needs setup</span>}
        </div>

        {conn && (
          <div className="space-y-4 border-t border-slate-100 p-5">
            {apiError && <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{apiError}</p>}
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="label">Account</dt><dd>{conn.merchantName ?? conn.merchantId}</dd></div>
              <div><dt className="label">Connected</dt><dd>{conn.connectedAt.toLocaleDateString("en-US", { timeZone: "America/New_York" })}</dd></div>
            </dl>
            {locations.length > 0 && (
              <form action={setSquareLocation} className="flex flex-wrap items-end gap-2">
                <label className="label flex-1">Payments go to location
                  <select name="locationId" defaultValue={conn.locationId ?? ""} className="input mt-1 normal-case">{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
                </label>
                <button className="btn-ghost">Save</button>
              </form>
            )}
            <div className="flex items-center gap-2 text-sm">
              <Icon name={cfg.webhookKey ? "check" : "close"} className={`h-4 w-4 ${cfg.webhookKey ? "text-ok" : "text-rose-500"}`} />
              {cfg.webhookKey ? "Auto-mark paid is on." : "Auto-mark paid is off until the webhook key is added (step 4 below). You can still tap Refresh status on a payment."}
            </div>
            <form action={disconnectSquare}>
              <ConfirmButton message="Disconnect Square? Invoices already sent still work in Square, but you won't be able to charge cards from here until you reconnect." className="btn-ghost text-rose-600">Disconnect</ConfirmButton>
            </form>
          </div>
        )}
      </section>

      {(!conn || !cfg.webhookKey) && (
        <section className="card space-y-3 p-5 text-sm">
          <h2 className="font-semibold text-ink">One-time setup</h2>
          <ol className="list-decimal space-y-3 pl-5 text-slate-600">
            <li>At <a className="text-brand underline" href="https://developer.squareup.com/apps" target="_blank">developer.squareup.com/apps</a>, open your app and go to <b>OAuth</b>. Set the Redirect URL to<br /><code className="break-all rounded bg-slate-100 px-1.5 py-0.5 text-ink">{origin}/api/square/callback</code></li>
            <li>In Vercel, under Settings, then Environment Variables, add <code className="rounded bg-slate-100 px-1">SQUARE_APP_ID</code> and <code className="rounded bg-slate-100 px-1">SQUARE_APP_SECRET</code> (the Production Application ID and Application secret), then redeploy. {cfg.configured ? <span className="font-medium text-ok">Done ✓</span> : null}</li>
            <li>Come back here and tap <b>Connect Square</b>, then sign in to Square and allow access.</li>
            <li>For auto-mark paid: in your Square app open <b>Webhooks</b> and add a subscription with URL<br /><code className="break-all rounded bg-slate-100 px-1.5 py-0.5 text-ink">{origin}/api/square/webhook</code><br />and events <i>invoice.payment_made, invoice.updated, invoice.canceled, payment.updated, refund.updated</i>. Copy its <b>Signature key</b> into Vercel as <code className="rounded bg-slate-100 px-1">SQUARE_WEBHOOK_SIGNATURE_KEY</code> and redeploy. {cfg.webhookKey ? <span className="font-medium text-ok">Done ✓</span> : null}</li>
          </ol>
        </section>
      )}

      {/* Google Calendar (private feed link) */}
      <section className="card overflow-hidden">
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-black text-white"><Icon name="calendar" className="h-7 w-7" /></div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold">Google Calendar</h2>
            <p className="text-sm text-slate-500">Every scheduled job shows up in your Google Calendar with the customer, services, vehicle, address and a link back to the job. Free, nothing to set up in Vercel. Crew add their own jobs from the bottom of their app.</p>
          </div>
          <span className="chip shrink-0 bg-emerald-50 text-emerald-700">Ready</span>
        </div>
        <div className="space-y-4 border-t border-slate-100 p-5 text-sm">
          <CalendarFeedCard {...cal} owner />
          <details className="rounded-md border border-slate-100 p-3">
            <summary className="cursor-pointer font-semibold text-ink">How it works</summary>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-slate-600">
              <li>Do this once on a computer: tap <b>Add to Google Calendar</b>, then <b>Add</b>. The Google Calendar phone app can&apos;t add calendars by link, but once it&apos;s added on a computer it shows on your phone too (if it doesn&apos;t, turn on <b>Sync</b> for &quot;Quickwash jobs&quot; in the app&apos;s settings).</li>
              <li>Google checks the link on its own schedule, usually every few hours, so a job you just booked or moved can take a while to show. iPhone / Apple Calendar checks about every hour.</li>
              <li>It&apos;s read-only: change jobs here in the portal, not in Google Calendar. Canceled jobs drop off, and jobs from the last 90 days stay on.</li>
            </ul>
          </details>
        </div>
      </section>

      {/* Push alerts */}
      <section className="card overflow-hidden">
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-black text-white"><Icon name="bell" className="h-7 w-7" /></div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold">Push alerts</h2>
            <p className="text-sm text-slate-500">Free alerts on your and your crew&apos;s phones from the Quickwash home-screen app: new bookings, jobs assigned or moved, crew on the way, payments and customer replies.</p>
          </div>
          {push.configured ? <span className="chip shrink-0 bg-emerald-50 text-emerald-700">On</span> : <span className="chip shrink-0 bg-slate-200 text-slate-600">Needs setup</span>}
        </div>
        <div className="space-y-3 border-t border-slate-100 p-5 text-sm">
          {push.configured ? (
            <p className="text-slate-600">{pushDevices} phone{pushDevices === 1 ? "" : "s"} getting alerts. Turn them on for this phone in <Link href="/admin/preferences/notifications" className="text-brand underline">Preferences › Notifications</Link>. Crew turn them on from the bottom of their app.</p>
          ) : (
            <ol className="list-decimal space-y-3 pl-5 text-slate-600">
              <li>Here&apos;s a brand-new pair of push keys made just for you (they change each time this page loads, and aren&apos;t saved anywhere until you add them):
                <div className="mt-2 space-y-1"><div className="label">VAPID_PUBLIC_KEY</div>{code(newKeys!.publicKey)}<div className="label pt-1">VAPID_PRIVATE_KEY</div>{code(newKeys!.privateKey)}</div>
              </li>
              <li>In Vercel, under Settings, then Environment Variables, add both for Production (copy each value exactly), then redeploy. Keep the private key secret.</li>
              <li>On your phone, open the portal from its home-screen icon and tap <b>Turn on alerts</b>.</li>
            </ol>
          )}
        </div>
      </section>

      {/* Customer texts */}
      <section className="card overflow-hidden">
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-black text-white"><Icon name="chat" className="h-7 w-7" /></div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold">Text messages{sms.provider ? ` (${sms.provider})` : ""}</h2>
            <p className="text-sm text-slate-500">Texts go to customers from your business number: On my way, appointment confirmations, day-before reminders, job completed and review requests. Replies show up on the customer and ping your phone.</p>
          </div>
          {sms.configured ? <span className="chip shrink-0 bg-emerald-50 text-emerald-700">Connected</span> : <span className="chip shrink-0 bg-slate-200 text-slate-600">Coming with Quo</span>}
        </div>
        <div className="space-y-4 border-t border-slate-100 p-5 text-sm">
          {sms.problem && <p className="rounded-md bg-rose-50 px-3 py-2 text-rose-700"><b>Check your texting keys in Vercel:</b> {sms.problem}</p>}
          {sms.blocked && <p className="rounded-md bg-amber-50 px-3 py-2 text-amber-800">This is a preview site, so it won&apos;t text customers.</p>}
          {sms.configured ? (
            <>
              <p className="text-slate-600">{textsSent} text{textsSent === 1 ? "" : "s"} sent in the last 30 days. Automatic texts are <b>{settings.autoTexts ? "on" : "off"}</b> (<Link href="/admin/preferences/notifications" className="text-brand underline">change</Link>). Day-before reminders go out each morning around 10 AM.</p>
              <TestTextForm defaultTo={settings.phone} />
            </>
          ) : (
            <p className="text-slate-600">Your business number is moving to Quo. Once it&apos;s there, texts will go out from it automatically. Until then, every text button opens your phone&apos;s Messages app with the text filled in, just like now.</p>
          )}
        </div>
      </section>

      {/* Email (Resend) for employee invites and password resets */}
      <section className="card overflow-hidden">
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-black text-white"><Icon name="send" className="h-7 w-7" /></div>
          <div className="flex-1">
            <h2 className="text-lg font-semibold">Email (Resend)</h2>
            <p className="text-sm text-slate-500">Emails new employees their invite link and sends &quot;Forgot password&quot; links. Free for up to 3,000 emails a month.</p>
          </div>
          {mail.configured ? <span className="chip shrink-0 bg-emerald-50 text-emerald-700">Connected</span> : <span className="chip shrink-0 bg-slate-200 text-slate-600">Needs setup</span>}
        </div>
        <div className="space-y-4 border-t border-slate-100 p-5 text-sm">
          {mail.problem && <p className="rounded-md bg-rose-50 px-3 py-2 text-rose-700"><b>Check your email key in Vercel:</b> {mail.problem}</p>}
          <p className="text-slate-600">
            {mail.configured
              ? <>Invites and reset links are emailed from {code(mail.from)}.</>
              : <>Until this is set up, an employee&apos;s page shows a <b>Copy invite link</b> button so you can send the link yourself, and &quot;Forgot password&quot; tells people to ask you for a link.</>}
          </p>
          <details className="rounded-md border border-slate-100 p-3" open={!mail.configured}>
            <summary className="cursor-pointer font-semibold text-ink">Setup steps</summary>
            <ol className="mt-3 list-decimal space-y-3 pl-5 text-slate-600">
              <li>Sign up free at <a className="text-brand underline" href="https://resend.com/signup" target="_blank">resend.com</a>.</li>
              <li>Under <b>Domains</b>, add {code("quickwashct.com")} and copy the DNS records it shows into Hostinger (DNS / Nameservers for quickwashct.com). Wait for Resend to say <b>Verified</b>.</li>
              <li>Under <b>API Keys</b>, create a key with &quot;Sending access&quot; (starts with re_).</li>
              <li>In Vercel add {code("RESEND_API_KEY")} with that key for Production. Optional: {code("EMAIL_FROM")} to change the sender (default {code("Quickwash <team@quickwashct.com>")}). Then redeploy. {mail.configured ? done : null}</li>
            </ol>
          </details>
        </div>
      </section>
    </div>
  );
}
