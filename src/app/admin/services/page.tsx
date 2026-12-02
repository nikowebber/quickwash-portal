import Link from "next/link";
import { db } from "@/lib/db";
import { money } from "@/lib/format";
import { Icon } from "@/components/Icon";
import { deleteCategory, deleteService, duplicateService, moveItem, saveCategory, saveService } from "../actions";
import type { Service } from "@prisma/client";

export const dynamic = "force-dynamic";

function Move({ id, kind, first, last }: { id: string; kind: "category" | "service"; first: boolean; last: boolean }) {
  const btn = "rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-brand disabled:opacity-25 disabled:hover:bg-transparent";
  return (
    <div className="flex shrink-0 flex-col">
      <form action={moveItem}><input type="hidden" name="id" value={id} /><input type="hidden" name="kind" value={kind} /><input type="hidden" name="dir" value="up" />
        <button disabled={first} className={btn} aria-label="Move up"><Icon name="chevron" className="h-4 w-4 -rotate-90" /></button></form>
      <form action={moveItem}><input type="hidden" name="id" value={id} /><input type="hidden" name="kind" value={kind} /><input type="hidden" name="dir" value="down" />
        <button disabled={last} className={btn} aria-label="Move down"><Icon name="chevron" className="h-4 w-4 rotate-90" /></button></form>
    </div>
  );
}

export default async function ServicesPage({ searchParams }: { searchParams: Promise<{ edit?: string; cat?: string }> }) {
  const { edit, cat } = await searchParams;
  const cats = await db.serviceCategory.findMany({ include: { services: { orderBy: [{ sort: "asc" }, { name: "asc" }] } }, orderBy: [{ sort: "asc" }, { name: "asc" }] });
  const editing = edit && edit !== "new" ? cats.flatMap((c) => c.services).find((s) => s.id === edit) : undefined;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="hidden text-2xl font-bold text-ink md:block">Products / Services</h1>
          <p className="text-sm text-slate-500">Packages, add-ons and fees. Changes show up right away in new jobs and on your booking page.</p>
        </div>
        <Link href="/admin/services?edit=new" className="btn-primary shrink-0"><Icon name="plus" className="h-4 w-4" /> Service</Link>
      </div>

      {edit && (
        <section className="card p-5 ring-2 ring-brand/40">
          <h2 className="mb-3 font-bold text-ink">{editing ? `Edit ${editing.name}` : "New service"}</h2>
          <ServiceForm s={editing} cats={cats} defaultCat={cat} />
        </section>
      )}

      {cats.map((c, ci) => (
        <section key={c.id} className="card overflow-hidden">
          <div className="flex items-center gap-2 bg-slate-50 px-3 py-2">
            <Move id={c.id} kind="category" first={ci === 0} last={ci === cats.length - 1} />
            <details className="group flex-1">
              <summary className="flex cursor-pointer list-none items-center gap-2">
                <span className="font-bold text-ink">{c.name}</span>
                <span className="text-xs text-slate-400">{c.services.length}</span>
                <Icon name="edit" className="h-3.5 w-3.5 text-slate-400 group-open:hidden" />
              </summary>
              <div className="mt-2 flex flex-wrap items-center gap-2 pb-1">
                <form action={saveCategory} className="flex gap-2">
                  <input type="hidden" name="id" value={c.id} />
                  <input name="name" defaultValue={c.name} className="input h-9 w-48" aria-label="Category name" />
                  <button className="btn-primary h-9">Rename</button>
                </form>
                {c.services.length === 0 ? (
                  <form action={deleteCategory}><input type="hidden" name="id" value={c.id} /><button className="btn-ghost h-9 text-rose-600"><Icon name="trash" className="h-4 w-4" /> Delete</button></form>
                ) : <span className="text-xs text-slate-400">Move or delete its services to delete this category.</span>}
              </div>
            </details>
            <Link href={`/admin/services?edit=new&cat=${c.id}`} className="flex shrink-0 items-center gap-1 text-sm font-semibold uppercase text-brand"><Icon name="plus" className="h-4 w-4" /> Add</Link>
          </div>
          {c.services.map((s, si) => (
            <div key={s.id} className={`flex items-center gap-2 border-t border-slate-100 px-3 py-2.5 ${s.active ? "" : "opacity-50"} ${editing?.id === s.id ? "bg-brand/5" : ""}`}>
              <Move id={s.id} kind="service" first={si === 0} last={si === c.services.length - 1} />
              <Link href={`/admin/services?edit=${s.id}`} className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-semibold text-ink">{s.name}</span>
                  {s.isPackage && <span className="chip bg-brand/15 text-brand">Package</span>}
                  {!s.active && <span className="chip bg-rose-50 text-rose-600">Hidden</span>}
                  {s.active && !s.bookable && <span className="chip bg-slate-100 text-slate-500">Staff only</span>}
                </div>
                {s.description && <p className="mt-0.5 line-clamp-1 text-sm text-slate-500">{s.description}</p>}
              </Link>
              <div className="shrink-0 text-right text-sm">
                <div className="font-semibold text-ink">{money(s.priceStandard)}</div>
                {s.priceLarge != null && <div className="text-xs text-slate-500">Large {money(s.priceLarge)}</div>}
                {s.durationMins > 0 && <div className="text-xs text-slate-400">{s.durationMins} min</div>}
              </div>
              <Icon name="chevron" className="h-4 w-4 shrink-0 text-slate-300" />
            </div>
          ))}
          {c.services.length === 0 && <p className="border-t border-slate-100 px-4 py-3 text-sm text-slate-400">No services yet.</p>}
        </section>
      ))}

      <section className="card p-4">
        <form action={saveCategory} className="flex flex-wrap items-end gap-2">
          <div className="flex-1"><label className="label">New category</label><input name="name" required placeholder="e.g. Ceramic coatings" className="input" /></div>
          <button className="btn-primary"><Icon name="plus" className="h-4 w-4" /> Add category</button>
        </form>
      </section>
    </div>
  );
}

