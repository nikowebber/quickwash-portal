"use client";
import { workerStatus } from "./actions";

export function OmwButton({ jobId, href }: { jobId: string; href?: string }) {
  return (
    <button
      type="button"
      className="w-full rounded-lg bg-ink py-3 text-center text-sm font-medium text-white"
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
