import { estimateReachFromPosts, estimateReachFromQuickStats } from "./reach.ts";
import { cpmVerdict, fairRate, impliedPrices, valueScore } from "./pricing.ts";
import { tierOf, type Tier } from "./tiers.ts";
import { validateBand, validatePosts, validateQuickStats, validateQuote, validateSettings } from "./validate.ts";
import { DEFAULT_SETTINGS } from "./types.ts";
import { message } from "./messages.ts";
import type {
  Band,
  FairRate,
  Post,
  Prices,
  QuickStats,
  Quote,
  Reach,
  Settings,
  ValidationError,
  VerdictResult,
} from "./types.ts";

export type CheckInput = {
  quote: Quote;
  /** Exactly one of posts / quick must be given. */
  posts?: Post[];
  quick?: QuickStats;
  /** Lens 1: the user's CPM band. */
  targetBand?: Band | null;
  /** Lens 3: a cited or user-set market band. */
  marketBand?: Band | null;
  /** YYYY-MM-DD; the maturity window is measured against it. */
  asOf: string;
  settings?: Partial<Settings>;
};

export type CheckResult =
  | { ok: false; errors: ValidationError[] }
  | {
      ok: true;
      tier: Tier;
      reach: Reach;
      prices: Prices;
      lens1: VerdictResult;
      lens3: VerdictResult;
      fairRate: FairRate | null;
      valueScore: number | null;
    };

/** One quote, Lens 1 and Lens 3. Lens 2 (rate history) arrives in Phase 3. */
export function runCheck(input: CheckInput): CheckResult {
  const settings: Settings = { ...DEFAULT_SETTINGS, ...input.settings };
  const errors: ValidationError[] = [...validateQuote(input.quote), ...validateSettings(settings)];

  const hasPosts = input.posts !== undefined;
  const hasQuick = input.quick !== undefined;
  if (hasPosts === hasQuick) {
    errors.push({ field: "input", row: null, ...message("input_posts_or_quick") });
  }
  if (input.posts) errors.push(...validatePosts(input.posts));
  if (input.quick) errors.push(...validateQuickStats(input.quick));
  if (input.targetBand) errors.push(...validateBand(input.targetBand, "target_band"));
  if (input.marketBand) errors.push(...validateBand(input.marketBand, "market_band"));
  if (errors.length > 0) return { ok: false, errors };

  const reach = input.posts
    ? estimateReachFromPosts(input.posts, input.asOf, settings)
    : estimateReachFromQuickStats(input.quick as QuickStats, settings);

  const target = input.targetBand ?? null;
  const market = input.marketBand ?? null;
  const prices = impliedPrices(input.quote.rateIdr, reach);

  return {
    ok: true,
    tier: tierOf(input.quote.followers),
    reach,
    prices,
    lens1: cpmVerdict(prices.cpm, target),
    lens3: cpmVerdict(prices.cpm, market),
    fairRate: fairRate(reach, target, market, settings.priceOn),
    valueScore: valueScore(prices, target, market),
  };
}
