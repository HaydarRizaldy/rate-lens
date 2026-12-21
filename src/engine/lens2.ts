// Lens 2: rate history from the user's own past deals (PRD §7.3). Compares the quoted rate in IDR
// with the creator's own latest rate (a flag) and with same-tier peers' rates (the verdict).
import { message } from "./messages.ts";
import { median, range3 } from "./stats.ts";
import { tierOf, type Tier } from "./tiers.ts";
import { PLATFORMS } from "./types.ts";
import type { Platform, Quote, ValidationError, VerdictResult } from "./types.ts";

export type Deal = {
  creatorId: string;
  platform: Platform;
  deliverable: string;
  rateIdr: number;
  /** YYYY-MM */
  period: string;
  brand?: string;
  notes?: string;
  followers?: number;
};

export type Lens2Settings = {
  /** Own-history band around the latest rate (0.30 = ±30%). */
  tolerance: number;
  /** A deal is flagged when a word in its notes starts with one of these. */
  keywords: string[];
  minPeers: number;
  /** Flagged deals the user chose to keep, by id (`deal-<row>`). */
  includeDealIds: string[];
};

export const DEFAULT_KEYWORDS = [
  "bundle",
  "bundling",
  "package",
  "paket",
  "boost",
  "ads",
  "discount",
  "diskon",
  "promo",
  "visit",
  "kunjungan",
  "extra",
  "bonus",
  "tambahan",
];

export const DEFAULT_LENS2: Lens2Settings = { tolerance: 0.3, keywords: DEFAULT_KEYWORDS, minPeers: 5, includeDealIds: [] };

export type HistoryPoint = { period: string; rate: number; changePct: number | null };
export type OwnHistory = { points: HistoryPoint[]; latest: HistoryPoint; vsLatest: number; flag: "above" | "within" | "below" };
export type PeerRange = { count: number; p25: number; p50: number; p75: number };
export type FlaggedDeal = { id: string; keyword: string; kept: boolean };

export type Lens2Result = {
  verdict: VerdictResult;
  tier: Tier;
  peers: PeerRange | null;
  peerCount: number;
  ownHistory: OwnHistory | null;
  flagged: FlaggedDeal[];
  /** Other creators with matching clean deals, none of which has a follower count. */
  peersSkippedNoFollowers: number;
};

export const dealId = (index: number) => `deal-${index + 1}`;
export const normaliseKey = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

const PERIOD = /^(\d{4})-(0[1-9]|1[0-2])$/;
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function validateDeals(deals: readonly Deal[]): ValidationError[] {
  const errors: ValidationError[] = [];
  const err = (field: string, row: number, code: Parameters<typeof message>[0], params?: Parameters<typeof message>[1]) =>
    errors.push({ field, row, ...message(code, params) });
  deals.forEach((d, i) => {
    const row = i + 1;
    if (typeof d.creatorId !== "string" || d.creatorId.trim() === "") err("creator_id", row, "creator_id_required");
    if (!PLATFORMS.includes(d.platform)) err("platform", row, "platform_invalid", { platforms: PLATFORMS.join(", ") });
    if (typeof d.deliverable !== "string" || d.deliverable.trim() === "") err("deliverable", row, "deliverable_required");
    if (!isNum(d.rateIdr) || d.rateIdr <= 0) err("rate_idr", row, "rate_invalid");
    if (typeof d.period !== "string" || !PERIOD.test(d.period)) err("period", row, "period_invalid");
    if (d.followers !== undefined && (!isNum(d.followers) || d.followers <= 0)) err("followers", row, "followers_invalid");
  });
  return errors;
}

/** The first keyword (in list order) that some word of the notes starts with, or null. */
export function flagKeyword(notes: string | undefined, keywords: readonly string[]): string | null {
  const words = (notes ?? "").toLowerCase().match(/[a-z0-9]+/g) ?? [];
  for (const raw of keywords) {
    const k = raw.trim().toLowerCase();
    if (k && words.some((w) => w.startsWith(k))) return k;
  }
  return null;
}

type Indexed = Deal & { id: string };

