// Display formatting. "Rp" is joined to its number with a non-breaking space so they never wrap apart.
// The engine keeps full precision; rounding happens only here (PRD §7.2 step 8).

export type Lang = "en" | "id";

const roundTo = (n: number, step: number) => Math.round(n / step) * step;

const grouping = (lang: Lang) => new Intl.NumberFormat(lang === "id" ? "id-ID" : "en-US", { maximumFractionDigits: 0 });

/** Money, rounded to IDR 1,000: "Rp 9,000,000" (en) or "Rp 9.000.000" (id). */
export function formatIdr(n: number, lang: Lang = "en"): string {
  return `Rp\u00a0${grouping(lang).format(roundTo(n, 1000))}`;
}

/** CPM, rounded to IDR 100. */
export function formatCpm(n: number, lang: Lang = "en"): string {
  return `Rp\u00a0${grouping(lang).format(roundTo(n, 100))}`;
}

/** Small money values (CPV, CPE), to the nearest rupiah. */
export function formatSmallIdr(n: number, lang: Lang = "en"): string {
  return `Rp\u00a0${grouping(lang).format(Math.round(n))}`;
}

/** Short counts: 950, 12.5K, 450K, 1.2M. */
export function formatCount(n: number): string {
  const abs = Math.abs(n);
  const short = (v: number, unit: string) => `${Number(v.toFixed(v < 10 ? 1 : 0))}${unit}`;
  if (abs >= 1_000_000) return short(n / 1_000_000, "M");
  if (abs >= 1_000) return short(n / 1_000, "K");
  return String(Math.round(n));
}

export const orDash = <T,>(v: T | null | undefined, f: (x: T) => string) => (v === null || v === undefined ? "—" : f(v));
