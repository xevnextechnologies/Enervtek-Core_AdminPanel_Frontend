import { cn } from "@/lib/utils";

export interface SparkPoint {
  /** Milliseconds since the epoch. */
  t: number;
  v: number | null;
}

const W = 300;
const H = 48;
const PAD = 3;

/**
 * A small line chart of one value over a time range (no axes): enough to see a trend, a gap
 * or a spike at a glance. Missing values break the line. Plain SVG, so it costs nothing.
 */
export function Sparkline({
  points,
  from,
  to,
  label,
  format,
  className,
  threshold,
}: {
  points: SparkPoint[];
  from: number;
  to: number;
  label: string;
  format: (v: number) => string;
  className?: string;
  /** A dashed line, e.g. the level below which a value is a problem. */
  threshold?: number;
}) {
  const values = points.map((p) => p.v).filter((v): v is number => v !== null);
  const last = [...points].reverse().find((p) => p.v !== null)?.v ?? null;

  if (values.length === 0) {
    return (
      <figure className={cn("min-w-0", className)}>
        <figcaption className="eyebrow">{label}</figcaption>
        <div className="mt-2 grid h-12 place-items-center rounded-md bg-sunken text-[12px] text-faint">No data</div>
      </figure>
    );
  }

  const lo = Math.min(...values, threshold ?? Infinity);
  const hi = Math.max(...values, threshold ?? -Infinity);
  const span = hi - lo || 1;
  const x = (t: number) => PAD + ((t - from) / Math.max(1, to - from)) * (W - 2 * PAD);
  const y = (v: number) => H - PAD - ((v - lo) / span) * (H - 2 * PAD);

  // One path, with a new segment after every gap.
  let d = "";
  let pen = false;
  for (const p of points) {
    if (p.v === null) {
      pen = false;
      continue;
    }
    d += `${pen ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`;
    pen = true;
  }
  const single = values.length === 1 ? points.find((p) => p.v !== null)! : null;

  return (
    <figure className={cn("min-w-0", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <figcaption className="eyebrow">{label}</figcaption>
        <span className="num text-[13px] font-semibold">{last === null ? "—" : format(last)}</span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="mt-1.5 h-12 w-full rounded-md bg-sunken/60 text-brand"
        role="img"
        aria-label={`${label}: from ${format(Math.min(...values))} to ${format(Math.max(...values))}, last ${last === null ? "unknown" : format(last)}`}
      >
        {threshold !== undefined && (
          <line
            x1={0}
            x2={W}
            y1={y(threshold)}
            y2={y(threshold)}
            className="stroke-warn"
            strokeWidth={1}
            strokeDasharray="4 3"
            vectorEffect="non-scaling-stroke"
          />
        )}
        <path d={d} fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {single && <circle cx={x(single.t)} cy={y(single.v!)} r={2.5} fill="currentColor" />}
      </svg>
      <div className="mt-1 flex justify-between text-[11px] text-faint">
        <span>min {format(Math.min(...values))}</span>
        <span>max {format(Math.max(...values))}</span>
      </div>
    </figure>
  );
}
