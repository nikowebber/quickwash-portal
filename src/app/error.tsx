"use client";
import { useEffect } from "react";
import { isStaleDeploy } from "@/lib/staleDeploy";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const stale = isStaleDeploy(error);
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="card max-w-sm p-6 text-center">
        <h1 className="text-lg font-semibold text-ink">{stale ? "The portal was just updated" : "Something went wrong"}</h1>
        <p className="mt-2 text-sm text-muted">
          {stale
            ? "This page was opened before the latest update, so it couldn't save. Reload to get the new version, then try again."
            : "Try again. If it keeps happening, reload the page."}
        </p>
        <div className="mt-5 flex justify-center gap-2">
          {stale ? (
            <button type="button" className="btn-primary" onClick={() => window.location.reload()}>Reload page</button>
          ) : (
            <>
              <button type="button" className="btn-primary" onClick={() => reset()}>Try again</button>
              <button type="button" className="btn-ghost" onClick={() => window.location.reload()}>Reload</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