/** Median rate (and followers) of a creator's latest period among the given deals. */
function latestPeriod(deals: readonly Indexed[]) {
  const latest = deals.reduce((m, d) => (d.period > m ? d.period : m), "");
  const inPeriod = deals.filter((d) => d.period === latest);
  return { period: latest, deals: inPeriod, rate: median(inPeriod.map((d) => d.rateIdr)) };
}

export function runLens2(input: {
  quote: Quote;
  creatorId: string;
  deals: readonly Deal[];
  settings?: Partial<Lens2Settings>;
}): ({ ok: true } & Lens2Result) | { ok: false; errors: ValidationError[] } {
  const errors = validateDeals(input.deals);
  if (errors.length > 0) return { ok: false, errors };

  const s: Lens2Settings = { ...DEFAULT_LENS2, ...input.settings };
  const { quote } = input;
  const tier = tierOf(quote.followers);
  const me = normaliseKey(input.creatorId);
  const deliverable = normaliseKey(quote.deliverable);

  const flagged: FlaggedDeal[] = [];
  const clean: Indexed[] = [];
  input.deals.forEach((d, i) => {
    const id = dealId(i);
    const keyword = flagKeyword(d.notes, s.keywords);
    const kept = keyword !== null && s.includeDealIds.includes(id);
    if (keyword !== null) flagged.push({ id, keyword, kept });
    if (keyword === null || kept) clean.push({ ...d, id });
  });
  const matching = clean.filter((d) => d.platform === quote.platform && normaliseKey(d.deliverable) === deliverable);

  // Own history: one point per period (median of that period's rates), oldest first.
  let ownHistory: OwnHistory | null = null;
  const mine = me ? matching.filter((d) => normaliseKey(d.creatorId) === me) : [];
  if (mine.length > 0) {
    const periods = [...new Set(mine.map((d) => d.period))].sort();
    const points: HistoryPoint[] = periods.map((period) => ({
      period,
      rate: median(mine.filter((d) => d.period === period).map((d) => d.rateIdr)),
      changePct: null as number | null,
    }));
    points.forEach((p, i) => (p.changePct = i === 0 ? null : p.rate / points[i - 1].rate - 1));
    const latest = points[points.length - 1];
    const flag = quote.rateIdr > latest.rate * (1 + s.tolerance) ? "above" : quote.rateIdr < latest.rate * (1 - s.tolerance) ? "below" : "within";
    ownHistory = { points, latest, vsLatest: quote.rateIdr / latest.rate - 1, flag };
  }

  // Peers: distinct other creators, each counted once with their latest period's median rate.
  const byCreator = new Map<string, Indexed[]>();
  for (const d of matching) {
    const key = normaliseKey(d.creatorId);
    if (key === me) continue;
    byCreator.set(key, [...(byCreator.get(key) ?? []), d]);
  }
  const peerRates: number[] = [];
  let peersSkippedNoFollowers = 0;
  for (const deals of byCreator.values()) {
    const withFollowers = deals.filter((d) => d.followers !== undefined);
    if (withFollowers.length === 0) {
      peersSkippedNoFollowers++;
      continue;
    }
    const last = latestPeriod(withFollowers);
    if (tierOf(median(last.deals.map((d) => d.followers as number))) === tier) peerRates.push(last.rate);
  }

  const peerCount = peerRates.length;
  let peers: PeerRange | null = null;
  let verdict: VerdictResult;
  if (input.deals.length === 0) {
    verdict = { verdict: "unrated", lean: null, reason: message("no_deals") };
  } else if (peerCount < s.minPeers) {
    verdict = { verdict: "unrated", lean: null, reason: message("not_enough_peers", { count: peerCount, needed: s.minPeers }) };
  } else {
    const r = range3(peerRates);
    peers = { count: peerCount, ...r };
    verdict = {
      verdict: quote.rateIdr > r.p75 ? "overpriced" : quote.rateIdr < r.p25 ? "underpriced" : "fair",
      lean: null,
      reason: null,
    };
  }
  return { ok: true, verdict, tier, peers, peerCount, ownHistory, flagged, peersSkippedNoFollowers };
}
