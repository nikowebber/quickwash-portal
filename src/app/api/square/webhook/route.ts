import { after, NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { syncPayment, verifyWebhook } from "@/lib/square";
import { isSettled } from "@/lib/jobs";
import { onPaymentReceived } from "@/lib/notify";

/**
 * Square calls this when an invoice is paid, a card payment changes or a refund goes through,
 * so payments mark themselves paid without anyone touching the job.
 * Subscribe to: invoice.payment_made, invoice.updated, invoice.canceled, payment.updated, refund.updated.
 */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  const url = process.env.SQUARE_WEBHOOK_URL ?? `https://${req.headers.get("host")}/api/square/webhook`;
  if (!verifyWebhook(url, raw, req.headers.get("x-square-hmacsha256-signature"))) {
    return NextResponse.json({ error: "bad signature" }, { status: 401 });
  }
  const event = JSON.parse(raw) as { type?: string; data?: { object?: Record<string, { id?: string; payment_id?: string; order_id?: string }> } };
  const obj = event.data?.object ?? {};
  const where =
    obj.invoice?.id ? { squareInvoiceId: obj.invoice.id } :
    obj.refund?.payment_id ? { squarePaymentId: obj.refund.payment_id } :
    obj.payment?.id ? { OR: [{ squarePaymentId: obj.payment.id }, ...(obj.payment.order_id ? [{ squareOrderId: obj.payment.order_id }] : [])] } :
    null;
  if (where) {
    const rows = await db.payment.findMany({ where });
    for (const row of rows) {
      try {
        const updated = await syncPayment(row);
        // Ping the owner the moment a customer pays an invoice (or a card payment clears).
        if (!isSettled(row) && isSettled(updated)) after(() => onPaymentReceived(row.id));
        revalidatePath(`/admin/jobs/${row.jobId}`);
      } catch (e) {
        console.error("Square webhook sync failed", event.type, e);
        return NextResponse.json({ error: "sync failed" }, { status: 500 }); // Square retries
      }
    }
  }
  return NextResponse.json({ ok: true });
}
