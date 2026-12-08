"use client";
import { useEffect, useRef, useState } from "react";
import { money } from "@/lib/format";
import type { Chart } from "@/lib/reports";

/** Series colors in fixed order (validated categorical pair: blue, orange). Text stays in text colors. */
export const SERIES = ["#257de0", "#f47230"];

const H = 240;
const PAD = { l: 58, r: 8, t: 14 };

/** Y-axis step of 1, 2 or 5 × 10^n giving about four gridlines (whole numbers for counts). */
function niceStep(max: number, isMoney: boolean) {
  const raw = Math.max(max, isMoney ? 100 : 1) / 4;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  for (const m of [1, 2, 5, 10]) if (m * p >= raw) return Math.max(isMoney ? 100 : 1, m * p);
  return 10 * p;
}

const tick = (v: number, isMoney: boolean) => {
  if (!isMoney) return Number.isInteger(v) ? String(v) : v.toFixed(1);
  const d = v / 100;
  return d >= 1000 ? `$${Math.round(d / 100) / 10}k` : `$${Math.round(d)}`;
};
const fmt = (v: number, isMoney: boolean) => (isMoney ? money(v) : String(v));

/**
 * Grouped bars (one bar per series in each group), anchored to the baseline with rounded tops.
 * Hover a group for its values. Wide ranges scroll sideways instead of squeezing the bars.
 */
export function BarChart({ chart }: { chart: Chart }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.floor(el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const n = chart.labels.length;
  const k = chart.series.length;
  const W = Math.max(width || 600, PAD.l + PAD.r + n * (k * 6 + 4));
  const longest = Math.max(0, ...chart.labels.map((l) => l.length));
  const rotate = n > 8 || (longest > 12 && n > 4);
  const B = rotate ? Math.min(90, 16 + Math.min(16, longest) * 5) : 26;
  const ih = H - PAD.t - B;
  const step = (W - PAD.l - PAD.r) / Math.max(1, n);
  const barW = Math.max(3, Math.min(28, (step - 4) / k - 2));
  const step0 = niceStep(Math.max(0, ...chart.series.flatMap((s) => s.values)), chart.money);
  const max = step0 * Math.max(1, Math.ceil(Math.max(0, ...chart.series.flatMap((s) => s.values)) / step0));
  const y = (v: number) => PAD.t + ih - (v / max) * ih;
  const ticks = Array.from({ length: Math.round(max / step0) + 1 }, (_, i) => i * step0);
  const every = Math.max(1, Math.ceil(n / (W / 22)));
  const empty = chart.series.every((s) => s.values.every((v) => !v));

  return (
    <figure className="min-w-0">
      <figcaption className="mb-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <span className="text-sm font-medium text-ink">{chart.title}</span>
        {k > 1 && (
          <span className="flex gap-3 text-xs text-muted">
            {chart.series.map((s, i) => <span key={s.name} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: SERIES[i] }} />{s.name}</span>)}
          </span>
        )}
      </figcaption>
      <div ref={box} className="overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-none" role="img" aria-label={chart.title}>
          <text x={12} y={PAD.t + ih / 2} transform={`rotate(-90 12 ${PAD.t + ih / 2})`} textAnchor="middle" className="fill-[#8f8f8f] text-[11px]">{chart.axis}</text>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke={t ? "#f0f0f0" : "#d4d4d4"} strokeWidth={1} />
              <text x={PAD.l - 8} y={y(t) + 4} textAnchor="end" className="fill-[#8f8f8f] text-[11px]">{tick(t, chart.money)}</text>
            </g>
          ))}
          {chart.labels.map((label, i) => {
            const gx = PAD.l + i * step;
            const x0 = gx + (step - (k * barW + (k - 1) * 2)) / 2;
            const tip = `${chart.long[i]}\n${chart.series.map((s) => `${s.name}: ${fmt(s.values[i], chart.money)}`).join("\n")}`;
            return (
              <g key={i} className="group">
                <title>{tip}</title>
                <rect x={gx} y={PAD.t} width={step} height={ih} className="fill-transparent group-hover:fill-black/[0.04]" />
                {chart.series.map((s, si) => {
                  const v = s.values[i];
                  if (!v) return null;
                  const x = x0 + si * (barW + 2);
                  const top = y(v);
                  const h = PAD.t + ih - top;
                  const r = Math.min(4, barW / 2, h);
                  return <path key={si} d={`M${x},${PAD.t + ih} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${PAD.t + ih} Z`} fill={SERIES[si]} />;
                })}
                {i % every === 0 && (
                  rotate
                    ? <text x={gx + step / 2} y={PAD.t + ih + 12} transform={`rotate(-40 ${gx + step / 2} ${PAD.t + ih + 12})`} textAnchor="end" className="fill-[#6f6f6f] text-[11px]">{label.length > 16 ? `${label.slice(0, 15)}…` : label}</text>
                    : <text x={gx + step / 2} y={H - 8} textAnchor="middle" className="fill-[#6f6f6f] text-[11px]">{label}</text>
                )}
              </g>
            );
          })}
          {empty && <text x={(PAD.l + W) / 2} y={PAD.t + ih / 2} textAnchor="middle" className="fill-[#8f8f8f] text-[13px]">Nothing in this range</text>}
        </svg>
      </div>
    </figure>
  );
}
