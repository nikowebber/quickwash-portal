"use client";
import { useMemo, useState } from "react";
import type { Customer, Service, ServiceCategory, Vehicle } from "@prisma/client";
import { createJob } from "../../actions";
import { money } from "@/lib/format";

type C = Customer & { vehicles: Vehicle[] };
type S = Service & { category: ServiceCategory };

export function NewJobForm({ customers, services, workers, initialCustomer }: { customers: C[]; services: S[]; workers: { id: string; name: string }[]; initialCustomer?: string }) {
  const [customerId, setCustomerId] = useState(initialCustomer ?? "");
  const [search, setSearch] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [newSize, setNewSize] = useState("STANDARD");
  const [picked, setPicked] = useState<string[]>([]);
  const customer = customers.find((c) => c.id === customerId);
  const vehicle = customer?.vehicles.find((v) => v.id === vehicleId);
  const large = vehicle ? vehicle.size === "LARGE" : newSize === "LARGE";
  const matches = useMemo(
    () => (search ? customers.filter((c) => `${c.name} ${c.phone ?? ""} ${c.email ?? ""}`.toLowerCase().includes(search.toLowerCase())).slice(0, 8) : []),
    [search, customers],
  );
  const total = services.filter((s) => picked.includes(s.id)).reduce((t, s) => t + (large && s.priceLarge != null ? s.priceLarge : s.priceStandard), 0);
  const cats = [...new Map(services.map((s) => [s.category.id, s.category])).values()];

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
              <input name="newAddress" className="input" placeholder="Address" />
              <label className="flex items-center gap-2 text-sm text-slate-600 sm:col-span-2"><input type="checkbox" name="newSmsConsent" className="h-4 w-4" /> Customer agreed to get appointment texts</label>
            </div>
          </>
        )}
      </fieldset>

      <fieldset className="card space-y-3 p-5">
        <h2 className="font-bold text-ink">Vehicle</h2>
        {customer && customer.vehicles.length > 0 && (
          <select name="vehicleId" className="input" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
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
            <select name="vSize" className="input" value={newSize} onChange={(e) => setNewSize(e.target.value)}>
              <option value="STANDARD">Sedan/SUV</option>
              <option value="LARGE">Large SUV</option>
            </select>
          </div>
        )}
      </fieldset>

      <fieldset className="card space-y-4 p-5">
        <h2 className="font-bold text-ink">Services</h2>
        {cats.map((c) => (
          <div key={c.id}>
            <div className="label">{c.name}</div>
            <div className="grid gap-2 sm:grid-cols-2">
              {services.filter((s) => s.categoryId === c.id).map((s) => (
                <label key={s.id} className={`flex cursor-pointer items-center justify-between rounded-md px-3 py-2 ring-1 ${picked.includes(s.id) ? "bg-brand/10 ring-brand" : "ring-slate-200"}`}>
                  <span className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="serviceId" value={s.id} checked={picked.includes(s.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, s.id] : picked.filter((x) => x !== s.id))} />
                    {s.name}
                  </span>
                  <span className="text-sm font-semibold">{money(large && s.priceLarge != null ? s.priceLarge : s.priceStandard)}</span>
                </label>
              ))}
            </div>
          </div>
        ))}
        <div className="text-right font-display text-lg font-bold text-ink">Total {money(total)}</div>
      </fieldset>

      <fieldset className="card space-y-3 p-5">
        <h2 className="font-bold text-ink">Schedule</h2>
        <p className="text-sm text-slate-500">Leave the date empty to save it as a quote.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <input type="date" name="date" className="input" />
          <input type="time" name="time" className="input" step={900} />
          <input name="address" className="input" placeholder="Service address (defaults to customer's)" />
        </div>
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

      <div className="flex justify-end"><button className="btn-primary px-8">Create job</button></div>
    </form>
  );
}
