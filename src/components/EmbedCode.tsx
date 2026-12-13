"use client";
import { useState } from "react";
import { Icon } from "./Icon";

/** Copyable website snippet for the booking form. */
export function EmbedCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); }
  };
  return (
    <div className="space-y-2">
      <textarea readOnly value={code} rows={2} onFocus={(e) => e.currentTarget.select()} className="input w-full resize-none font-mono text-xs" aria-label="Embed code" />
      <button type="button" onClick={copy} className="btn-ghost inline-flex items-center gap-1.5"><Icon name="copy" className="h-4 w-4" />{copied ? "Copied" : "Copy code"}</button>
    </div>
  );
}
