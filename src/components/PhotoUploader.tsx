"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { uploadPhotos } from "@/lib/photos";
import { shrinkImage } from "@/lib/shrinkImage";
import { isStaleDeploy } from "@/lib/staleDeploy";
import { Icon } from "./Icon";

/** Add photos to a job. With inspectionId the photos belong to that inspection (its kind is used); with kind the picker is hidden. */
export function PhotoUploader({ jobId, dark = false, inspectionId, kind: fixedKind, label = "Add photos", className }: { jobId: string; dark?: boolean; inspectionId?: string; kind?: string; label?: string; className?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [picked, setKind] = useState("before");
  const kind = fixedKind ?? picked;
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ text: string; stale?: boolean } | null>(null);
  return (
    <div className="relative flex flex-wrap items-center gap-2">
      {!inspectionId && !fixedKind && (
        <select value={kind} onChange={(e) => setKind(e.target.value)} className={dark ? "rounded-lg border border-white/15 bg-transparent px-3 py-2 text-sm" : "input w-auto"}>
          <option value="before">Before</option>
          <option value="after">After</option>
          <option value="damage">Damage</option>
          <option value="other">Other</option>
        </select>
      )}
      <button type="button" disabled={Boolean(busy)} onClick={() => input.current?.click()} className={className ?? (dark ? "flex items-center gap-2 rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-ink" : "btn-primary")}>
        <Icon name="camera" className="h-4 w-4" /> {busy ?? label}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={async (e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = ""; // so picking the same photo again still fires
          if (!files.length) return;
          setError(null);
          let failed = 0;
          try {
            // one request per photo: Vercel caps request bodies at 4.5 MB
            for (const [i, f] of files.entries()) {
              setBusy(files.length > 1 ? `Uploading ${i + 1} of ${files.length}…` : "Uploading…");
              const fd = new FormData();
              fd.set("jobId", jobId);
              fd.set("kind", kind);
              if (inspectionId) fd.set("inspectionId", inspectionId);
              let photo: File;
              try { photo = await shrinkImage(f); } catch { failed++; continue; }
              fd.append("photo", photo);
              await uploadPhotos(fd);
            }
            if (failed) setError({ text: failed === files.length ? "Couldn't read that photo." : `${failed} of ${files.length} photos couldn't be read.` });
          } catch (err) {
            console.error(err);
            setError(isStaleDeploy(err) ? { text: "Portal was updated.", stale: true } : { text: "Upload failed. Try again." });
          } finally {
            setBusy(null);
            router.refresh();
          }
        }}
      />
      {error && (
        <p role="alert" className="absolute right-0 top-full z-10 mt-1 flex w-max max-w-64 items-center gap-2 rounded-md bg-white px-3 py-2 text-sm text-rose-600 shadow-lg ring-1 ring-black/5">
          <span>{error.text}</span>
          {error.stale ? (
            <button type="button" className="font-semibold text-ink underline" onClick={() => window.location.reload()}>Reload</button>
          ) : (
            <button type="button" aria-label="Dismiss" className="text-muted" onClick={() => setError(null)}>✕</button>
          )}
        </p>
      )}
    </div>
  );
}
