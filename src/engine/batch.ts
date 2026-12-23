// Batch shortlist (PRD §7.6): one quote per creator, one posts file for everyone, optional deals.
// Each creator gets the single check plus Lens 2; rows are ranked by value score.
import { calibrateCreator, summariseCalibration, type Calibration } from "./calibration.ts";
import { runCheck, type CheckResult } from "./check.ts";
import { DEFAULT_LENS2, normaliseKey, runLens2, validateDeals, type Deal, type Lens2Result, type Lens2Settings } from "./lens2.ts";
import { message, type Message } from "./messages.ts";
import { validatePosts, validateQuote } from "./validate.ts";
import { DEFAULT_SETTINGS } from "./types.ts";
import type { Band, Post, Quote, Settings, ValidationError } from "./types.ts";

export type BatchQuote = Quote & { creatorId: string };

export type BatchInput = {
  quotes: readonly BatchQuote[];
  /** Every post needs a creatorId matching one of the quotes. */
  posts: readonly Post[];
  deals?: readonly Deal[];
  targetBand?: Band | null;
  marketBand?: Band | null;
  asOf: string;
  settings?: Partial<Settings>;
  lens2?: Partial<Lens2Settings>;
};

export type BatchRow = {
  rank: number;
  creatorId: string;
  quote: Quote;
  check: Extract<CheckResult, { ok: true }>;
  lens2: Lens2Result;
};

export type BatchResult =
  | { ok: false; errors: ValidationError[] }
  | { ok: true; rows: BatchRow[]; ignoredPosts: number; warnings: Message[]; calibration: Calibration };

export function runBatch(input: BatchInput): BatchResult {
  const errors: ValidationError[] = [];
  const seen = new Set<string>();
  input.quotes.forEach((q, i) => {
    const row = i + 1;
    const key = normaliseKey(q.creatorId ?? "");
    if (!key) errors.push({ field: "quotes creator_id", row, ...message("creator_id_required") });
    else if (seen.has(key)) errors.push({ field: "quotes creator_id", row, ...message("duplicate_creator", { id: q.creatorId.trim() }) });
    seen.add(key);
    for (const e of validateQuote(q)) errors.push({ ...e, field: `quotes ${e.field}`, row });
  });
  errors.push(...validatePosts(input.posts).map((e) => ({ ...e, field: `posts ${e.field}` })));
  input.posts.forEach((p, i) => {
    if (!p.creatorId || !p.creatorId.trim()) errors.push({ field: "posts creator_id", row: i + 1, ...message("post_creator_missing") });
  });
  const deals = input.deals ?? [];
  errors.push(...validateDeals(deals).map((e) => ({ ...e, field: `deals ${e.field}` })));
  if (errors.length > 0) return { ok: false, errors };

  // Name posts by their row in the whole file, so ids stay unique once split per creator.
  const byCreator = new Map<string, Post[]>();
  let ignoredPosts = 0;
  input.posts.forEach((p, i) => {
    const key = normaliseKey(p.creatorId as string);
    if (!seen.has(key)) {
      ignoredPosts++;
      return;
    }
    byCreator.set(key, [...(byCreator.get(key) ?? []), { ...p, postId: p.postId ?? `row-${i + 1}` }]);
  });

  const settings = { ...DEFAULT_SETTINGS, ...input.settings, includeOutlierIds: [] };
  const lens2Settings = { ...DEFAULT_LENS2, ...input.lens2 };
  const rows = input.quotes.map((q) => {
    const { creatorId, ...quote } = q;
    const check = runCheck({
      quote,
      posts: byCreator.get(normaliseKey(creatorId)) ?? [],
      targetBand: input.targetBand ?? null,
      marketBand: input.marketBand ?? null,
      asOf: input.asOf,
      settings,
    });
    const lens2 = runLens2({ quote, creatorId, deals, settings: lens2Settings });
    // Inputs were validated above, so both always succeed; this guards the types.
    if (!check.ok || !lens2.ok) throw new Error(`unexpected validation failure for ${creatorId}`);
    return { rank: 0, creatorId, quote, check, lens2: lens2 as Lens2Result };
  });

  // Calibration (PRD §7.7) in quote order, on the same posts and settings.
  const calibration = summariseCalibration(
    input.quotes.flatMap((q) => calibrateCreator(q.creatorId, q.platform, byCreator.get(normaliseKey(q.creatorId)) ?? [], input.asOf, settings) ?? []),
  );

  rows.sort((a, b) => {
    const va = a.check.valueScore;
    const vb = b.check.valueScore;
    if (va === null || vb === null) {
      if (va !== vb) return va === null ? 1 : -1;
    } else if (va !== vb) return vb - va;
    return a.creatorId < b.creatorId ? -1 : a.creatorId > b.creatorId ? 1 : 0;
  });
  rows.forEach((r, i) => (r.rank = i + 1));

  const warnings: Message[] = ignoredPosts > 0 ? [message("warn_posts_ignored", { count: ignoredPosts })] : [];
  return { ok: true, rows, ignoredPosts, warnings, calibration };
}
