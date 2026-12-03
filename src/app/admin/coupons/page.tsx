import { format } from "date-fns";
import { db } from "@/lib/db";
import { fmtDate, money, toLocal } from "@/lib/format";
import { ConfirmButton } from "@/components/ConfirmButton";
import { EditCard, Field, FlagRow, InfoRow, Toggle } from "@/components/EditCard";
import { deleteCoupon, saveCoupon } from "../actions";

export const dynamic = "force-dynamic";

type C = { id: string; code: string; name: string; mode: string; value: number; active: boolean; expiresAt: Date | null; maxUses: number | null; uses: number };

export default async function CouponsPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const { new: isNew } = await searchParams;
  const coupons = await db.coupon.findMany({ orderBy: { createdAt: "desc" } });
  const now = new Date();
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <h1 className="px-1 text-2xl font-bold text-ink">Coupons</h1>
      <p className="px-1 text-sm text-muted">Apply a coupon on a job under Line Items, then Apply adjustment.</p>
      {(isNew || !coupons.length) && (
        <EditCard title="New coupon" action={saveCoupon} startOpen={Boolean(isNew)} view={<p className="text-sm text-muted">No coupons yet. Tap the pencil to add one.</p>} form={<CouponFields />} />
      )}
      {coupons.map((c) => {
        const expired = c.expiresAt && c.expiresAt < now;
        const used = c.maxUses != null && c.uses >= c.maxUses;
        return (
          <EditCard
            key={c.id}
            title={<span className="flex items-center gap-2">{c.code}<span className={`chip ${c.active && !expired && !used ? "bg-ok text-white" : "bg-muted text-white"}`}>{expired ? "Expired" : used ? "Used up" : c.active ? "Active" : "Inactive"}</span></span>}
            action={saveCoupon}
            view={<>
              <InfoRow label="Name">{c.name}</InfoRow>
              <InfoRow label="Takes off">{c.mode === "percent" ? `${c.value / 100}%` : money(c.value)}</InfoRow>
              <InfoRow label="Expires">{c.expiresAt ? fmtDate(c.expiresAt, "MMM d, yyyy") : "Never"}</InfoRow>
              <InfoRow label="Redemptions">{`${c.uses}${c.maxUses != null ? ` of ${c.maxUses}` : ""}`}</InfoRow>
              <FlagRow label="Active" on={c.active} />
              <form action={deleteCoupon} className="pt-2"><input type="hidden" name="id" value={c.id} /><ConfirmButton message={`Delete coupon ${c.code}?`} className="btn-text text-rose-600">Delete</ConfirmButton></form>
            </>}
            form={<CouponFields c={c} />}
          />
        );
      })}
    </div>
  );
}

function CouponFields({ c }: { c?: C }) {
  return (
    <>
      {c && <input type="hidden" name="id" value={c.id} />}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Code"><input name="code" required defaultValue={c?.code} className="uppercase" placeholder="SPRING20" /></Field>
        <Field label="Name"><input name="name" defaultValue={c?.name} placeholder="Spring special" /></Field>
        <Field label="Amount"><input name="value" inputMode="decimal" required defaultValue={c ? String(c.value / 100) : ""} /></Field>
        <Field label="In"><select name="mode" defaultValue={c?.mode ?? "fixed"}><option value="fixed">Dollars ($)</option><option value="percent">Percent (%)</option></select></Field>
        <Field label="Expires (optional)"><input name="expiresAt" type="date" defaultValue={c?.expiresAt ? format(toLocal(c.expiresAt), "yyyy-MM-dd") : ""} /></Field>
        <Field label="Max uses (optional)"><input name="maxUses" type="number" min={1} defaultValue={c?.maxUses ?? ""} /></Field>
      </div>
      <Toggle name="active" label="Active" defaultChecked={c?.active ?? true} />
    </>
  );
}
