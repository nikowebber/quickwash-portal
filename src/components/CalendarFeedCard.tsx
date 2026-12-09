"use client";
import { useState } from "react";
import { resetCalendarLink } from "@/lib/calendarActions";
import { ConfirmButton } from "./ConfirmButton";
import { Icon } from "./Icon";

/** "Add to Google Calendar" + copyable private feed link + make-a-new-link. Used on Integrations and the crew app. */
export function CalendarFeedCard({ google, webcal, https, owner }: { google: string; webcal: string; https: string; owner: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(https); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); }
  };
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap gap-2">
        <a href={google} target="_blank" rel="noopener noreferrer" className="btn-primary inline-flex items-center gap-2"><Icon name="calendar" className="h-4 w-4" />Add to Google Calendar</a>
        <a href={webcal} className="btn-ghost">iPhone / Apple Calendar</a>
      </div>
      <div>
        <div className="label mb-1">Your private calendar link</div>
        <div className="flex gap-2">
          <input readOnly value={https} onFocus={(e) => e.currentTarget.select()} className="input min-w-0 flex-1 font-mono text-xs" aria-label="Calendar link" />
          <button type="button" onClick={copy} className="btn-ghost inline-flex shrink-0 items-center gap-1.5"><Icon name="copy" className="h-4 w-4" />{copied ? "Copied" : "Copy"}</button>
        </div>
        <p className="mt-1 text-xs text-slate-500">Anyone with this link can see {owner ? "every job" : "your jobs"}, including customer names, phones and addresses. Don&apos;t share it.</p>
      </div>
      <form action={resetCalendarLink}>
        <ConfirmButton message="Make a new calendar link? The old one stops working, so you'll need to add the new one to Google Calendar again (and remove the old calendar there)." className="text-xs font-medium text-slate-500 underline underline-offset-2 hover:text-ink">Make a new link (stops the old one)</ConfirmButton>
      </form>
    </div>
  );
}
