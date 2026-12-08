"use client";
import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";

export type CheckItem = { id: string; label: string; indent: number; done: boolean; stamp?: string | null };

/**
 * The job's equipment checklist with tap-to-check boxes. Each tap saves right away and stamps who/when
 * (like Urable). `big` is the crew layout: larger tap targets for gloves and phones.
 */
export function JobChecklist({ items, toggle, big = false, meName = "You" }: { items: CheckItem[]; toggle: (id: string, done: boolean) => Promise<{ error?: string } | void>; big?: boolean; meName?: string }) {
  const router = useRouter();
  const [, start] = useTransition();
  const [error, setError] = useState("");
  const [list, setOptimistic] = useOptimistic(items, (cur: CheckItem[], p: { id: string; done: boolean }) =>
    cur.map((i) => (i.id === p.id ? { ...i, done: p.done, stamp: p.done ? `${meName} · just now` : null } : i)));

  const flip = (i: CheckItem) => {
    setError("");
    start(async () => {
      setOptimistic({ id: i.id, done: !i.done });
      try {
        const r = await toggle(i.id, !i.done);
        if (r && r.error) setError(r.error);
      } catch {
        setError("Couldn't save that check. Check your connection and try again.");
      }
      router.refresh();
    });
  };

  return (
    <>
      {error && <p className="mb-2 rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
      <ul>
        {list.map((i) => (
          <li key={i.id} className={i.indent ? (big ? "pl-8" : "pl-7") : ""}>
            <button
              type="button"
              onClick={() => flip(i)}
              role="checkbox"
              aria-checked={i.done}
              className={`flex w-full items-start gap-3 border-b border-slate-100 text-left ${big ? "py-3" : "py-2"} ${i.indent ? "" : "font-semibold"}`}
            >
              <span className={`mt-0.5 flex shrink-0 items-center justify-center rounded border-2 ${big ? "h-6 w-6" : "h-5 w-5"} ${i.done ? "border-ink bg-ink text-white" : "border-[#a1a1aa] bg-white"}`}>
                {i.done && <Icon name="check" className={big ? "h-4 w-4" : "h-3.5 w-3.5"} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block text-[15px] leading-snug ${i.done ? "text-[#71717a]" : "text-[#09090b]"} ${big ? "text-base" : ""}`}>{i.label}</span>
                {i.done && i.stamp && <span className="block text-xs font-normal text-[#71717a]">{i.stamp}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
