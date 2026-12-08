"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { addMark, deleteMark } from "@/lib/inspections";
import { uploadPhotos } from "@/lib/photos";
import { shrinkImage } from "@/lib/shrinkImage";
import { DAMAGE_TYPES, damageType } from "@/lib/inspectionTypes";
import { Icon } from "./Icon";

export type Mark = { id: string; x: number; y: number; type: string; note: string | null; createdBy: string | null; photos: string[] };

const W = 200;
const H = 300;
const LINE = "#52525b";
const FILL = "#f4f4f5";
const GLASS = "#dbeafe";

/** The car outline: front, driver side, top, passenger side and rear on one sheet, like a paper check-in form. */
function Outline() {
  return (
    <g stroke={LINE} strokeWidth={1.1} strokeLinejoin="round" fill={FILL}>
      {/* front */}
      <path d="M80 20 L86 8 H114 L120 20 Z" fill={GLASS} />
      <rect x={66} y={20} width={68} height={17} rx={5} />
      <ellipse cx={75} cy={27} rx={5} ry={3} fill="#fff" />
      <ellipse cx={125} cy={27} rx={5} ry={3} fill="#fff" />
      <rect x={89} y={25} width={22} height={7} rx={2} fill="#e4e4e7" />
      <rect x={69} y={37} width={10} height={5} rx={1.5} fill="#3f3f46" />
      <rect x={121} y={37} width={10} height={5} rx={1.5} fill="#3f3f46" />

      {/* top view */}
      <rect x={58} y={78} width={7} height={26} rx={2.5} fill="#3f3f46" />
      <rect x={135} y={78} width={7} height={26} rx={2.5} fill="#3f3f46" />
      <rect x={58} y={194} width={7} height={26} rx={2.5} fill="#3f3f46" />
      <rect x={135} y={194} width={7} height={26} rx={2.5} fill="#3f3f46" />
      <rect x={63} y={56} width={74} height={188} rx={26} />
      <ellipse cx={59} cy={121} rx={4} ry={2.5} />
      <ellipse cx={141} cy={121} rx={4} ry={2.5} />
      <path d="M70 96 Q100 88 130 96" fill="none" />
      <path d="M72 108 Q100 98 128 108 L124 132 Q100 126 76 132 Z" fill={GLASS} />
      <rect x={76} y={135} width={48} height={60} rx={6} />
      <path d="M76 198 Q100 204 124 198 L128 216 Q100 224 72 216 Z" fill={GLASS} />
      <path d="M70 228 Q100 236 130 228" fill="none" />

      {/* driver side (front at the top) */}
      <path d="M40 104 L47 116 V186 L40 200 Z" fill={GLASS} />
      <path d="M18 64 Q18 56 26 56 H38 Q40 56 40 64 V236 Q40 244 32 244 H26 Q18 244 18 236 Z" />
      <line x1={40} y1={152} x2={47} y2={152} />
      <circle cx={18} cy={88} r={11} fill="#3f3f46" />
      <circle cx={18} cy={88} r={5} fill="#d4d4d8" />
      <circle cx={18} cy={212} r={11} fill="#3f3f46" />
      <circle cx={18} cy={212} r={5} fill="#d4d4d8" />
      <line x1={22} y1={152} x2={38} y2={152} strokeWidth={0.8} />

      {/* passenger side */}
      <path d="M160 104 L153 116 V186 L160 200 Z" fill={GLASS} />
      <path d="M182 64 Q182 56 174 56 H162 Q160 56 160 64 V236 Q160 244 168 244 H174 Q182 244 182 236 Z" />
      <line x1={160} y1={152} x2={153} y2={152} />
      <circle cx={182} cy={88} r={11} fill="#3f3f46" />
      <circle cx={182} cy={88} r={5} fill="#d4d4d8" />
      <circle cx={182} cy={212} r={11} fill="#3f3f46" />
      <circle cx={182} cy={212} r={5} fill="#d4d4d8" />
      <line x1={162} y1={152} x2={178} y2={152} strokeWidth={0.8} />

      {/* rear */}
      <path d="M80 270 L86 258 H114 L120 270 Z" fill={GLASS} />
      <rect x={66} y={270} width={68} height={17} rx={5} />
      <rect x={69} y={275} width={11} height={5} rx={1.5} fill="#fecaca" />
      <rect x={120} y={275} width={11} height={5} rx={1.5} fill="#fecaca" />
      <rect x={90} y={277} width={20} height={6} rx={1} fill="#fff" />
      <rect x={69} y={287} width={10} height={5} rx={1.5} fill="#3f3f46" />
      <rect x={121} y={287} width={10} height={5} rx={1.5} fill="#3f3f46" />
    </g>
  );
}

function Labels() {
  return (
    <g fill="#a1a1aa" fontSize={6} fontWeight={600} textAnchor="middle" style={{ letterSpacing: 0.6 }}>
      <text x={100} y={50}>FRONT</text>
      <text x={100} y={254}>TOP</text>
      <text x={29} y={256}>DRIVER</text>
      <text x={171} y={256}>PASSENGER</text>
      <text x={100} y={299}>REAR</text>
    </g>
  );
}

