import { message } from "./messages.ts";
import type { Band, FairRate, PriceRange, Prices, Range3, Reach, Settings, VerdictResult } from "./types.ts";

const div = (a: number, b: number): number | null => (b > 0 ? a / b : null);

/** best uses P75 reach (lowest price), worst uses P25 reach (highest price). */
function priceRange(rate: number, reach: Range3 | null, per: number): PriceRange {
  if (reach === null) return { best: null, p50: null, worst: null };
  const f = (r: number) => {
    const v = div(rate, r);
    return v === null ? null : v * per;
  };
  return { best: f(reach.p75), p50: f(reach.p50), worst: f(reach.p25) };
}

export function impliedPrices(rateIdr: number, reach: Reach): Prices {
  return {
    cpv: priceRange(rateIdr, reach.views, 1),
    cpm: priceRange(rateIdr, reach.views, 1000),
    cpe: priceRange(rateIdr, reach.engagements, 1),
  };
}

/** Single target ± tolerance (default 15%). */
export function bandFromTarget(targetCpm: number, tolerance = 0.15): Band {
  return { low: targetCpm * (1 - tolerance), high: targetCpm * (1 + tolerance) };
}

export const bandMid = (b: Band) => (b.low + b.high) / 2;

/** CPM verdict rule shared by Lens 1 and Lens 3 (PRD §7.3). */
export function cpmVerdict(cpm: PriceRange, band: Band | null): VerdictResult {
  if (band === null) return { verdict: "unrated", lean: null, reason: message("no_band") };
  if (cpm.best === null || cpm.p50 === null || cpm.worst === null) {
    return { verdict: "unrated", lean: null, reason: message("no_reach") };
  }
  if (cpm.best > band.high) return { verdict: "overpriced", lean: null, reason: null };
  if (cpm.worst < band.low) return { verdict: "underpriced", lean: null, reason: null };
  // Fair = the typical case (P50) is inside the band. Requiring the whole P25–P75
  // range inside the band would make Fair nearly unreachable: a ±15% band has
  // high/low = 1.35, while real P75/P25 view spreads are usually 2 or more.
  if (cpm.p50 >= band.low && cpm.p50 <= band.high) return { verdict: "fair", lean: null, reason: null };
  return { verdict: "borderline", lean: cpm.p50 > band.high ? "over" : "under", reason: null };
}

/** Lens 1 band if set, else Lens 3 band, else none (PRD §7.5). */
export function chooseBand(lens1: Band | null, lens3: Band | null): { band: Band; source: "lens1" | "lens3" } | null {
  if (lens1) return { band: lens1, source: "lens1" };
  if (lens3) return { band: lens3, source: "lens3" };
  return null;
}

export function fairRate(reach: Reach, lens1: Band | null, lens3: Band | null, priceOn: Settings["priceOn"]): FairRate | null {
  const chosen = chooseBand(lens1, lens3);
  if (!chosen || reach.views === null) return null;
  const v = (priceOn === "weak" ? reach.views.p25 : reach.views.p50) / 1000;
  if (v === 0) return null; // a suggested rate of Rp 0 is not an offer
  return {
    low: chosen.band.low * v,
    suggested: bandMid(chosen.band) * v,
    high: chosen.band.high * v,
    bandSource: chosen.source,
    pricedOn: priceOn,
  };
}

/** band mid CPM ÷ P50 CPM; > 1 means better value than the band mid. */
export function valueScore(prices: Prices, lens1: Band | null, lens3: Band | null): number | null {
  const chosen = chooseBand(lens1, lens3);
  if (!chosen || prices.cpm.p50 === null || prices.cpm.p50 === 0) return null;
  return bandMid(chosen.band) / prices.cpm.p50;
}
