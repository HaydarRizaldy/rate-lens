import type { CSSProperties } from "react";
import type { Band, PriceRange } from "@/engine";
import { formatCount, formatCpm, type Lang } from "@/lib/format";
import type { Strings } from "@/lib/i18n";

type Props = { cpm: PriceRange; target: Band | null; market: Band | null; t: Strings; lang: Lang };

/** The smallest "nice" step (1, 2 or 5 × 10^n) that gives at most six ticks across the span. */
function niceStep(span: number): number {
  const raw = span / 6;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const m = raw / pow;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * pow;
}

/**
 * CPM best–worst range and typical value, drawn against the target and market bands.
 * Plain HTML positioned by percentage, so labels stay readable at any width.
 */
export function CpmStrip({ cpm, target, market, t, lang }: Props) {
  const f = (v: number) => formatCpm(v, lang);
  if (cpm.best === null || cpm.p50 === null || cpm.worst === null) return null;
  const values = [cpm.best, cpm.worst, target?.low, target?.high, market?.low, market?.high].filter(
    (v): v is number => typeof v === "number",
  );
  const lo = Math.min(...values) * 0.85;
  const hi = Math.max(...values) * 1.1;
  const pct = (v: number) => ((v - lo) / (hi - lo)) * 100;
  const span = (a: number, b: number): CSSProperties => ({
    left: `${pct(a)}%`,
    width: `${Math.max(pct(b) - pct(a), 0.6)}%`,
  });

  const step = niceStep(hi - lo);
  const ticks: number[] = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) ticks.push(t);

  const label = `${t.chartLabel(f(cpm.best), f(cpm.p50), f(cpm.worst))}${target ? t.chartTarget(f(target.low), f(target.high)) : ""}${
    market ? t.chartMarket(f(market.low), f(market.high)) : ""
  }.`;

  return (
    <figure className="chart">
      <p className="chart-title">{t.chartTitle}</p>
      <div className="track" role="img" aria-label={label}>
        {ticks.map((t) => (
          <span key={t} className="grid-line" style={{ left: `${pct(t)}%` }} />
        ))}
        {market && <span className="mk-market" style={span(market.low, market.high)} />}
        {target && <span className="mk-target" style={span(target.low, target.high)} />}
        <span className="mk-range" style={span(cpm.best, cpm.worst)} />
        <span className="mk-typical" style={{ left: `${pct(cpm.p50)}%` }} />
      </div>
      <div className="axis" aria-hidden="true">
        {ticks.map((t) => {
          const p = pct(t);
          const shift = p < 6 ? "0" : p > 94 ? "-100%" : "-50%";
          return (
            <span key={t} style={{ left: `${p}%`, transform: `translateX(${shift})` }}>
              {formatCount(t)}
            </span>
          );
        })}
      </div>
      <p className="strip-values">
        {cpm.best === cpm.worst ? (
          <span>
            {t.typical} <b>{f(cpm.p50)}</b>
          </span>
        ) : (
          <>
            <span>
              {t.best} <b>{f(cpm.best)}</b>
            </span>
            <span>
              {t.typical} <b>{f(cpm.p50)}</b>
            </span>
            <span>
              {t.worst} <b>{f(cpm.worst)}</b>
            </span>
          </>
        )}
      </p>
      <figcaption className="legend">
        <span>
          <span className="sw" style={{ background: "var(--fg)", height: 4, verticalAlign: 2 }} />
          {t.legendRange}
        </span>
        <span>
          <span className="sw" style={{ background: "var(--typical)", borderRadius: "50%" }} />
          {t.legendTypical}
        </span>
        {target && (
          <span>
            <span
              className="sw"
              style={{
                background: "var(--band)",
                border: "1px solid var(--band-line)",
              }}
            />
            {t.legendTarget}
          </span>
        )}
        {market && (
          <span>
            <span
              className="sw"
              style={{
                background: "var(--market)",
                border: "1px dashed var(--market-line)",
              }}
            />
            {t.legendMarket}
          </span>
        )}
      </figcaption>
    </figure>
  );
}
