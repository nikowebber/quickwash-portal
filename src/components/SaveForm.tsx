"use client";
import { useEffect, useState, useTransition } from "react";
import { Icon } from "./Icon";

/**
 * A form that saves through a server action without the page refresh/reset cycle:
 * the fields keep what was typed, and the button shows Saving… then Saved.
 * The sticky bar keeps the save button reachable above the phone tab bar.
 */
export function SaveForm({ action, label = "Save", className, children }: { action: (fd: FormData) => Promise<void>; label?: string; className?: string; children: React.ReactNode }) {
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(false), 2500);
    return () => clearTimeout(t);
  }, [saved]);
  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setError(false);
        start(async () => {
          try { await action(fd); setSaved(true); } catch { setError(true); }
        });
      }}
    >
      {children}
      <div className="fixed inset-x-0 bottom-[calc(4.1rem+env(safe-area-inset-bottom))] z-20 px-4 md:static md:p-0">
        {error && <p className="mb-2 rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">Couldn&apos;t save. Check your connection and try again.</p>}
        <button disabled={pending} className={`btn-primary w-full shadow-lg md:w-auto md:shadow-none ${saved ? "!bg-ok" : ""}`}>
          <Icon name="check" className="h-4 w-4" /> {pending ? "Saving…" : saved ? "Saved" : label}
        </button>
      </div>
    </form>
  );
}
