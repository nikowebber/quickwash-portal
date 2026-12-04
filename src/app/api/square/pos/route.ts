import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { money } from "@/lib/format";
import { linkedPaymentData, paymentsForOrder } from "@/lib/square";
import { readPosState } from "@/lib/squarePos";

/**
 * The Square app sends the phone back here after a sale started from a job's
 * "Pay with Square > Square app". We look the sale up in Square and attach it to that job.
 * iPhone: ?data={json}. Android: com.squareup.pos.* query params.
 * Register this URL in the Square Developer Console under Point of Sale API > Web callback URLs.
 */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  let txn: string | undefined, stateToken: string | undefined, error: string | undefined;
  const data = q.get("data");
  if (data) {
    try {
      const d = JSON.parse(data) as { transaction_id?: string; status?: string; error_code?: string; state?: string };
      txn = d.transaction_id; stateToken = d.state; error = d.status === "ok" ? undefined : d.error_code ?? "error";
    } catch { error = "bad_response"; }
  } else {
    txn = q.get("com.squareup.pos.SERVER_TRANSACTION_ID") ?? undefined;
    stateToken = q.get("com.squareup.pos.REQUEST_METADATA") ?? undefined;
    error = q.get("com.squareup.pos.ERROR_CODE") ?? undefined;
  }

  const state = await readPosState(stateToken);
  if (!state) return page(req, null, "This Square sale couldn't be matched to a job (the link expired). Use \"Link Square sale to job\" on the job instead.");
  const jobUrl = `/admin/jobs/${state.jobId}?tab=payments`;

  if (error || !txn) {
    const canceled = /cancel/i.test(error ?? "");
    const text =
      canceled ? "The sale was canceled in the Square app. Nothing was charged." :
      !error ? "Square saved this sale offline. Once your phone is back online, use \"Link Square sale to job\" to attach it." :
      `The Square app said: ${error.replace(/^com\.squareup\.pos\.ERROR_/, "").replace(/_/g, " ").toLowerCase()}.`;
    return page(req, jobUrl, text, canceled ? undefined : text);
  }

  try {
    const payments = await paymentsForOrder(txn);
    let total = 0;
    for (const p of payments) {
      const exists = await db.payment.findUnique({ where: { squarePaymentId: p.id } });
      if (exists) { total += exists.amount + exists.tip; continue; }
      const row = linkedPaymentData(p);
      await db.payment.create({ data: { jobId: state.jobId, method: "square_app", title: state.title ?? null, ...row, squareOrderId: row.squareOrderId ?? txn } });
      total += row.amount + row.tip;
    }
    revalidatePath(`/admin/jobs/${state.jobId}`);
    if (!payments.length) return page(req, jobUrl, "The Square app finished, but Square didn't return a payment. Use \"Link Square sale to job\" to attach it.");
    return page(req, jobUrl, `${money(total)} paid with Square and added to the job.`, undefined, true);
  } catch (e) {
    console.error("Square app callback failed", e);
    return page(req, jobUrl, "Paid in Square, but the portal couldn't read the sale. Use \"Link Square sale to job\" to attach it.");
  }
}

async function page(req: NextRequest, jobUrl: string | null, text: string, err?: string, ok = false) {
  // Logged in here? Go straight back to the job, like Urable.
  if (jobUrl && (await getSession())?.role === "OWNER") {
    const u = new URL(jobUrl, req.url);
    if (ok) u.searchParams.set("sqok", text);
    else u.searchParams.set("sqerr", err ?? text);
    return NextResponse.redirect(u);
  }
  // Otherwise (e.g. the iPhone opened Safari instead of the home-screen app) show a small confirmation.
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Quickwash</title></head>
<body style="font-family:system-ui,sans-serif;max-width:420px;margin:15vh auto;padding:0 20px;text-align:center;color:#111">
<div style="font-size:40px">${ok ? "✓" : "!"}</div><p style="font-size:18px">${esc(text)}</p>
${jobUrl ? `<p><a href="${esc(jobUrl)}" style="display:inline-block;background:#111;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none">Back to the job</a></p>` : ""}
<p style="color:#666;font-size:14px">You can close this tab and go back to the Quickwash app.</p></body></html>`;
  return new NextResponse(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}
