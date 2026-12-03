import Link from "next/link";
import { db } from "@/lib/db";
import { money } from "@/lib/format";
import { Icon } from "@/components/Icon";
import { TagBadges } from "@/components/Tags";
import { deleteCategory, moveItem, saveCategory, toggleServiceFlag } from "../actions";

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

export default async function ServicesPage({ searchParams }: { searchParams: Promise<{ open?: string; newcat?: string }> }) {
  const { open, newcat } = await searchParams;
  const cats = await db.serviceCategory.findMany({
    include: { services: { orderBy: [{ sort: "asc" }, { name: "asc" }], include: { tags: true } } },
    orderBy: [{ sort: "asc" }, { name: "asc" }],
  });
  const withPhoto = new Set((await db.service.findMany({ where: { photo: { not: null } }, select: { id: true } })).map((s) => s.id));

  return (
    <div className="mx-auto max-w-4xl space-y-3">
      <div className="flex items-center gap-2 pt-1">
        <h1 className="page-title mr-auto">Products & services</h1>
        <Link href="/admin/services/new" className="btn-ghost"><Icon name="plus" className="h-4 w-4" /> Service</Link>
      </div>
      <div className="card overflow-hidden">
        {cats.map((c, ci) => (
          <details key={c.id} open={open === c.id || cats.length === 1 || undefined} className="group border-t border-slate-200 first:border-t-0">
            <summary className="flex cursor-pointer list-none items-center gap-3 px-3 py-2.5 hover:bg-slate-50">
              <Icon name="chevron" className="h-5 w-5 shrink-0 text-brand transition group-open:rotate-90" />
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-400"><Icon name="image" className="h-4 w-4" /></div>
              <span className="flex-1 truncate text-[15px] font-semibold">{c.name} <span className="ml-1 rounded-full bg-slate-100 px-2 text-xs font-medium text-muted">{c.services.length}</span></span>
              <Move id={c.id} kind="category" first={ci === 0} last={ci === cats.length - 1} />
            </summary>
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50 px-4 py-2">
              <form action={saveCategory} className="flex flex-1 gap-2">
                <input type="hidden" name="id" value={c.id} />
                <input name="name" defaultValue={c.name} className="input h-9 min-w-0 flex-1 py-1" aria-label="Category name" />
                <button className="btn-ghost h-9">Rename</button>
              </form>
              <Link href={`/admin/services/new?cat=${c.id}`} className="btn-text"><Icon name="plus" className="h-4 w-4" /> Add to category</Link>
              {c.services.length === 0 && <form action={deleteCategory}><input type="hidden" name="id" value={c.id} /><button className="btn-text text-rose-600">Delete</button></form>}
            </div>
            <div className="hidden border-t border-slate-100 bg-slate-50 px-4 py-2 text-sm text-muted sm:grid sm:grid-cols-[1fr_110px]"><span>Product/Service</span><span className="text-right">Online booking</span></div>
            {c.services.map((s, si) => (
              <div key={s.id} className={`flex items-start gap-2 border-t border-slate-100 px-3 py-3 ${s.active ? "" : "opacity-50"}`}>
                <Move id={s.id} kind="service" first={si === 0} last={si === c.services.length - 1} />
                {withPhoto.has(s.id) && <img src={`/api/media/service/${s.id}`} alt="" className="h-14 w-14 shrink-0 rounded object-cover" />}
                <Link href={`/admin/services/${s.id}`} className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[15px] font-medium text-ink">{s.name}{!s.active && <span className="chip bg-rose-50 text-rose-700">Hidden</span>}</div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <span className="rounded-full border border-ok/60 bg-ok/10 px-2.5 py-0.5 text-sm text-[#1a9a50]">{s.priceLarge != null ? "Sedan/SUV " : ""}<b>{money(s.priceStandard)}</b></span>
                    {s.priceLarge != null && <span className="rounded-full border border-ok/60 bg-ok/10 px-2.5 py-0.5 text-sm text-[#1a9a50]">Large SUV <b>{money(s.priceLarge)}</b></span>}
                    {s.durationMins > 0 && <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-sm text-muted">{s.durationMins} min</span>}
                  </div>
                  {s.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{s.description}</p>}
                  {s.tags.length > 0 && <div className="mt-1"><TagBadges tags={s.tags} small /></div>}
                </Link>
                <form action={toggleServiceFlag} className="flex shrink-0 flex-col items-end gap-1 pt-1">
                  <input type="hidden" name="id" value={s.id} /><input type="hidden" name="flag" value="bookable" />
                  <button className="switch" role="switch" aria-checked={s.bookable} aria-label={`Online booking for ${s.name}`}>
                    <span className="sr-only">{s.bookable ? "On" : "Off"}</span>
                  </button>
                  <span className="text-[11px] text-muted sm:hidden">Online</span>
                </form>
                <Link href={`/admin/services/${s.id}`} aria-label={`Open ${s.name}`} className="self-center"><Icon name="chevron" className="h-5 w-5 text-slate-400" /></Link>
              </div>
            ))}
          </details>
        ))}
      </div>

      <section className="card p-4" id="newcat">
        <form action={saveCategory} className="flex flex-wrap items-end gap-2">
          <label className="field flex-1"><span>New category</span><input name="name" required placeholder="e.g. Ceramic coatings" autoFocus={Boolean(newcat)} /></label>
          <button className="btn-primary h-[46px]"><Icon name="plus" className="h-4 w-4" /> Add category</button>
        </form>
      </section>
    </div>
  );
}
