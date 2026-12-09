"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Icon } from "./Icon";
import { isStaleDeploy, STALE_MESSAGE } from "@/lib/staleDeploy";

/**
 * Card that reads like a summary until you tap Edit, then turns into a form in place.
 */
export function EditCard({
  title, hint, action, view, form, right, startOpen = false, className = "", bodyClass = "px-4 pb-4",
}: {
  title: React.ReactNode;
  hint?: React.ReactNode;
  action: (fd: FormData) => Promise<unknown>;
  view: React.ReactNode;
  form: React.ReactNode;
  right?: React.ReactNode;
  startOpen?: boolean;
  className?: string;
  bodyClass?: string;
}) {
  const [editing, setEditing] = useState(startOpen);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const router = useRouter();

  const header = (
    <div className="card-head mb-1 flex items-center gap-2 px-4 py-2.5">
      <h2 className="h-card flex-1">{title}{editing && hint ? <span className="ml-1.5 text-xs font-normal text-muted">{hint}</span> : null}</h2>
      {!editing && right}
      {editing ? (
        <>
          <button type="button" onClick={() => { if (!view) { router.back(); return; } setEditing(false); setError(""); }} className="rounded-lg px-2.5 py-1.5 text-sm font-semibold text-muted hover:bg-slate-100 hover:text-ink">Cancel</button>
          <button disabled={pending} className="hidden items-center gap-1.5 rounded-md bg-ink px-3 py-1.5 text-sm font-medium text-white hover:bg-[#383838] disabled:opacity-60 sm:inline-flex">
            {pending ? <span className="block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <Icon name="check" className="h-4 w-4" />} Save
          </button>
        </>
      ) : (
        <button type="button" onClick={() => setEditing(true)} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-ink hover:bg-black/[0.05]" aria-label={`Edit ${typeof title === "string" ? title : ""}`}><Icon name="edit" className="h-4 w-4" /> Edit</button>
      )}
    </div>
  );

  if (!editing) return <section className={`card ${className}`}>{header}<div className={bodyClass}>{view}</div></section>;

  return (
    <form
      className={`card border-[#a1a1a1] ring-4 ring-black/[0.04] ${className}`}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setError("");
        start(async () => {
          try {
            const res = await action(fd);
            if (res && typeof res === "object" && "error" in res && typeof res.error === "string") { setError(res.error); return; }
            if (res && typeof res === "object" && "go" in res && typeof res.go === "string") { router.push(res.go); return; }
            setEditing(false);
            router.refresh();
          } catch (err) {
            setError(isStaleDeploy(err) ? STALE_MESSAGE : err instanceof Error && err.message && !err.message.includes("NEXT_") ? err.message : "Couldn't save. Check your connection and try again.");
          }
        });
      }}
    >
      {header}
      <div className="space-y-4 px-4 pb-4">
        {form}
        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
        <button disabled={pending} className="btn-primary w-full sm:hidden">{pending ? "Saving…" : "Save"}</button>
      </div>
    </form>
  );
}

/** Label-over-value row used inside read-only cards. */
export function InfoRow({ label, children, border = true }: { label: string; children: React.ReactNode; border?: boolean }) {
  return (
    <div className={`py-2.5 ${border ? "border-b border-slate-100 last:border-0" : ""}`}>
      <div className="kv-label">{label}</div>
      <div className="kv-value mt-0.5 whitespace-pre-line">{children || <span className="text-muted">None</span>}</div>
    </div>
  );
}

/** "Label ........ On/Off" row. */
export function FlagRow({ label, on }: { label: string; on: boolean }) {
  return (
    <div className="flex items-center justify-between border-b border-slate-100 py-2.5 text-[15px] last:border-0">
      <span>{label}</span><span className={`chip ${on ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-muted"}`}>{on ? "On" : "Off"}</span>
    </div>
  );
}

/** A labelled switch for edit forms. Unchecked boxes aren't submitted, so actions read `fd.get(name) === "on"`. */
export function Toggle({ name, label, defaultChecked, hint }: { name: string; label: string; defaultChecked?: boolean; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-1.5 text-[15px]">
      <span>{label}{hint && <span className="block text-xs text-muted">{hint}</span>}</span>
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="switch" />
    </label>
  );
}

export function Field({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return <label className={`field ${className}`}><span>{label}</span>{children}</label>;
}
