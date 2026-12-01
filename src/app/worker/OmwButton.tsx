"use client";
import { workerStatus } from "./actions";

export function OmwButton({ jobId, href }: { jobId: string; href?: string }) {
  return (
    <button
      type="button"
      className="w-full rounded-xl border border-sky/50 bg-sky/15 py-3 text-center text-sm text-sky"
      onClick={async () => {
        const fd = new FormData();
        fd.set("id", jobId);
        fd.set("step", "omw");
        if (href) window.location.href = href;
        await workerStatus(fd);
      }}
    >
      On my way
    </button>
  );
}
