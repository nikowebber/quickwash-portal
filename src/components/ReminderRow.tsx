"use client";
import { useState, useTransition } from "react";
import { setJobReminder, setReminderDefault } from "@/lib/textActions";
import { Icon } from "./Icon";

/**
 * One row of Urable's Reminders list: name with an info button, an "Automatic Deployment" switch,
 * an eye that shows the message, and (on a job) a manual Send.
 * Without `jobId` the switch sets the default in Preferences; with it, the switch overrides the default for that job.
 */
export function ReminderRow({ rkey, label, info, body, on, jobId, defaultOn, overridden, note, send, disabled }: {
  rkey: string; label: string; info: string; body: string; on: boolean;
  jobId?: string; defaultOn?: boolean; overridden?: boolean; note?: React.ReactNode; send?: React.ReactNode; disabled?: boolean;
}) {
  const [value, setValue] = useState(on);
  const [custom, setCustom] = useState(Boolean(overridden));
  const [showInfo, setShowInfo] = useState(false);
  const [preview, setPreview] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);

  const save = (next: boolean | null) => {
    const shown = next ?? Boolean(defaultOn);
    const before = { value, custom };
    setValue(shown);
    setCustom(next !== null);
    setError(false);
    start(async () => {
      const r = jobId ? await setJobReminder(jobId, rkey, next) : await setReminderDefault(rkey, shown);
      if (!r.ok) { setValue(before.value); setCustom(before.custom); setError(true); }
    });
  };
  // On a job, flipping the switch back to the default's value just goes back to following the default.
  const flip = () => save(jobId ? (!value === defaultOn ? null : !value) : !value);

  return (
    <div className="flex items-start gap-3 border-t border-slate-100 px-4 py-3">
      <Icon name="chat" className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-[15px]">
          {label}
          <button type="button" onClick={() => setShowInfo((v) => !v)} aria-label={`About ${label}`} title={info} className="rounded-full text-slate-500 hover:text-ink">
            <Icon name="info" className="h-4 w-4" />
          </button>
        </div>
        {showInfo && <p className="mt-0.5 text-xs text-muted">{info}</p>}
        <label className="mt-1.5 flex w-fit cursor-pointer items-center gap-3 text-sm text-muted">
          Automatic Deployment
          <button type="button" role="switch" aria-checked={value} aria-label={`${label} automatic deployment`} disabled={pending || disabled} onClick={flip} className="switch" />
        </label>
        {jobId && custom && (
          <p className="mt-1 text-xs text-muted">
            Changed for this job (default is {defaultOn ? "on" : "off"}).{" "}
            <button type="button" onClick={() => save(null)} disabled={pending} className="underline hover:text-ink">Use default</button>
          </p>
        )}
        {error && <p className="mt-1 text-xs text-rose-600">Couldn&apos;t save. Try again.</p>}
        {note}
        {preview && <p className="mt-2 whitespace-pre-line [overflow-wrap:anywhere] rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">{body}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {send}
        <button type="button" onClick={() => setPreview((v) => !v)} aria-label={`${preview ? "Hide" : "Preview"} ${label}`} aria-pressed={preview} className={`rounded-full p-2 hover:bg-slate-100 ${preview ? "text-ink" : "text-slate-500"}`}>
          <Icon name="eye" className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
