import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { money } from "@/lib/format";
import { ConfirmButton } from "@/components/ConfirmButton";
import { DetailHeader } from "@/components/DetailHeader";
import { EditCard, Field, FlagRow, InfoRow, Toggle } from "@/components/EditCard";
import { Icon } from "@/components/Icon";
import { deleteService, duplicateService, saveServiceInfo, uploadServicePhoto } from "../../actions";

export const dynamic = "force-dynamic";

export default async function ServicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ cat?: string }> }) {
  const { id } = await params;
  const { cat } = await searchParams;
  const isNew = id === "new";
  const [s, cats, mains] = await Promise.all([
    isNew ? null : db.service.findUnique({ where: { id }, include: { category: true } }),
    db.serviceCategory.findMany({ orderBy: [{ sort: "asc" }, { name: "asc" }] }),
    db.service.findMany({ where: { isPackage: true, NOT: { id } }, select: { id: true, name: true, active: true }, orderBy: [{ category: { sort: "asc" } }, { sort: "asc" }] }),
  ]);
  if (!isNew && !s) notFound();
  const hasPhoto = s ? Boolean(await db.service.count({ where: { id: s.id, photo: { not: null } } })) : false;

  const form = (
    <>
      {s && <input type="hidden" name="id" value={s.id} />}
      <Field label="Category"><select name="categoryId" defaultValue={s?.categoryId ?? cat ?? cats[0]?.id}>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      <Field label="Name"><input name="name" defaultValue={s?.name} required /></Field>
      <Field label="Description"><textarea name="description" rows={6} defaultValue={s?.description ?? ""} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Price: Sedan/SUV ($)"><input name="priceStandard" inputMode="decimal" required defaultValue={s ? (s.priceStandard / 100).toFixed(2) : ""} /></Field>
        <Field label="Price: Large SUV ($)"><input name="priceLarge" inputMode="decimal" placeholder="Same" defaultValue={s?.priceLarge != null ? (s.priceLarge / 100).toFixed(2) : ""} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Calendar time (minutes)"><input name="durationMins" type="number" step={15} defaultValue={s?.durationMins ?? 0} /></Field>
        <Field label="Commission rate (%)"><input name="commissionRate" type="number" min={0} max={100} defaultValue={s?.commissionRate ?? 0} /></Field>
      </div>
      <Field label="Job type"><select name="jobType" defaultValue={s?.jobType ?? "field"}><option value="field">In field (mobile)</option><option value="shop">In shop</option></select></Field>
      <Toggle name="isPackage" label="Main package" hint="Packages show first on the booking page" defaultChecked={s?.isPackage} />
      {mains.length > 0 && (
        <div className="py-1.5">
          <div className="text-[15px]">Only with</div>
          <div className="mt-1 space-y-1">
            {mains.filter((m) => m.active || s?.requiresIds.includes(m.id)).map((m) => (
              <label key={m.id} className="flex cursor-pointer items-center gap-2 text-[15px]"><input type="checkbox" name="requiresIds" value={m.id} defaultChecked={s?.requiresIds.includes(m.id)} /> {m.name}</label>
            ))}
          </div>
        </div>
      )}
      <Toggle name="bookable" label="Online booking" hint="Customers can pick it on your booking page" defaultChecked={s?.bookable ?? true} />
      <Toggle name="showPhoto" label="Display the photo within the line item" defaultChecked={s?.showPhoto} />
      <Toggle name="active" label="Active" hint="Turn off to hide it everywhere" defaultChecked={s?.active ?? true} />
    </>
  );

  return (
    <div>
      <DetailHeader
        title={s?.name ?? "New Product/Service"}
        back={s ? `/admin/services?open=${s.categoryId}` : "/admin/services"}
        actions={s && (
          <details className="relative">
            <summary className="list-none rounded-full p-2 hover:bg-slate-100" aria-label="More"><svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor"><circle cx="12" cy="5" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="12" cy="19" r="2" /></svg></summary>
            <div className="absolute right-0 top-11 z-50 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white text-ink shadow-xl">
              <form action={duplicateService}><input type="hidden" name="id" value={s.id} /><button className="flex w-full items-center gap-3 border-b border-slate-100 px-4 py-3 text-left hover:bg-slate-50"><Icon name="copy" className="h-5 w-5 text-slate-500" /> Duplicate</button></form>
              <form action={deleteService}><input type="hidden" name="id" value={s.id} />
                <ConfirmButton message="Delete this service? If past jobs use it, it's hidden instead so old invoices stay correct." className="flex w-full items-center gap-3 px-4 py-3 text-left text-rose-600 hover:bg-rose-50"><Icon name="trash" className="h-5 w-5" /> Delete</ConfirmButton></form>
            </div>
          </details>
        )}
      />
      <div className="mx-auto max-w-3xl space-y-3">
        {s && (
          <section className="card overflow-hidden">
            {hasPhoto ? <img src={`/api/media/service/${s.id}?v=${Date.now()}`} alt="" className="aspect-[16/9] w-full object-cover" /> : (
              <div className="flex aspect-[16/7] w-full items-center justify-center bg-slate-100 text-slate-300"><Icon name="image" className="h-16 w-16" /></div>
            )}
            <form action={uploadServicePhoto} className="flex flex-wrap items-center gap-2 px-4 py-3">
              <input type="hidden" name="id" value={s.id} />
              <input type="file" name="photo" accept="image/*" required className="min-w-0 flex-1 text-sm file:mr-3 file:rounded file:border-0 file:bg-brand/10 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-brand" />
              <button className="btn-ghost">Upload photo</button>
              {hasPhoto && <button name="remove" value="1" className="btn-text text-rose-600">Remove</button>}
            </form>
          </section>
        )}

        <EditCard
          title="Info"
          action={saveServiceInfo}
          startOpen={isNew}
          view={s && (
            <>
              <InfoRow label="Type">Service</InfoRow>
              <InfoRow label="Category">{s.category.name}</InfoRow>
              <InfoRow label="Name">{s.name}</InfoRow>
              <InfoRow label="Description">{s.description}</InfoRow>
              <div className="border-b border-slate-100 py-2.5">
                <div className="text-[13px] text-muted">Prices</div>
                <div className="mt-1 flex justify-between text-[15px]"><span>Sedan/SUV</span><b>{money(s.priceStandard)}</b></div>
                {s.priceLarge != null && <div className="flex justify-between text-[15px]"><span>Large SUV</span><b>{money(s.priceLarge)}</b></div>}
              </div>
              <InfoRow label="Calendar time">{s.durationMins ? `${s.durationMins} minutes` : ""}</InfoRow>
              <InfoRow label="Job type">{s.jobType === "shop" ? "In shop" : "In field"}</InfoRow>
              <InfoRow label="Commission rate">{s.commissionRate ? `${s.commissionRate}%` : ""}</InfoRow>
              <FlagRow label="Main package" on={s.isPackage} />
              {!s.isPackage && <InfoRow label="Only with">{mains.filter((m) => s.requiresIds.includes(m.id)).map((m) => m.name).join(", ") || "Any"}</InfoRow>}
              <FlagRow label="Online booking" on={s.bookable} />
              <FlagRow label="Display the photo within the line item" on={s.showPhoto} />
              <FlagRow label="Active" on={s.active} />
            </>
          )}
          form={form}
        />
      </div>
    </div>
  );
}
