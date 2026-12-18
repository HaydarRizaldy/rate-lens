import type { Band, PriceRange } from "@/engine";
import { formatCpm } from "@/lib/format";

type Props = { cpm: PriceRange; target: Band | null; market: Band | null };

const W = 600;
const H = 64;
const PAD = 24;

/** CPM best–worst range and typical value, drawn against the target and market bands. */
export function CpmStrip({ cpm, target, market }: Props) {
  if (cpm.best === null || cpm.p50 === null || cpm.worst === null) return null;
  const values = [cpm.best, cpm.worst, target?.low, target?.high, market?.low, market?.high].filter(
    (v): v is number => typeof v === "number",
  );
  const lo = Math.min(...values) * 0.85;
  const hi = Math.max(...values) * 1.1;
  const x = (v: number) => PAD + ((v - lo) / (hi - lo)) * (W - 2 * PAD);
  const y = 32;

  const label = `Cost per 1,000 views: best ${formatCpm(cpm.best)}, typical ${formatCpm(cpm.p50)}, worst ${formatCpm(cpm.worst)}${
    target ? `; your range ${formatCpm(target.low)} to ${formatCpm(target.high)}` : ""
  }${market ? `; market range ${formatCpm(market.low)} to ${formatCpm(market.high)}` : ""}.`;

  return (
    <figure style={{ margin: 0 }}>
      <svg className="strip" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        {market && (
          <rect x={x(market.low)} y={y - 22} width={x(market.high) - x(market.low)} height={18} fill="var(--market)" stroke="var(--market-line)" strokeDasharray="4 3" />
        )}
        {target && (
          <rect x={x(target.low)} y={y - 16} width={x(target.high) - x(target.low)} height={32} rx={4} fill="var(--band)" stroke="var(--band-line)" />
        )}
        <line x1={x(cpm.best)} x2={x(cpm.worst)} y1={y} y2={y} stroke="var(--fg)" strokeWidth={4} strokeLinecap="round" />
        <circle cx={x(cpm.p50)} cy={y} r={7} fill="#f59e0b" stroke="var(--surface)" strokeWidth={2} />
      </svg>
      <p className="strip-values">
        {cpm.best === cpm.worst ? (
          <span>
            typical <b>{formatCpm(cpm.p50)}</b>
          </span>
        ) : (
          <>
            <span>best {formatCpm(cpm.best)}</span>
            <span>
              typical <b>{formatCpm(cpm.p50)}</b>
            </span>
            <span>worst {formatCpm(cpm.worst)}</span>
          </>
        )}
      </p>
      <figcaption className="legend">
        <span>
          <span className="sw" style={{ background: "var(--fg)" }} />
          Best to worst case
        </span>
        <span>
          <span className="sw" style={{ background: "#f59e0b", borderRadius: "50%" }} />
          Typical
        </span>
        {target && (
          <span>
            <span className="sw" style={{ background: "var(--band)", border: "1px solid var(--band-line)" }} />
            Your range
          </span>
        )}
        {market && (
          <span>
            <span className="sw" style={{ background: "var(--market)", border: "1px dashed var(--market-line)" }} />
            Market range
          </span>
        )}
      </figcaption>
    </figure>
  );
}
