"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, useState, useTransition } from "react";
import { deleteCalendarBlock, saveCalendarBlock } from "../actions";
import { Icon } from "@/components/Icon";

export type Kind = "EVENT" | "OPEN" | "CLOSED";
/** A calendar block as the editor needs it: local date and minutes after midnight. */
export type BlockDraft = { id?: string; kind: Kind; title?: string; note?: string; date: string; from: number; to: number; allDay: boolean };
type State = null | { pick: true; date: string; at: number } | { pick: false; b: BlockDraft };

const Ctx = createContext<(s: State) => void>(() => {});

const KIND_LABEL: Record<Kind, string> = { EVENT: "Event", OPEN: "Bookable time", CLOSED: "Closed time" };
const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
const prettyTime = (m: number) => { const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}${mm ? `:${pad(mm)}` : ""} ${h < 12 || h === 24 ? "am" : "pm"}`; };
const prettyDate = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

export function CalendarEditor({ children }: { children: React.ReactNode }) {
  const [s, set] = useState<State>(null);
  return (
    <Ctx.Provider value={set}>
      {children}
      {s && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={() => set(null)}>
          <div className="max-h-[90dvh] w-full overflow-y-auto rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)] shadow-xl sm:max-w-md sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            {s.pick ? <Picker date={s.date} at={s.at} set={set} /> : <BlockForm key={s.b.id ?? "new"} b={s.b} close={() => set(null)} />}
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

function Picker({ date, at, set }: { date: string; at: number; set: (s: State) => void }) {
  const draft = (kind: Kind): State => ({ pick: false, b: { kind, date, from: at, to: Math.min(24 * 60, at + (kind === "EVENT" ? 60 : 240)), allDay: false } });
  const row = "flex w-full items-center gap-3 border-b border-slate-100 px-5 py-3.5 text-left text-[15px] last:border-0 hover:bg-slate-50";
  const dot = (c: string) => <span className={`h-3 w-3 shrink-0 rounded-sm ${c}`} />;
  return (
    <>
      <div className="flex items-center justify-between px-5 pb-2 pt-4">
        <h2 className="h-card">{prettyDate(date)} · {prettyTime(at)}</h2>
        <button onClick={() => set(null)} className="rounded-full p-1.5 hover:bg-slate-100" aria-label="Close"><Icon name="close" className="h-5 w-5" /></button>
      </div>
      <Link href={`/admin/jobs/new?date=${date}&time=${hhmm(at)}`} className={row}>{dot("bg-[#9cc4f5]")}Job</Link>
      <button onClick={() => set(draft("EVENT"))} className={row}>{dot("bg-[#b9a6f2]")}Event</button>
      <button onClick={() => set(draft("OPEN"))} className={row}>{dot("bg-[#dff5e1] ring-1 ring-[#66d76e]")}Bookable time</button>
      <button onClick={() => set(draft("CLOSED"))} className={row}>{dot("bg-slate-300")}Closed time</button>
    </>
  );
}

const REPEAT = [[1, "Doesn't repeat"], [4, "Weekly, 4 weeks"], [8, "Weekly, 8 weeks"], [13, "Weekly, 3 months"], [26, "Weekly, 6 months"], [52, "Weekly, 1 year"]] as const;

function BlockForm({ b, close }: { b: BlockDraft; close: () => void }) {
  const router = useRouter();
  const [kind, setKind] = useState<Kind>(b.kind);
  const [allDay, setAllDay] = useState(b.allDay);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const submit = (fd: FormData) => start(async () => {
    const r = await saveCalendarBlock(fd);
    if (r.error) return setError(r.error);
    close();
    router.refresh();
  });
  const remove = () => start(async () => {
    const fd = new FormData();
    fd.set("id", b.id!);
    await deleteCalendarBlock(fd);
    close();
    router.refresh();
  });
  return (
    <form action={submit} className="space-y-3 p-5">
      <div className="flex items-center justify-between">
        <h2 className="h-card">{b.id ? KIND_LABEL[kind] : `New ${KIND_LABEL[kind].toLowerCase()}`}</h2>
        <button type="button" onClick={close} className="rounded-full p-1.5 hover:bg-slate-100" aria-label="Close"><Icon name="close" className="h-5 w-5" /></button>
      </div>
      {b.id && <input type="hidden" name="id" value={b.id} />}
      <div className="grid grid-cols-3 overflow-hidden rounded-lg bg-[#f4f5f8] p-0.5 text-sm">
        {(["EVENT", "OPEN", "CLOSED"] as const).map((k) => (
          <label key={k} className={`cursor-pointer rounded-md px-2 py-1.5 text-center ${kind === k ? "bg-white font-medium shadow" : "text-slate-600"}`}>
            <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />{k === "EVENT" ? "Event" : k === "OPEN" ? "Bookable" : "Closed"}
          </label>
        ))}
      </div>
      {kind === "EVENT" && <div><label className="label">Title</label><input name="title" defaultValue={b.title} className="input" autoFocus={!b.id} /></div>}
      <div><label className="label">Date</label><input type="date" name="date" defaultValue={b.date} required className="input" /></div>
      <label className="flex cursor-pointer items-center gap-2 text-[15px]"><input type="checkbox" name="allDay" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="switch" />All day</label>
      {!allDay && (
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">From</label><input type="time" name="from" step={900} defaultValue={hhmm(b.from)} required className="input" /></div>
          <div><label className="label">To</label><input type="time" name="to" step={900} defaultValue={b.to >= 24 * 60 ? "23:59" : hhmm(b.to)} required className="input" /></div>
        </div>
      )}
      {!b.id && (
        <div><label className="label">Repeat</label><select name="repeat" className="input" defaultValue={1}>{REPEAT.map(([n, l]) => <option key={n} value={n}>{l}</option>)}</select></div>
      )}
      <div><label className="label">Note</label><input name="note" defaultValue={b.note} className="input" /></div>
      {error && <p className="text-sm text-rose-600">{error}</p>}
      <div className="flex gap-2 pt-1">
        {b.id && <button type="button" onClick={remove} disabled={busy} className="btn-danger"><Icon name="trash" className="h-4 w-4" />Delete</button>}
        <button disabled={busy} className="btn-primary ml-auto">{busy ? "Saving…" : "Save"}</button>
      </div>
    </form>
  );
}

/** A day column on the week/day grid. Tapping an empty spot opens the add menu at that time (snapped to 30 min). */
export function DayColumn({ date, startH, px, className, style, children }: { date: string; startH: number; px: number; className?: string; style?: React.CSSProperties; children: React.ReactNode }) {
  const set = useContext(Ctx);
  return (
    <div
      className={`${className ?? ""} cursor-pointer`}
      style={style}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("a,button")) return;
        const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
        const at = Math.max(0, Math.min(23.5 * 60, Math.floor(((startH + y / px) * 60) / 30) * 30));
        set({ pick: true, date, at });
      }}
    >
      {children}
    </div>
  );
}

/** Opens a saved block for editing. */
export function BlockButton({ b, className, style, children }: { b: BlockDraft; className?: string; style?: React.CSSProperties; children: React.ReactNode }) {
  const set = useContext(Ctx);
  return <button type="button" className={className} style={style} onClick={() => set({ pick: false, b })}>{children}</button>;
}

/** "+" in the calendar header (and the only way to add from Agenda view). */
export function AddButton({ date }: { date: string }) {
  const set = useContext(Ctx);
  return <button type="button" onClick={() => set({ pick: true, date, at: 9 * 60 })} className="rounded-full p-1.5 hover:bg-slate-100" aria-label="Add"><Icon name="plus" /></button>;
}
