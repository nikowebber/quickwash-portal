"use client";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, useTransition } from "react";
import { deleteCalendarBlock, moveCalendarBlock, saveCalendarBlock, saveWeekHours } from "../actions";
import { Icon } from "@/components/Icon";

export type Kind = "EVENT" | "OPEN" | "CLOSED";
/** A calendar block as the editor needs it: local date and minutes after midnight. */
export type BlockDraft = { id?: string; kind: Kind; title?: string; note?: string; date: string; from: number; to: number; allDay: boolean; series?: boolean };
type DayHours = [number, number] | null;
type State = null | { mode: "new"; date: string; from: number; to: number } | { mode: "edit"; b: BlockDraft } | { mode: "hours" };

const Ctx = createContext<{ s: State; set: (s: State) => void; hours: DayHours[]; weekStartsOn: number; reload: () => void }>({ s: null, set: () => {}, hours: [], weekStartsOn: 0, reload: () => {} });

const KIND_LABEL: Record<Kind, string> = { EVENT: "Event", OPEN: "Bookable", CLOSED: "Closed" };
const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
export const prettyTime = (m: number) => { const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}${mm ? `:${pad(mm)}` : ""} ${h < 12 || h === 24 ? "am" : "pm"}`; };
const range = (a: number, z: number) => `${prettyTime(a)} – ${prettyTime(z)}`;
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const HALF_HOURS = Array.from({ length: 49 }, (_, i) => i * 30);

export function CalendarEditor({ hours, weekStartsOn, children }: { hours: DayHours[]; weekStartsOn: number; children: React.ReactNode }) {
  const [s, set] = useState<State>(null);
  const router = useRouter();
  // Fresh server data arrives as new children. A refresh on a page whose address has ?d=…&v=… sometimes never lands
  // (the router stays stuck until a full load), so fall back to reloading the page if nothing arrives.
  const version = useRef(0);
  useEffect(() => { version.current++; }, [children]);
  const reload = () => {
    const v = version.current;
    router.refresh();
    window.setTimeout(() => { if (version.current === v) window.location.reload(); }, 4000);
  };
  const done = () => { set(null); reload(); };
  return (
    <Ctx.Provider value={{ s, set, hours, weekStartsOn, reload }}>
      {children}
      {s && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 sm:items-center" onClick={() => set(null)}>
          <div className="max-h-[90dvh] w-full overflow-y-auto rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)] shadow-xl sm:max-w-md sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            {s.mode === "hours" ? <HoursForm close={() => set(null)} done={done} /> : <BlockForm key={s.mode === "edit" ? s.b.id : `${s.date}${s.from}`} s={s} close={() => set(null)} done={done} />}
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

const REPEAT = [[1, "Doesn't repeat"], [4, "Weekly, 4 weeks"], [8, "Weekly, 8 weeks"], [13, "Weekly, 3 months"], [26, "Weekly, 6 months"], [52, "Weekly, 1 year"]] as const;

function BlockForm({ s, close, done }: { s: Exclude<State, null | { mode: "hours" }>; close: () => void; done: () => void }) {
  const router = useRouter();
  const b: BlockDraft = s.mode === "edit" ? s.b : { kind: "EVENT", date: s.date, from: s.from, to: s.to, allDay: false };
  const [kind, setKind] = useState<Kind | "JOB">(() => (s.mode === "edit" ? b.kind : ((typeof localStorage !== "undefined" && (localStorage.getItem("calKind") as Kind | "JOB")) || "EVENT")));
  const [allDay, setAllDay] = useState(b.allDay);
  const [scope, setScope] = useState<"one" | "following">("one");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const pick = (k: Kind | "JOB") => { setKind(k); if (!b.id) localStorage.setItem("calKind", k); };
  const submit = (fd: FormData) => fd.get("kind") === "JOB" ? newJob() : start(async () => {
    const r = await saveCalendarBlock(fd);
    if (r.error) return setError(r.error);
    done();
  });
  const remove = () => start(async () => {
    const fd = new FormData();
    fd.set("id", b.id!);
    fd.set("scope", scope);
    await deleteCalendarBlock(fd);
    done();
  });
  const newJob = () => {
    const fd = new FormData(form.current!);
    const from = String(fd.get("from") ?? hhmm(b.from)), to = String(fd.get("to") ?? hhmm(b.to));
    const [fh, fm] = from.split(":").map(Number), [th, tm] = to.split(":").map(Number);
    const dur = th * 60 + tm - (fh * 60 + fm);
    router.push(`/admin/jobs/new?date=${fd.get("date")}&time=${from}${dur > 0 ? `&dur=${dur}` : ""}`);
  };
  const kinds = (b.id ? ["EVENT", "OPEN", "CLOSED"] : ["JOB", "EVENT", "OPEN", "CLOSED"]) as (Kind | "JOB")[];
  return (
    <form ref={form} action={submit} className="space-y-3 p-5">
      <div className="flex items-center gap-1">
        <h2 className="h-card mr-auto">{b.id ? KIND_LABEL[b.kind] : "New"}</h2>
        <button type="button" onClick={close} className="rounded-full p-1.5 hover:bg-slate-100" aria-label="Close"><Icon name="close" className="h-5 w-5" /></button>
      </div>
      {b.id && <input type="hidden" name="id" value={b.id} />}
      <div className={`grid overflow-hidden rounded-lg bg-[#f4f5f8] p-0.5 text-sm ${kinds.length === 4 ? "grid-cols-4" : "grid-cols-3"}`}>
        {kinds.map((k) => (
          <label key={k} className={`cursor-pointer rounded-md px-2 py-1.5 text-center ${kind === k ? "bg-white font-medium shadow" : "text-slate-600"}`}>
            <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => pick(k)} className="sr-only" />{k === "JOB" ? "Job" : KIND_LABEL[k]}
          </label>
        ))}
      </div>
      {kind === "EVENT" && <div><label className="label">Title</label><input name="title" defaultValue={b.title} className="input" autoFocus={!b.id} /></div>}
      <div><label className="label">Date</label><input type="date" name="date" defaultValue={b.date} required className="input" /></div>
      {kind !== "JOB" && <label className="flex cursor-pointer items-center gap-2 text-[15px]"><input type="checkbox" name="allDay" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="switch" />All day</label>}
      {(!allDay || kind === "JOB") && (
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">From</label><input type="time" name="from" step={900} defaultValue={hhmm(b.from)} required className="input" /></div>
          <div><label className="label">To</label><input type="time" name="to" step={900} defaultValue={b.to >= 24 * 60 ? "23:59" : hhmm(b.to)} required className="input" /></div>
        </div>
      )}
      {kind !== "JOB" && !b.id && (
        <div><label className="label">Repeat</label><select name="repeat" className="input" defaultValue={1}>{REPEAT.map(([n, l]) => <option key={n} value={n}>{l}</option>)}</select></div>
      )}
      {kind !== "JOB" && <div><label className="label">Note</label><input name="note" defaultValue={b.note} className="input" /></div>}
      {b.series && (
        <div className="grid grid-cols-2 overflow-hidden rounded-lg bg-[#f4f5f8] p-0.5 text-sm">
          {(["one", "following"] as const).map((k) => (
            <label key={k} className={`cursor-pointer rounded-md px-2 py-1.5 text-center ${scope === k ? "bg-white font-medium shadow" : "text-slate-600"}`}>
              <input type="radio" name="scope" value={k} checked={scope === k} onChange={() => setScope(k)} className="sr-only" />{k === "one" ? "This one" : "This and following"}
            </label>
          ))}
        </div>
      )}
      {error && <p className="text-sm text-rose-600">{error}</p>}
      <div className="flex gap-2 pt-1">
        {b.id && <button type="button" onClick={remove} disabled={busy} className="btn-danger"><Icon name="trash" className="h-4 w-4" />Delete</button>}
        {kind === "JOB"
          ? <button type="button" onClick={newJob} className="btn-primary ml-auto">Next</button>
          : <button disabled={busy} className="btn-primary ml-auto">{busy ? "Saving…" : "Save"}</button>}
      </div>
    </form>
  );
}

