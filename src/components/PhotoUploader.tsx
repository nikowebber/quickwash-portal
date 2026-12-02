"use client";
import { useRef, useState } from "react";
import { uploadPhotos } from "@/lib/photos";
import { Icon } from "./Icon";

/** Shrinks a photo to max 1600px JPEG in the browser so uploads stay small. */
async function shrink(file: File): Promise<File> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const blob: Blob = await new Promise((r) => canvas.toBlob((b) => r(b!), "image/jpeg", 0.8));
  return new File([blob], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" });
}

export function PhotoUploader({ jobId, dark = false }: { jobId: string; dark?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState("before");
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select value={kind} onChange={(e) => setKind(e.target.value)} className={dark ? "rounded-lg border border-white/15 bg-transparent px-3 py-2 text-sm" : "input w-auto"}>
        <option value="before">Before</option>
        <option value="after">After</option>
        <option value="damage">Damage</option>
        <option value="other">Other</option>
      </select>
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className={dark ? "flex items-center gap-2 rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-ink" : "btn-primary"}>
        <Icon name="camera" className="h-4 w-4" /> {busy ? "Uploading…" : "Add photos"}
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
          setBusy(true);
          // one request per photo: Vercel caps request bodies at 4.5 MB
          for (const f of files) {
            const fd = new FormData();
            fd.set("jobId", jobId);
            fd.set("kind", kind);
            fd.append("photo", await shrink(f));
            await uploadPhotos(fd);
          }
          setBusy(false);
          e.target.value = "";
        }}
      />
    </div>
  );
}
