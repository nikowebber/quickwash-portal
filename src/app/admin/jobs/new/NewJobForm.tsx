"use client";
import { useMemo, useState } from "react";
import type { Customer, Service, ServiceCategory, Vehicle } from "@prisma/client";
import { createJob } from "../../actions";
import { money } from "@/lib/format";
import { AddressInput } from "@/components/AddressInput";
import { ChecklistEditor } from "@/components/ChecklistEditor";
import type { ChecklistLine } from "@/lib/checklist";
import { allowedWith } from "@/lib/addons";

type C = Customer & { vehicles: Vehicle[] };
type S = Service & { category: ServiceCategory };

type Item = { key: string; serviceId?: string; name: string; price: string; edited?: boolean; pkg?: boolean };
type Adj = { key: string; type: "comp" | "discount" | "fee"; compById?: string; name: string; value: string; mode: "fixed" | "percent"; note: string };
const dollars = (c: number) => (c / 100).toFixed(2);
const toC = (v: string) => Math.round(parseFloat(v.replace(/[$,]/g, "")) * 100) || 0;
let seq = 0;
const nextKey = () => `k${++seq}`;

export function NewJobForm({ customers, services, workers, initialCustomer, initialDate, initialTime, meId, checklist, checklistRequired }: { customers: C[]; services: S[]; workers: { id: string; name: string }[]; initialCustomer?: string; initialDate?: string; initialTime?: string; meId?: string; checklist: ChecklistLine[]; checklistRequired: boolean }) {
  const [customerId, setCustomerId] = useState(initialCustomer ?? "");
  const [search, setSearch] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [newSize, setNewSize] = useState("STANDARD");
  const [items, setItems] = useState<Item[]>([]);
  const [adjs, setAdjs] = useState<Adj[]>([]);
  const [menu, setMenu] = useState(false);
  const [adjOpen, setAdjOpen] = useState(false);
  const blank = (): Adj => ({ key: "", type: "comp", compById: meId ?? workers[0]?.id, name: "", value: "", mode: "fixed", note: "" });
  const [draft, setDraft] = useState<Adj>(blank);
  const upd = (patch: Partial<Adj>) => setDraft((d) => ({ ...d, ...patch }));
  const customer = customers.find((c) => c.id === customerId);
  const vehicle = customer?.vehicles.find((v) => v.id === vehicleId);
  const large = vehicle ? vehicle.size === "LARGE" : newSize === "LARGE";
  const matches = useMemo(
    () => (search ? customers.filter((c) => `${c.name} ${c.phone ?? ""} ${c.email ?? ""}`.toLowerCase().includes(search.toLowerCase())).slice(0, 8) : []),
    [search, customers],
  );
  const priceOf = (s: S, lg = large) => (lg && s.priceLarge != null ? s.priceLarge : s.priceStandard);
  const packages = services.filter((s) => s.isPackage);
  const picked = items.map((x) => x.serviceId).filter((x): x is string => Boolean(x));
  const extras = services.filter((s) => !s.isPackage && allowedWith(s, picked));
  const extraCats = [...new Map(extras.map((s) => [s.category.id, s.category])).values()];
  const subtotal = items.reduce((t, i) => t + toC(i.price), 0);
  const adjAmount = (a: Adj) => { const v = a.mode === "percent" ? Math.round((subtotal * (parseFloat(a.value) || 0)) / 100) : toC(a.value); return a.type === "fee" ? v : -v; };
  const total = Math.max(0, subtotal + adjs.reduce((t, a) => t + adjAmount(a), 0));
  const firstName = (id?: string) => workers.find((w) => w.id === id)?.name.split(" ")[0] ?? "";
  const adjName = (a: Adj) => (a.type === "comp" ? `COMP - ${firstName(a.compById)}` : a.name || (a.type === "fee" ? "Fee" : "Discount"));
  // Removing a main service also removes the add-ons locked to it.
  const prune = (xs: Item[]) => {
    const ids = xs.map((x) => x.serviceId).filter((x): x is string => Boolean(x));
    return xs.filter((x) => { const s = services.find((y) => y.id === x.serviceId); return !s || allowedWith(s, ids); });
  };
  const togglePkg = (s: S) => setItems((xs) => (xs.some((x) => x.serviceId === s.id) ? prune(xs.filter((x) => x.serviceId !== s.id)) : [...xs, { key: nextKey(), serviceId: s.id, name: s.name, price: dollars(priceOf(s)), pkg: true }]));
  const setPrice = (key: string, price: string) => setItems((xs) => xs.map((x) => (x.key === key ? { ...x, price, edited: true } : x)));
  // Re-price untouched items when the vehicle size changes.
  const repriced = (lg: boolean) => setItems((xs) => xs.map((x) => { const s = services.find((y) => y.id === x.serviceId); return s && !x.edited ? { ...x, price: dollars(priceOf(s, lg)) } : x; }));

  return (
    <form action={createJob} className="space-y-4">
      <fieldset className="card space-y-3 p-5">
        <legend className="sr-only">Customer</legend>
        <h2 className="font-bold text-ink">Customer</h2>
        {customer ? (
          <div className="flex items-center justify-between rounded-md bg-slate-50 p-3">
            <div>
              <div className="font-semibold">{customer.name}</div>
              <div className="text-sm text-slate-500">{[customer.phone, customer.address].filter(Boolean).join(" · ")}</div>
            </div>
            <button type="button" className="text-sm text-brand" onClick={() => { setCustomerId(""); setVehicleId(""); }}>Change</button>
            <input type="hidden" name="customerId" value={customer.id} />
          </div>
        ) : (
          <>
            <input className="input" placeholder="Search existing customers by name, phone or email" value={search} onChange={(e) => setSearch(e.target.value)} />
            {matches.length > 0 && (
              <ul className="divide-y rounded-md ring-1 ring-slate-200">
                {matches.map((c) => (
                  <li key={c.id}>
                    <button type="button" className="w-full px-3 py-2 text-left hover:bg-slate-50" onClick={() => { setCustomerId(c.id); setVehicleId(c.vehicles[0]?.id ?? ""); setSearch(""); }}>
                      <span className="font-medium">{c.name}</span> <span className="text-sm text-slate-500">{c.phone}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs uppercase tracking-wide text-slate-400">or add a new customer</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <input name="newName" className="input" placeholder="Full name" required={!customerId} />
              <input name="newPhone" className="input" placeholder="Phone" />
              <input name="newEmail" type="email" className="input" placeholder="Email" />
              <AddressInput name="newAddress" placeholder="Address" />
            </div>
          </>
        )}
      </fieldset>

      <fieldset className="card space-y-3 p-5">
        <h2 className="font-bold text-ink">Vehicle</h2>
        {customer && customer.vehicles.length > 0 && (
          <select name="vehicleId" className="input" value={vehicleId} onChange={(e) => { setVehicleId(e.target.value); repriced(customer.vehicles.find((v) => v.id === e.target.value)?.size === "LARGE"); }}>
            {customer.vehicles.map((v) => (
              <option key={v.id} value={v.id}>{[v.year, v.make, v.model, v.color].filter(Boolean).join(" ")} {v.size === "LARGE" ? "(Large SUV)" : ""}</option>
            ))}
            <option value="">+ Add another vehicle</option>
          </select>
        )}
        {!vehicle && (
          <div className="grid gap-3 sm:grid-cols-5">
            <input name="vYear" className="input" placeholder="Year" />
            <input name="vMake" className="input" placeholder="Make" />
            <input name="vModel" className="input" placeholder="Model" />
            <input name="vColor" className="input" placeholder="Color" />
            <select name="vSize" className="input" value={newSize} onChange={(e) => { setNewSize(e.target.value); repriced(e.target.value === "LARGE"); }}>
              <option value="STANDARD">Sedan/SUV</option>
              <option value="LARGE">Large SUV</option>
            </select>
          </div>
        )}
      </fieldset>

      <fieldset className="card space-y-4 p-5">
        <h2 className="font-bold text-ink">Line items</h2>
        <input type="hidden" name="items" value={JSON.stringify(items.map(({ serviceId, name, price }) => ({ serviceId, name, price: toC(price) })))} />
        <input type="hidden" name="adjustments" value={JSON.stringify(adjs.map((a) => ({ type: a.type, compById: a.compById, name: a.name, value: a.value, mode: a.mode, note: a.note })))} />
        <div>
          <div className="label">Package</div>
          <div className="grid gap-2 sm:grid-cols-3">
            {packages.map((s) => {
              const on = items.some((x) => x.serviceId === s.id);
              return (
                <button type="button" key={s.id} onClick={() => togglePkg(s)} className={`flex items-center justify-between rounded-md px-3 py-2.5 text-left text-sm ring-1 ${on ? "bg-brand/10 font-semibold ring-brand" : "ring-slate-200 hover:bg-slate-50"}`}>
                  <span>{s.name}</span><span className="text-muted">{money(priceOf(s))}</span>
                </button>
              );
            })}
          </div>
        </div>

        {items.length > 0 && (
          <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
            <div className="grid grid-cols-[1fr_110px_28px] gap-2 px-3 py-2 text-xs text-muted"><span>Line item</span><span className="text-right">Price</span><span /></div>
            {items.map((x) => (
              <div key={x.key} className="grid grid-cols-[1fr_110px_28px] items-center gap-2 px-3 py-2 text-sm">
                {x.serviceId ? <span className="font-medium">{x.name}{x.pkg && <span className="ml-1 font-normal text-muted">({large ? "Large SUV" : "Sedan/SUV"})</span>}</span>
                  : <input value={x.name} onChange={(e) => setItems((xs) => xs.map((y) => (y.key === x.key ? { ...y, name: e.target.value } : y)))} placeholder="Item name" className="input py-1" />}
                <div className="relative"><span className="absolute left-2 top-1/2 -translate-y-1/2 text-muted">$</span><input value={x.price} onChange={(e) => setPrice(x.key, e.target.value)} inputMode="decimal" aria-label={`Price for ${x.name}`} className={`input py-1 pl-5 text-right ${x.edited ? "ring-1 ring-gold" : ""}`} /></div>
                <button type="button" onClick={() => setItems((xs) => prune(xs.filter((y) => y.key !== x.key)))} className="text-slate-400 hover:text-rose-600" aria-label={`Remove ${x.name}`}>✕</button>
              </div>
            ))}
          </div>
        )}

        <div className="relative">
          <button type="button" onClick={() => setMenu(!menu)} className="btn-ghost w-full justify-center">+ Add item</button>
          {menu && (
            <div className="absolute left-0 right-0 z-20 mt-1 max-h-80 overflow-y-auto rounded-md border border-slate-200 bg-white shadow-lg">
              {extraCats.map((c) => (
                <div key={c.id}>
                  <div className="bg-slate-50 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted">{c.name}</div>
                  {extras.filter((s) => s.categoryId === c.id).map((s) => (
                    <button type="button" key={s.id} onClick={() => { setItems((xs) => [...xs, { key: nextKey(), serviceId: s.id, name: s.name, price: dollars(priceOf(s)) }]); setMenu(false); }} className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-slate-50">
                      <span>{s.name}</span><span className="text-muted">{money(priceOf(s))}</span>
                    </button>
                  ))}
                </div>
              ))}
              <button type="button" onClick={() => { setItems((xs) => [...xs, { key: nextKey(), name: "", price: "", edited: true }]); setMenu(false); }} className="w-full border-t border-slate-100 px-3 py-2 text-left text-sm font-semibold text-brand hover:bg-slate-50">Custom item…</button>
            </div>
          )}
        </div>

        <div className="ml-auto max-w-xs space-y-1 text-sm">
          <div className="flex justify-between"><span className="text-muted">Subtotal</span><span>{money(subtotal)}</span></div>
          {adjs.map((a) => (
            <div key={a.key} className="flex items-center justify-between gap-2">
              <button type="button" onClick={() => setAdjs((xs) => xs.filter((y) => y.key !== a.key))} className="text-rose-500" aria-label={`Remove ${adjName(a)}`}>✕</button>
              <span className="flex-1 text-right text-slate-600">{adjName(a)}{a.mode === "percent" ? ` (${a.value}%)` : ""}{a.note ? ` (Note: ${a.note})` : ""}</span>
              <span className={adjAmount(a) < 0 ? "text-rose-600" : ""}>{adjAmount(a) < 0 ? "−" : "+"}{money(Math.abs(adjAmount(a)))}</span>
            </div>
          ))}
          {!adjOpen ? (
            <button type="button" onClick={() => setAdjOpen(true)} className="btn-text ml-auto flex">+ Apply adjustment</button>
          ) : (
            <div className="space-y-2 rounded bg-slate-50 p-3">
              <div className="flex gap-1">
                {(["comp", "discount", "fee"] as const).map((t) => (
                  <button type="button" key={t} onClick={() => upd({ type: t })} className={`chip ${draft.type === t ? "bg-brand text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>{t === "comp" ? "Comp" : t === "fee" ? "Fee" : "Discount"}</button>
                ))}
              </div>
              {draft.type === "comp" ? (
                <label className="field"><span>Comped by</span><select value={draft.compById} onChange={(e) => upd({ compById: e.target.value })}>{workers.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
              ) : (
                <label className="field"><span>Name</span><input value={draft.name} onChange={(e) => upd({ name: e.target.value })} placeholder={draft.type === "fee" ? "Fee" : "Discount"} /></label>
              )}
              <div className="grid grid-cols-[1fr_70px] gap-2">
                <label className="field"><span>Amount</span><input inputMode="decimal" value={draft.value} onChange={(e) => upd({ value: e.target.value })} placeholder="30" /></label>
                <label className="field"><span>In</span><select value={draft.mode} onChange={(e) => upd({ mode: e.target.value as Adj["mode"] })}><option value="fixed">$</option><option value="percent">%</option></select></label>
              </div>
              <label className="field"><span>Note (shows on the invoice)</span><input value={draft.note} onChange={(e) => upd({ note: e.target.value })} /></label>
              <div className="flex gap-2">
                <button type="button" className="btn-primary flex-1" disabled={!(parseFloat(draft.value) > 0)} onClick={() => { setAdjs((xs) => [...xs, { ...draft, key: nextKey() }]); setDraft(blank()); setAdjOpen(false); }}>Apply</button>
                <button type="button" className="btn-ghost" onClick={() => setAdjOpen(false)}>Cancel</button>
              </div>
            </div>
          )}
          <div className="flex justify-between border-t border-slate-200 pt-1 font-display text-lg font-bold text-ink"><span>Total</span><span>{money(total)}</span></div>
        </div>
      </fieldset>

      <fieldset className="card space-y-3 p-5">
        <h2 className="font-bold text-ink">Schedule</h2>
        <p className="text-sm text-slate-500">Leave the date empty to save it as a quote.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <input type="date" name="date" className="input" defaultValue={initialDate} />
          <input type="time" name="time" className="input" step={900} defaultValue={initialTime} />
        </div>
        <AddressInput name="address" placeholder="Service address (defaults to customer's)" />
        <div>
          <div className="label">Assign to</div>
          <div className="flex flex-wrap gap-3">
            {workers.map((w) => (
              <label key={w.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="assignee" value={w.id} /> {w.name}</label>
            ))}
          </div>
        </div>
        <textarea name="customerNotes" className="input" rows={2} placeholder="Notes from the customer (gate code, where the car is parked…)" />
        <textarea name="internalNotes" className="input" rows={2} placeholder="Internal notes (only your team sees these)" />
      </fieldset>

      <fieldset className="card space-y-3 p-5">
        <input type="hidden" name="_checklist" value="1" />
        <div className="flex items-center gap-3">
          <h2 className="flex-1 font-bold text-ink">Equipment checklist</h2>
          <label className="flex cursor-pointer items-center gap-2 text-[15px] font-medium">Required <input type="checkbox" name="checklistRequired" defaultChecked={checklistRequired} className="switch" /></label>
        </div>
        <p className="text-sm text-slate-500">The crew checks these off on their phone. When it&apos;s required they can&apos;t complete the job until every item is checked.</p>
        <details className="group">
          <summary className="btn-text cursor-pointer list-none">
            <span className="group-open:hidden">Edit the list for this job ({checklist.length} items)</span>
            <span className="hidden group-open:inline">Hide list</span>
          </summary>
          <div className="mt-3"><ChecklistEditor name="checklist" initial={checklist} defaults={checklist} /></div>
        </details>
      </fieldset>

      <div className="flex justify-end"><button className="btn-primary px-8">Create job</button></div>
    </form>
  );
}