/** The weekly open/closed schedule. Bookable and Closed times on the calendar override it. */
function HoursForm({ close, done }: { close: () => void; done: () => void }) {
  const { hours, weekStartsOn } = useContext(Ctx);
  const [open, setOpen] = useState(() => hours.map(Boolean));
  const [busy, start] = useTransition();
  const order = Array.from({ length: 7 }, (_, i) => (weekStartsOn + i) % 7);
  return (
    <form action={(fd) => start(async () => { await saveWeekHours(fd); done(); })} className="space-y-2 p-5">
      <div className="flex items-center justify-between pb-1">
        <h2 className="h-card">Weekly hours</h2>
        <button type="button" onClick={close} className="rounded-full p-1.5 hover:bg-slate-100" aria-label="Close"><Icon name="close" className="h-5 w-5" /></button>
      </div>
      {order.map((d) => (
        <div key={d} className="grid min-h-11 grid-cols-[6rem_1fr_1fr] items-center gap-2">
          <label className="flex cursor-pointer items-center gap-2 text-[15px]"><input type="checkbox" name={`open${d}`} checked={open[d]} onChange={(e) => setOpen((o) => o.map((v, i) => (i === d ? e.target.checked : v)))} className="switch" />{DAYS[d].slice(0, 3)}</label>
          {open[d] ? (
            <>
              <select name={`from${d}`} defaultValue={hours[d]?.[0] ?? 480} className="input">{HALF_HOURS.slice(0, -1).map((m) => <option key={m} value={m}>{prettyTime(m)}</option>)}</select>
              <select name={`to${d}`} defaultValue={hours[d]?.[1] ?? 1080} className="input">{HALF_HOURS.slice(1).map((m) => <option key={m} value={m}>{prettyTime(m)}</option>)}</select>
            </>
          ) : <span className="col-span-2 text-[15px] text-muted">Closed</span>}
        </div>
      ))}
      <div className="flex pt-2"><button disabled={busy} className="btn-primary ml-auto">{busy ? "Saving…" : "Save"}</button></div>
    </form>
  );
}

