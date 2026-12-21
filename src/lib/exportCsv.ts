// Shortlist export (PRD §7.6): one row per creator in ranked order, values rounded as on screen.
import Papa from "papaparse";
import type { BatchRow, VerdictResult } from "../engine/index.ts";

const roundTo = (v: number | null | undefined, step: number) => (v === null || v === undefined ? "" : Math.round(v / step) * step);
const verdictCell = (v: VerdictResult) => (v.verdict === "borderline" && v.lean ? `borderline-${v.lean}` : v.verdict);

export const EXPORT_COLUMNS = [
  "rank",
  "creator_id",
  "platform",
  "deliverable",
  "followers",
  "tier",
  "rate_idr",
  "posts_used",
  "data_quality",
  "p50_views",
  "p50_cpm",
  "lens1",
  "lens2",
  "own_history",
  "lens3",
  "fair_low",
  "suggested_rate",
  "fair_high",
  "value_score",
] as const;

export function shortlistCsv(rows: readonly BatchRow[]): string {
  const data = rows.map((r) => {
    const { check, lens2, quote } = r;
    return [
      r.rank,
      r.creatorId,
      quote.platform,
      quote.deliverable,
      quote.followers,
      check.tier,
      quote.rateIdr,
      check.reach.usedIds.length,
      check.reach.confidence,
      roundTo(check.reach.views?.p50, 1),
      roundTo(check.prices.cpm.p50, 100),
      verdictCell(check.lens1),
      verdictCell(lens2.verdict),
      lens2.ownHistory?.flag ?? "",
      verdictCell(check.lens3),
      roundTo(check.fairRate?.low, 1000),
      roundTo(check.fairRate?.suggested, 1000),
      roundTo(check.fairRate?.high, 1000),
      check.valueScore === null ? "" : check.valueScore.toFixed(2),
    ];
  });
  return Papa.unparse({ fields: [...EXPORT_COLUMNS], data });
}
