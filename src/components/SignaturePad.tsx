"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { signInspection } from "@/lib/inspections";

/** Customer signs with a finger on the phone; saved as a small PNG on the inspection. */
export function SignaturePad({ inspectionId, defaultName }: { inspectionId: string; defaultName: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [empty, setEmpty] = useState(true);
  const [name, setName] = useState(defaultName);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const c = canvas.current!;
    const r = c.getBoundingClientRect();
    c.width = Math.round(r.width * 2);
    c.height = Math.round(r.height * 2);
    const ctx = c.getContext("2d")!;
    ctx.scale(2, 2);
    ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#09090b";
  }, []);

  const pos = (e: React.PointerEvent) => { const r = canvas.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
  const clear = () => { const c = canvas.current!; c.getContext("2d")!.clearRect(0, 0, c.width, c.height); setEmpty(true); };

  return (
    <div>
      <div className="relative rounded-md border border-slate-300 bg-white">
        <canvas
          ref={canvas}
          className="h-36 w-full touch-none"
          onPointerDown={(e) => { drawing.current = true; canvas.current!.setPointerCapture(e.pointerId); const ctx = canvas.current!.getContext("2d")!; const [x, y] = pos(e); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 0.1, y + 0.1); ctx.stroke(); setEmpty(false); }}
          onPointerMove={(e) => { if (!drawing.current) return; const ctx = canvas.current!.getContext("2d")!; const [x, y] = pos(e); ctx.lineTo(x, y); ctx.stroke(); }}
          onPointerUp={() => { drawing.current = false; }}
        />
        <div className="pointer-events-none absolute inset-x-4 bottom-7 border-b border-slate-300" />
        {empty && <span className="pointer-events-none absolute bottom-2 left-4 text-xs text-muted">Customer signs here</span>}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Customer name" className="input min-w-0 flex-1" />
        <button type="button" className="btn-ghost" onClick={clear}>Clear</button>
        <button
          type="button"
          className="btn-primary"
          disabled={empty || busy}
          onClick={async () => {
            setBusy(true);
            try {
              // Shrink to a 600px-wide PNG so it stays a few KB
              const src = canvas.current!;
              const out = document.createElement("canvas");
              out.width = 600; out.height = Math.round((600 * src.height) / src.width);
              out.getContext("2d")!.drawImage(src, 0, 0, out.width, out.height);
              await signInspection({ id: inspectionId, name, dataUrl: out.toDataURL("image/png") });
              router.refresh();
            } finally { setBusy(false); }
          }}
        >
          {busy ? "Saving…" : "Save signature"}
        </button>
      </div>
    </div>
  );
}
