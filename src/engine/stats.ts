import type { Range3 } from "./types.ts";

/**
 * Linear-interpolation percentile, identical to Excel PERCENTILE.INC and
 * numpy.percentile's default ("linear") method.
 * `p` is a fraction in [0, 1]. Throws on an empty array.
 */
export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) throw new Error("percentile of empty array");
  if (p < 0 || p > 1) throw new Error("p must be in [0, 1]");
  const sorted = [...values].sort((a, b) => a - b);
  const rank = p * (sorted.length - 1);
  const lo = Math.floor(rank);
  const hi = Math.ceil(rank);
  const frac = rank - lo;
  return sorted[lo] + (sorted[hi] - sorted[lo]) * frac;
}

export function median(values: readonly number[]): number {
  return percentile(values, 0.5);
}

export function range3(values: readonly number[]): Range3 {
  return {
    p25: percentile(values, 0.25),
    p50: percentile(values, 0.5),
    p75: percentile(values, 0.75),
  };
}

export function scaleRange(r: Range3, factor: number): Range3 {
  return { p25: r.p25 * factor, p50: r.p50 * factor, p75: r.p75 * factor };
}

/**
 * Indices of IQR outliers: below Q1 − 1.5·IQR or above Q3 + 1.5·IQR,
 * with quartiles from the same linear-interpolation percentile.
 */
export function iqrOutlierIndices(values: readonly number[]): number[] {
  const q1 = percentile(values, 0.25);
  const q3 = percentile(values, 0.75);
  const iqr = q3 - q1;
  const lower = q1 - 1.5 * iqr;
  const upper = q3 + 1.5 * iqr;
  const out: number[] = [];
  values.forEach((v, i) => {
    if (v < lower || v > upper) out.push(i);
  });
  return out;
}
