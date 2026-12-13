"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { uploadPhotos } from "@/lib/photos";
import { shrinkImage } from "@/lib/shrinkImage";
import { Icon } from "./Icon";

/** Add photos to a job. With inspectionId the photos belong to that inspection (its kind is used); with kind the picker is hidden. */
export function PhotoUploader({ jobId, dark = false, inspectionId, kind: fixedKind, label = "Add photos", className }: { jobId: string; dark?: boolean; inspectionId?: string; kind?: string; label?: string; className?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [picked, setKind] = useState("before");
  const kind = fixedKind ?? picked;
  const [busy, setBusy] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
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
          if (!files.length) return;
          // one request per photo: Vercel caps request bodies at 4.5 MB
          for (const [i, f] of files.entries()) {
            setBusy(files.length > 1 ? `Uploading ${i + 1} of ${files.length}…` : "Uploading…");
            const fd = new FormData();
            fd.set("jobId", jobId);
            fd.set("kind", kind);
            if (inspectionId) fd.set("inspectionId", inspectionId);
            try { fd.append("photo", await shrinkImage(f)); } catch { continue; }
            await uploadPhotos(fd);
          }
          setBusy(null);
          e.target.value = "";
          router.refresh();
        }}
      />
    </div>
  );
}
