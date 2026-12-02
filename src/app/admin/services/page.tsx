import Link from "next/link";
import { db } from "@/lib/db";
import { money } from "@/lib/format";
import { saveService } from "../actions";
import type { Service } from "@prisma/client";

export const dynamic = "force-dynamic";

export default async function ServicesPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const { edit } = await searchParams;
  const cats = await db.serviceCategory.findMany({ include: { services: { orderBy: { sort: "asc" } } }, orderBy: { sort: "asc" } });
  const editing = edit && edit !== "new" ? cats.flatMap((c) => c.services).find((s) => s.id === edit) : undefined;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="hidden text-2xl font-bold text-ink md:block">Products & services</h1>
        <Link href="/admin/services?edit=new" className="btn-primary">+ Service</Link>
      </div>
      {edit && (
        <section className="card p-5">
          <h2 className="mb-3 font-bold text-ink">{editing ? `Edit ${editing.name}` : "New service"}</h2>
          <ServiceForm s={editing} cats={cats} />
        </section>
      )}
      {cats.map((c) => (
        <section key={c.id} className="card overflow-hidden">
          <h2 className="bg-slate-50 px-4 py-3 font-bold text-ink">{c.name}</h2>
          {c.services.map((s) => (
            <Link key={s.id} href={`/admin/services?edit=${s.id}`} className={`block border-t border-slate-100 px-4 py-3 hover:bg-slate-50 ${s.active ? "" : "opacity-50"}`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-ink">{s.name}</span>
                <span className="chip bg-emerald-50 text-emerald-700">Sedan/SUV {money(s.priceStandard)}</span>
                {s.priceLarge != null && <span className="chip bg-emerald-50 text-emerald-700">Large SUV {money(s.priceLarge)}</span>}
                {s.durationMins > 0 && <span className="chip bg-slate-100 text-slate-600">{s.durationMins} min</span>}
                {s.bookable ? <span className="chip bg-brand/15 text-ink">Online booking</span> : <span className="chip bg-slate-100 text-slate-500">Staff only</span>}
                {!s.active && <span className="chip bg-rose-50 text-rose-600">Hidden</span>}
              </div>
              {s.description && <p className="mt-1 line-clamp-2 text-sm text-slate-500">{s.description}</p>}
            </Link>
          ))}
        </section>
      ))}
    </div>
  );
}

function ServiceForm({ s, cats }: { s?: Service; cats: { id: string; name: string }[] }) {
  return (
    <form action={saveService} className="grid gap-3 sm:grid-cols-4">
      {s && <input type="hidden" name="id" value={s.id} />}
      <div className="sm:col-span-2"><label className="label">Name</label><input name="name" defaultValue={s?.name} required className="input" /></div>
      <div className="sm:col-span-2"><label className="label">Category</label>
        <select name="categoryId" defaultValue={s?.categoryId} className="input">{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      </div>
      <div><label className="label">Price (Sedan/SUV)</label><input name="priceStandard" defaultValue={s ? (s.priceStandard / 100).toFixed(2) : ""} required className="input" /></div>
      <div><label className="label">Price (Large SUV)</label><input name="priceLarge" defaultValue={s?.priceLarge != null ? (s.priceLarge / 100).toFixed(2) : ""} placeholder="Same" className="input" /></div>
      <div><label className="label">Calendar time (min)</label><input name="durationMins" type="number" step={15} defaultValue={s?.durationMins ?? 0} className="input" /></div>
      <div className="flex flex-col justify-end gap-1 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="isPackage" defaultChecked={s?.isPackage} /> Main package</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="bookable" defaultChecked={s?.bookable ?? true} /> Bookable online</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={s?.active ?? true} /> Active</label>
      </div>
      <div className="sm:col-span-4"><label className="label">Description</label><textarea name="description" defaultValue={s?.description ?? ""} rows={3} className="input" /></div>
      <div className="flex gap-2 sm:col-span-4"><button className="btn-primary">Save</button><Link href="/admin/services" className="btn-ghost">Cancel</Link></div>
    </form>
  );
}
