import { ImportForm } from "./ImportForm";

export const dynamic = "force-dynamic";

export default function ImportPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <h1 className="page-title px-1">Import from Urable</h1>
      <p className="px-1 text-sm text-muted">Brings your customers, vehicles, jobs, crew and payments over from Urable. You see a preview first, and nothing is saved until you tap Import.</p>
      <ImportForm />
    </div>
  );
}
