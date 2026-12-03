import { headers } from "next/headers";
import { getConnection, listLocations, squareConfig, type SqLocation } from "@/lib/square";
import { disconnectSquare, setSquareLocation } from "@/lib/squareActions";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Icon } from "@/components/Icon";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  not_configured: "Square keys aren't set up on the server yet (see the steps below).",
  state: "That sign-in link expired. Please try Connect Square again.",
  connect_failed: "Square didn't accept the connection. Please try again.",
  bad_secret: "Square said the app secret doesn't match your app (\"Not Authorized\"). The Application ID is fine, because Square's sign-in page opened. In Square, open your app, choose Production, open OAuth and copy the Application secret (it starts with sq0csp-). In Vercel, edit SQUARE_APP_SECRET, paste it, click Save and check the row now says \"Updated just now\". Then redeploy and connect again.",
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
  const cfg = squareConfig();
  const conn = cfg.configured ? await getConnection() : null;
  let locations: SqLocation[] = [];
  let apiError: string | null = null;
  if (conn) {
    try { locations = await listLocations(); } catch (e) { apiError = e instanceof Error ? e.message : "Couldn't reach Square."; }
  }
  const host = (await headers()).get("host") ?? "portal.quickwashct.com";
  const origin = `https://${host}`;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="hidden text-2xl font-bold text-ink md:block">Integrations</h1>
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
          {conn ? <span className="chip shrink-0 bg-ok text-white">Connected</span> : cfg.configured ? (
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
    </div>
  );
}