type Ghost = { date: string; a: number; z: number; kind?: Kind | "NEW"; label?: string; left: number; width: number };
type Drag = {
  mode: "create" | "move" | "resize"; touch: boolean; active: boolean; x0: number; y0: number; timer?: number;
  col: HTMLElement; anchor: number; grab: number; b?: BlockDraft; el?: HTMLElement; ghost?: Ghost;
};
const GHOST = { NEW: "bg-brand/85 text-white", EVENT: "bg-[#b9a6f2] text-black", OPEN: "bg-[#66d76e]/80 text-black", CLOSED: "bg-slate-500/80 text-white" } as const;
/** The click that follows pointerup would land on the sheet that just opened under the pointer. */
function swallowClick() {
  const stop = (e: Event) => { e.stopPropagation(); e.preventDefault(); off(); };
  const off = () => window.removeEventListener("click", stop, true);
  window.addEventListener("click", stop, true);
  window.setTimeout(off, 400);
}
const snap = (m: number, f: (n: number) => number = Math.round) => f(m / 15) * 15;

/**
 * The week/day grid, Google Calendar style: drag on empty space to make something that long, tap for a
 * one-hour slot, drag a block to move it (to another day too) and drag its bottom edge to change the end.
 * On phones a drag starts after holding for a moment, so a plain swipe still scrolls.
 */