export function VehicleDiagram({ inspectionId, jobId, marks, readOnly = false, canDelete = true }: { inspectionId: string; jobId: string; marks: Mark[]; readOnly?: boolean; canDelete?: boolean }) {
  const router = useRouter();
  const svg = useRef<SVGSVGElement>(null);
  const [draft, setDraft] = useState<{ x: number; y: number } | null>(null);
  const [type, setType] = useState<string>("scratch");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<Mark | null>(null);

  function place(e: React.MouseEvent<SVGSVGElement>) {
    if (readOnly || busy) return;
    const s = svg.current!;
    const pt = s.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(s.getScreenCTM()!.inverse());
    setDraft({ x: (p.x / W) * 100, y: (p.y / H) * 100 });
    setNote(""); setPhoto(null);
  }

  async function save() {
    if (!draft) return;
    setBusy(true);
    try {
      const markId = await addMark({ inspectionId, x: draft.x, y: draft.y, type, note });
      if (photo) {
        const fd = new FormData();
        fd.set("jobId", jobId); fd.set("inspectionId", inspectionId); fd.set("markId", markId);
        fd.append("photo", await shrinkImage(photo));
        await uploadPhotos(fd);
      }
      setDraft(null);
      router.refresh();
    } finally { setBusy(false); }
  }

  return (
    <div>
      <div className="relative mx-auto max-w-[360px]">
        <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className={`w-full select-none ${readOnly ? "" : "cursor-crosshair"}`} onClick={place} role="img" aria-label="Vehicle diagram">
          <Outline />
          <Labels />
          {marks.map((m) => {
            const d = damageType(m.type);
            return (
              <g key={m.id} transform={`translate(${(m.x / 100) * W} ${(m.y / 100) * H})`} className="cursor-pointer" onClick={(e) => { e.stopPropagation(); setOpen(m); }}>
                <circle r={6.5} fill={d.color} stroke="#fff" strokeWidth={1.4} />
                <text y={2.2} fontSize={d.letter.length > 1 ? 5 : 6.5} fontWeight={700} textAnchor="middle" fill="#fff">{d.letter}</text>
              </g>
            );
          })}
          {draft && <circle cx={(draft.x / 100) * W} cy={(draft.y / 100) * H} r={6.5} fill="none" stroke={damageType(type).color} strokeWidth={2} strokeDasharray="2 1.5" />}
        </svg>
        {!readOnly && !marks.length && !draft && <p className="pointer-events-none absolute inset-x-0 top-[45%] text-center text-xs text-muted">Tap the car where there&apos;s damage</p>}
      </div>

      {draft && (
        <Sheet onClose={() => setDraft(null)} title="Mark damage">
          <div className="grid grid-cols-3 gap-2">
            {DAMAGE_TYPES.map((d) => (
              <button key={d.key} type="button" onClick={() => setType(d.key)} className={`flex items-center gap-2 rounded-md border px-2 py-2 text-left text-sm ${type === d.key ? "border-ink bg-slate-50 font-semibold" : "border-slate-200"}`}>
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white" style={{ background: d.color }}>{d.letter}</span>{d.label}
              </button>
            ))}
          </div>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional), e.g. 2 inch scratch, customer aware" className="input mt-3 w-full" />
          <label className="mt-3 flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-slate-300 px-3 py-2.5 text-sm text-muted">
            <Icon name="camera" className="h-4 w-4" />{photo ? <span className="truncate text-ink">{photo.name}</span> : "Add a close-up photo (optional)"}
            <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
          </label>
          <div className="mt-4 flex gap-2">
            <button type="button" className="btn-ghost flex-1" onClick={() => setDraft(null)}>Cancel</button>
            <button type="button" className="btn-primary flex-1" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save mark"}</button>
          </div>
        </Sheet>
      )}

      {open && (
        <Sheet onClose={() => setOpen(null)} title={damageType(open.type).label}>
          {open.note && <p className="text-[15px]">{open.note}</p>}
          <p className="mt-1 text-xs text-muted">Marked by {open.createdBy ?? "Team"}</p>
          {open.photos.length > 0 && (
            <div className="mt-3 grid grid-cols-3 gap-2">
              {open.photos.map((id) => <a key={id} href={`/api/photos/${id}`} target="_blank"><img src={`/api/photos/${id}`} alt="Damage close-up" className="aspect-square w-full rounded object-cover" /></a>)}
            </div>
          )}
          {!readOnly && canDelete && (
            <form action={async (fd) => { await deleteMark(fd); setOpen(null); router.refresh(); }} className="mt-4">
              <input type="hidden" name="id" value={open.id} />
              <button className="btn-ghost w-full text-rose-600"><Icon name="trash" className="h-4 w-4" /> Remove mark</button>
            </form>
          )}
        </Sheet>
      )}
    </div>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div className="pb-safe w-full max-w-md rounded-t-2xl bg-white p-4 shadow-xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-semibold">{title}</h3>
          <button type="button" onClick={onClose} className="rounded-full p-1 hover:bg-slate-100" aria-label="Close"><Icon name="close" className="h-5 w-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
