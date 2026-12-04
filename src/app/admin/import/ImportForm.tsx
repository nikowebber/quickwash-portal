"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { importAction, type ImportState } from "./actions";

const money = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const STATUS: Record<string, string> = { completed: "completed", canceled: "canceled", scheduled: "scheduled", quote: "quotes", "in progress": "in progress" };

function Submit({ mode, children, className }: { mode: string; children: React.ReactNode; className: string }) {
  const { pending } = useFormStatus();
  return <button name="mode" value={mode} disabled={pending} className={className}>{pending ? "Working…" : children}</button>;
}

export function ImportForm() {
  const [state, action] = useActionState<ImportState, FormData>(importAction, { step: "start" });
  const [files, setFiles] = useState({ customers: "", jobs: "", customersName: "", jobsName: "" });
  const pick = (k: "customers" | "jobs") => async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    const text = f ? await f.text() : "";
    setFiles((x) => ({ ...x, [k]: text, [`${k}Name`]: f?.name ?? "" }));
  };

  if (state.step === "done") {
    const r = state.result;
    return (
      <section className="card space-y-3 p-4">
        <h2 className="h-card">Import finished</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>{r.customers} new customers{r.linked ? `, ${r.linked} matched to customers already in the portal` : ""}</li>
          <li>{r.vehicles} vehicles</li>
          <li>{r.jobs} jobs with {r.payments} payments</li>
          {r.crew > 0 && <li>{r.crew} past crew members added as inactive employees</li>}
          {r.skippedCustomers > 0 && <li>{r.skippedCustomers} customers skipped as you chose</li>}
        </ul>
        <div className="flex gap-2"><Link href="/admin/jobs" className="btn-primary">See jobs</Link><Link href="/admin/customers" className="btn-ghost">See customers</Link></div>
        <p className="text-xs text-muted">Running it again later is safe: anything already brought over is skipped.</p>
      </section>
    );
  }

  const plan = state.step === "preview" ? state.plan : null;
  return (
    <form action={action} className="space-y-3">
      <section className="card space-y-3 p-4">
        <h2 className="h-card">1. Your Urable files</h2>
        <p className="text-sm text-muted">In Urable, tap <b>EXPORT</b> on the Customers page and on the Jobs page, then pick both files here.</p>
        <input type="hidden" name="customersText" value={files.customers} />
        <input type="hidden" name="jobsText" value={files.jobs} />
        <label className="label block">Customers export{files.customersName && <span className="ml-2 normal-case text-ok">✓ {files.customersName}</span>}<input type="file" accept=".csv,text/csv" onChange={pick("customers")} className="input mt-1" /></label>
        <label className="label block">Jobs export{files.jobsName && <span className="ml-2 normal-case text-ok">✓ {files.jobsName}</span>}<input type="file" accept=".csv,text/csv" onChange={pick("jobs")} className="input mt-1" /></label>
        {state.step === "start" && state.error && <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{state.error}</p>}
        {!plan && <Submit mode="preview" className="btn-primary">Preview import</Submit>}
        {plan && <p className="text-xs text-muted">Changed a file? Pick it again, then <button name="mode" value="preview" className="underline">preview again</button>.</p>}
      </section>

      {plan && (
        <>
          <section className="card space-y-2 p-4 text-sm">
            <h2 className="h-card">2. What will come in</h2>
            <ul className="list-disc space-y-1 pl-5">
              <li><b>{plan.customers - plan.customersAlready}</b> customers and about <b>{plan.vehicles}</b> vehicles{plan.customersAlready ? ` (${plan.customersAlready} already imported, skipped)` : ""}</li>
              <li><b>{plan.jobs - plan.jobsAlready}</b> jobs: {Object.entries(plan.statusCount).map(([k, v]) => `${v} ${STATUS[k] ?? k}`).join(", ")}{plan.jobsAlready ? ` (${plan.jobsAlready} already imported, skipped)` : ""}</li>
              <li><b>{plan.paidJobs}</b> payments totaling <b>{money(plan.collected)}</b>, including {money(plan.tips)} in tips. They show as &quot;Paid in Urable&quot;.</li>
              {plan.unpaid.length > 0 && <li>Still owed: {plan.unpaid.map((u) => `#${u.number} ${u.customer} (${money(u.due)})`).join(", ")}</li>}
              <li>Job numbers stay the same as in Urable{plan.numberClashes.length ? `, except ${plan.numberClashes.map((n) => `#${n}`).join(", ")} (number already used here, they get the next free one)` : ""}. New jobs continue after the highest number.</li>
              {plan.newCrew.length > 0 && <li>Past crew added as inactive employees so jobs show who did them: {plan.newCrew.join(", ")}</li>}
              {plan.matched.length > 0 && <li>Already in the portal, will be linked (nothing overwritten): {plan.matched.map((m) => m.urable).join(", ")}</li>}
            </ul>
            <p className="pt-1 text-xs text-muted">Urable&apos;s export gives each job&apos;s total but not each line&apos;s price, so the total is split across the services by your current prices. Job totals, discounts, tips and amounts paid match Urable exactly.</p>
          </section>

          {plan.flags.length > 0 && (
            <section className="card p-4 text-sm">
              <h2 className="h-card">3. Rows to check</h2>
              <p className="mt-1 text-muted">Ticked rows are left out. Untick any you want to keep.</p>
              <ul className="mt-2 divide-y divide-slate-100 rounded-md border border-slate-200">
                {plan.flags.map((f) => (
                  <li key={f.ref}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2">
                      <input type="checkbox" name="skip" value={f.ref} defaultChecked={f.skip} />
                      <span className="min-w-0 flex-1"><b>{f.name}</b><span className="block text-xs text-muted">{f.reason}{f.jobs ? ` · ${f.jobs} job${f.jobs > 1 ? "s" : ""}` : ""}</span></span>
                      <span className="text-xs text-muted">Skip</span>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="card p-4">
            <Submit mode="import" className="btn-primary w-full">Import into the portal</Submit>
            <p className="mt-2 text-xs text-muted">Tip: download a backup first (Settings &gt; Backups). Nothing in Urable is changed.</p>
          </section>
        </>
      )}
    </form>
  );
}