export function TimeGrid({ startH, px, className, style, children }: { startH: number; px: number; className?: string; style?: React.CSSProperties; children: React.ReactNode }) {
  const { s, set, reload } = useContext(Ctx);
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [ghost, setGhost] = useState<Ghost | null>(null);
  const [, start] = useTransition();

  // The new-item ghost stays until the sheet closes.
  useEffect(() => { if (!s && !drag.current) setGhost((g) => (g?.kind === "NEW" ? null : g)); }, [s]);

  useEffect(() => {
    const el = ref.current!;
    // Once a drag is on, the finger moves the block instead of scrolling the page.
    const tm = (e: TouchEvent) => { if (drag.current?.active) e.preventDefault(); };
    const cm = (e: Event) => { if (drag.current) e.preventDefault(); };
    el.addEventListener("touchmove", tm, { passive: false });
    el.addEventListener("contextmenu", cm);
    return () => { el.removeEventListener("touchmove", tm); el.removeEventListener("contextmenu", cm); };
  }, []);

  const minAt = (y: number, col: HTMLElement) => startH * 60 + ((y - col.getBoundingClientRect().top) / px) * 60;
  const place = (col: HTMLElement) => {
    const g = ref.current!.getBoundingClientRect(), r = col.getBoundingClientRect();
    return { left: r.left - g.left, width: r.width };
  };
  const colAt = (x: number, fallback: HTMLElement) => {
    const cols = [...ref.current!.querySelectorAll<HTMLElement>("[data-day]")];
    return cols.find((c) => { const r = c.getBoundingClientRect(); return x >= r.left && x < r.right; }) ?? fallback;
  };

  const show = (d: Drag, x: number, y: number) => {
    const col = d.mode === "move" ? colAt(x, d.col) : d.col;
    const m = minAt(y, col);
    let a: number, z: number;
    if (d.mode === "create") {
      if (m >= d.anchor) { a = d.anchor; z = Math.max(a + 15, snap(m, Math.ceil)); } else { a = snap(m, Math.floor); z = d.anchor + 15; }
    } else if (d.mode === "move") {
      const dur = d.b!.to - d.b!.from;
      a = Math.max(0, Math.min(24 * 60 - dur, snap(m - d.grab))); z = a + dur;
    } else {
      a = d.b!.from; z = Math.max(a + 15, Math.min(24 * 60, snap(m)));
    }
    a = Math.max(0, a); z = Math.min(24 * 60, z);
    d.ghost = { date: col.dataset.day!, a, z, kind: d.b?.kind ?? "NEW", label: d.b ? (d.b.kind === "EVENT" ? d.b.title || "Event" : KIND_LABEL[d.b.kind]) : undefined, ...place(col) };
    setGhost(d.ghost);
  };

  const begin = (d: Drag, x: number, y: number) => {
    d.active = true;
    if (d.el) d.el.style.opacity = "0.35";
    if (d.touch) navigator.vibrate?.(15);
    show(d, x, y);
  };

  const end = (d: Drag, e: PointerEvent | null) => {
    window.clearTimeout(d.timer);
    drag.current = null;
    if (e) swallowClick();
    if (!e) { if (d.el) d.el.style.opacity = ""; setGhost(null); return; }
    if (!d.active) {
      // A tap or click.
      if (d.b) return set({ mode: "edit", b: d.b });
      const a = Math.min(23 * 60, snap(minAt(e.clientY, d.col), (n) => Math.floor(n / 2) * 2));
      const g: Ghost = { date: d.col.dataset.day!, a, z: a + 60, kind: "NEW", ...place(d.col) };
      setGhost(g);
      return set({ mode: "new", date: g.date, from: g.a, to: g.z });
    }
    const g = d.ghost!;
    if (d.mode === "create") return set({ mode: "new", date: g.date, from: g.a, to: g.z });
    const b = d.b!;
    if (g.date === b.date && g.a === b.from && g.z === b.to) { if (d.el) d.el.style.opacity = ""; return setGhost(null); }
    start(async () => {
      await moveCalendarBlock(b.id!, g.date, g.a, g.z);
      reload();
    });
  };

  // Clear the moved block's ghost once the refreshed grid arrives.
  useEffect(() => { setGhost((g) => (g && g.kind !== "NEW" ? null : g)); ref.current?.querySelectorAll<HTMLElement>("[data-block]").forEach((el) => (el.style.opacity = "")); }, [children]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const t = e.target as HTMLElement;
    const blockEl = t.closest<HTMLElement>("[data-block]");
    if (!blockEl && t.closest("a,button,input,select,label")) return;
    const col = t.closest<HTMLElement>("[data-day]");
    if (!col) return;
    const b = blockEl ? (JSON.parse(blockEl.dataset.block!) as BlockDraft) : undefined;
    const m = minAt(e.clientY, col);
    const touch = e.pointerType !== "mouse";
    const d: Drag = {
      mode: b ? (t.closest("[data-resize]") ? "resize" : "move") : "create",
      touch, active: false, x0: e.clientX, y0: e.clientY, col, anchor: snap(m, Math.floor), grab: b ? m - b.from : 0, b,
      el: blockEl ? (blockEl.closest<HTMLElement>("[data-shape]") ?? blockEl) : undefined,
    };
    if (b?.allDay && d.mode !== "create") d.mode = "move";
    drag.current = d;
    if (touch) d.timer = window.setTimeout(() => { if (drag.current === d && !b?.allDay) begin(d, d.x0, d.y0); }, 380);
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId || drag.current !== d) return;
      const dist = Math.hypot(ev.clientX - d.x0, ev.clientY - d.y0);
      if (!d.active) {
        if (d.touch) { if (dist > 8) { cleanup(); end(d, null); } return; }
        if (dist < 5 || b?.allDay) return;
        begin(d, ev.clientX, ev.clientY);
      }
      show(d, ev.clientX, ev.clientY);
    };
    const up = (ev: PointerEvent) => { if (ev.pointerId !== e.pointerId) return; cleanup(); if (drag.current === d) end(d, ev); };
    const cancel = (ev: PointerEvent) => { if (ev.pointerId !== e.pointerId) return; cleanup(); if (drag.current === d) end(d, null); };
    const cleanup = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", cancel); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-block]");
    if (el && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); set({ mode: "edit", b: JSON.parse(el.dataset.block!) }); }
  };

  const y = (m: number) => (m / 60 - startH) * px;
  return (
    <div ref={ref} className={`relative select-none [-webkit-touch-callout:none] ${className ?? ""}`} style={style} onPointerDown={onPointerDown} onKeyDown={onKeyDown}>
      {children}
      {ghost && (
        <div className={`pointer-events-none absolute z-20 overflow-hidden rounded-md px-1.5 py-1 text-[11px] leading-snug shadow-lg ring-1 ring-white ${GHOST[ghost.kind ?? "NEW"]}`} style={{ left: ghost.left + 2, width: ghost.width - 4, top: y(ghost.a), height: Math.max(16, y(ghost.z) - y(ghost.a) - 1) }}>
          {ghost.label && <div className="truncate font-bold">{ghost.label}</div>}
          <div className={ghost.label ? "truncate" : "truncate font-semibold"}>{range(ghost.a, ghost.z)}</div>
        </div>
      )}
    </div>
  );
}

/** Opens a saved block for editing (Agenda rows). */
export function BlockButton({ b, className, style, children }: { b: BlockDraft; className?: string; style?: React.CSSProperties; children: React.ReactNode }) {
  const { set } = useContext(Ctx);
  return <button type="button" className={className} style={style} onClick={() => set({ mode: "edit", b })}>{children}</button>;
}

/** "+" in the calendar header (and the only way to add from Agenda view). */
export function AddButton({ date }: { date: string }) {
  const { set } = useContext(Ctx);
  return <button type="button" onClick={() => set({ mode: "new", date, from: 9 * 60, to: 10 * 60 })} className="rounded-full p-1.5 hover:bg-slate-100" aria-label="Add"><Icon name="plus" /></button>;
}

/** Opens the weekly open/closed schedule. */
export function HoursButton() {
  const { set } = useContext(Ctx);
  return <button type="button" onClick={() => set({ mode: "hours" })} className="rounded px-3 py-1.5 text-sm font-medium shadow-[0_1px_3px_rgba(0,0,0,0.2)] hover:bg-slate-50">Hours</button>;
}