function ServiceForm({ s, cats, defaultCat }: { s?: Service; cats: { id: string; name: string }[]; defaultCat?: string }) {
  return (
    <div className="space-y-3">
      <form action={saveService} className="grid gap-3 sm:grid-cols-4">
        {s && <input type="hidden" name="id" value={s.id} />}
        <div className="sm:col-span-2"><label className="label">Name</label><input name="name" defaultValue={s?.name} required className="input" /></div>
        <div className="sm:col-span-2"><label className="label">Category</label>
          <select name="categoryId" defaultValue={s?.categoryId ?? defaultCat} className="input">{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        </div>
        <div><label className="label">Price (Sedan/SUV)</label><input name="priceStandard" inputMode="decimal" defaultValue={s ? (s.priceStandard / 100).toFixed(2) : ""} required className="input" /></div>
        <div><label className="label">Price (Large SUV)</label><input name="priceLarge" inputMode="decimal" defaultValue={s?.priceLarge != null ? (s.priceLarge / 100).toFixed(2) : ""} placeholder="Same" className="input" /></div>
        <div><label className="label">Calendar time (min)</label><input name="durationMins" type="number" step={15} defaultValue={s?.durationMins ?? 0} className="input" /></div>
        <div className="flex flex-col justify-end gap-1 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" name="isPackage" defaultChecked={s?.isPackage} /> Main package</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="bookable" defaultChecked={s?.bookable ?? true} /> Bookable online</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={s?.active ?? true} /> Active</label>
        </div>
        <div className="sm:col-span-4"><label className="label">Description</label><textarea name="description" defaultValue={s?.description ?? ""} rows={3} className="input" /></div>
        <div className="flex gap-2 sm:col-span-4"><button className="btn-primary">Save</button><Link href="/admin/services" className="btn-ghost">Cancel</Link></div>
      </form>
      {s && (
        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
          <form action={duplicateService}><input type="hidden" name="id" value={s.id} /><button className="btn-ghost">Duplicate</button></form>
          <form action={deleteService}><input type="hidden" name="id" value={s.id} /><button className="btn-ghost text-rose-600"><Icon name="trash" className="h-4 w-4" /> Delete</button></form>
          <p className="self-center text-xs text-slate-400">Services used on past jobs are hidden instead of deleted, so old invoices stay correct.</p>
        </div>
      )}
    </div>
  );
}
