import { Icon } from "./Icon";

export type PipelineStep = { key: string; label: string; dot: string; dark?: boolean };

/**
 * A row of steps (job status, customer stage). The current step is filled in its color.
 * With `progress`, earlier steps get a check. With `action`, tapping a step saves it.
 */
export function Pipeline({ steps, current, id, field, action, progress = false }: {
  steps: readonly PipelineStep[]; current: string; id?: string; field?: string; action?: (fd: FormData) => Promise<unknown>; progress?: boolean;
}) {
  const idx = steps.findIndex((s) => s.key === current);
  return (
    <div className="flex gap-1 rounded-xl border border-slate-200/80 bg-white p-1 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      {steps.map((s, i) => {
        const on = i === idx, done = progress && i < idx;
        const cls = `flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg px-1 py-2 text-[13px] font-semibold transition sm:text-sm ${
          on ? `${s.dot} ${s.dark ? "text-ink" : "text-white"} shadow-sm` : done ? "text-ink hover:bg-slate-50" : "text-muted hover:bg-slate-50 hover:text-ink"}`;
        const body = <>
          {done ? <Icon name="check" className="h-4 w-4 shrink-0 text-ok" /> : !on && <span className={`hidden h-2 w-2 shrink-0 rounded-full sm:block ${s.dot} opacity-60`} />}
          <span className="truncate">{s.label}</span>
        </>;
        if (!action || !id || !field) return <div key={s.key} className={cls}>{body}</div>;
        return (
          <form key={s.key} action={action as (fd: FormData) => Promise<void>} className="contents">
            <input type="hidden" name="id" value={id} /><input type="hidden" name={field} value={s.key} />
            <button className={cls} aria-pressed={on} title={`Mark as ${s.label}`}>{body}</button>
          </form>
        );
      })}
    </div>
  );
}
