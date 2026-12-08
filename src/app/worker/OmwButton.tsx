"use client";
import { useState } from "react";
import { onMyWay } from "./actions";

/** With texting connected the text goes out from the app; otherwise it opens Messages with the text filled in. */
export function OmwButton({ jobId, href, live }: { jobId: string; href?: string; live?: boolean }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [err, setErr] = useState("");
  return (
    <div className="contents">
      <button
        type="button"
        disabled={state === "sending"}
        className="w-full rounded-lg bg-ink py-3 text-center text-sm font-medium text-white disabled:opacity-60"
        onClick={async () => {
          if (!live) {
            if (href) window.location.href = href;
            await onMyWay(jobId);
            return;
          }
          setState("sending");
          const r = await onMyWay(jobId);
          if (r.texted) setState("sent");
          else { setState("error"); setErr(r.error ?? "Didn't send"); }
        }}
      >
        {state === "sending" ? "Sending…" : state === "sent" ? "Text sent ✓" : "On my way"}
      </button>
      {state === "error" && (
        <p className="col-span-3 text-xs text-rose-600">
          {err} {href && <a href={href} className="underline">Text from your phone instead</a>}
        </p>
      )}
    </div>
  );
}
