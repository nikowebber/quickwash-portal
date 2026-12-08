import { money } from "@/lib/format";
import type { Bar } from "@/lib/reports";

const W = 720;
const H = 220;
const PAD = { l: 52, r: 8, t: 12, b: 26 };

/** Round numbers for the y axis: 1, 2, 2.5 or 5 × 10^n. */
function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

const short = (cents: number, isMoney: boolean) => {
  if (!isMoney) return String(Math.round(cents));
  const d = cents / 100;
  return d >= 1000 ? `$${Math.round(d / 100) / 10}k` : `$${Math.round(d)}`;
};

/** Bars with a top-rounded end, anchored to the baseline. Hover a column for its value. */
export function BarChart({ bars, isMoney }: { bars: Bar[]; isMoney: boolean }) {
  const max = niceMax(Math.max(0, ...bars.map((b) => b.value)));
  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const step = iw / Math.max(1, bars.length);
  const bw = Math.max(2, Math.min(36, step - 2));
  const every = Math.ceil(bars.length / 12);
  const y = (v: number) => PAD.t + ih - (v / max) * ih;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Chart">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke={t ? "#f0f0f0" : "#d4d4d4"} strokeWidth={1} />
          <text x={PAD.l - 8} y={y(t) + 4} textAnchor="end" className="fill-[#8f8f8f] text-[11px]">{short(t, isMoney)}</text>
        </g>
      ))}
      {bars.map((b, i) => {
        const x = PAD.l + i * step + (step - bw) / 2;
        const top = y(b.value);
        const h = PAD.t + ih - top;
        const r = Math.min(4, bw / 2, h);
        return (
          <g key={b.key} className="group">
            <title>{`${b.long}: ${isMoney ? money(b.value) : b.value}${isMoney ? ` (${b.count} item${b.count === 1 ? "" : "s"})` : ""}`}</title>
            <rect x={PAD.l + i * step} y={PAD.t} width={step} height={ih} className="fill-transparent group-hover:fill-black/[0.03]" />
            {h > 0 && (
              <path
                d={`M${x},${PAD.t + ih} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${PAD.t + ih} Z`}
                className="fill-[#2f6fd6] group-hover:fill-[#1f57b0]"
              />
            )}
            {i % every === 0 && (
              <text x={PAD.l + i * step + step / 2} y={H - 8} textAnchor="middle" className="fill-[#8f8f8f] text-[11px]">{b.label}</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
