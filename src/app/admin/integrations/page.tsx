export default function IntegrationsPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="hidden text-2xl font-bold text-ink md:block">Integrations</h1>
      <section className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-black text-2xl font-bold text-white">▢</div>
        <div className="flex-1">
          <h2 className="text-lg font-semibold">Square</h2>
          <p className="text-sm text-slate-500">Take cards, Apple Pay, Google Pay and Afterpay, send payable invoices, save cards on file and issue refunds, right from each job.</p>
        </div>
        <span className="chip bg-slate-200 text-slate-600">Coming next</span>
      </section>
    </div>
  );
}
