"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { chargeCard } from "@/lib/squareActions";

type Card = { attach: (sel: string) => Promise<void>; tokenize: () => Promise<{ status: string; token?: string; errors?: { message: string }[] }>; destroy: () => Promise<void> };
declare global { interface Window { Square?: { payments: (appId: string, locationId: string) => { card: () => Promise<Card> } } } }

function loadSdk(src: string) {
  return new Promise<void>((resolve, reject) => {
    if (window.Square) return resolve();
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
    const s = existing ?? Object.assign(document.createElement("script"), { src, async: true });
    s.addEventListener("load", () => resolve());
    s.addEventListener("error", () => reject(new Error("Couldn't load Square")));
    if (!existing) document.head.appendChild(s);
  });
}

/** Urable's "Payment Form": type or tap a card in, charge it through Square, optionally save it on file. */
export function SquareCardForm({ appId, locationId, sdkUrl, jobId, defaultAmount }: { appId: string; locationId: string; sdkUrl: string; jobId: string; defaultAmount: number }) {
  const card = useRef<Card | null>(null);
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await loadSdk(sdkUrl);
        const c = await window.Square!.payments(appId, locationId).card();
        if (cancelled) return void c.destroy();
        await c.attach("#sq-card");
        card.current = c;
        setReady(true);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't load the card form.");
      }
    })();
    return () => { cancelled = true; card.current?.destroy(); card.current = null; };
  }, [appId, locationId, sdkUrl]);

  async function pay(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!card.current) return;
    const fd = new FormData(e.currentTarget);
    const amount = Math.round(parseFloat(String(fd.get("amount") || "0").replace(/[$,]/g, "")) * 100);
    setBusy(true); setError(null); setDone(null);
    try {
      const t = await card.current.tokenize();
      if (t.status !== "OK" || !t.token) throw new Error(t.errors?.map((x) => x.message).join(" ") || "Check the card details.");
      const r = await chargeCard({ jobId, sourceId: t.token, amount, title: String(fd.get("title") || ""), saveCard: fd.get("saveCard") === "on" });
      if (r.error) throw new Error(r.error);
      setDone(r.warning ?? (r.status === "paid" ? "Payment approved." : `Payment ${r.status}.`));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={pay} className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="label">Amount<input name="amount" inputMode="decimal" defaultValue={defaultAmount ? (defaultAmount / 100).toFixed(2) : ""} required className="input mt-1" /></label>
        <label className="label">Title<input name="title" placeholder="Payment" className="input mt-1 normal-case" /></label>
      </div>
      <div id="sq-card" className="min-h-[90px]" />
      {!ready && !error && <p className="text-sm text-slate-400">Loading secure card form…</p>}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="saveCard" /> Save card on file for next time</label>
      {error && <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
      {done && <p className="rounded-md bg-ok/10 px-3 py-2 text-sm font-medium text-ok">{done}</p>}
      <button disabled={!ready || busy} className="btn-primary w-full">{busy ? "Charging…" : "Charge card"}</button>
    </form>
  );
}
