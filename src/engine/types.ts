// Shared types for the pricing engine. The engine is pure: no DOM, no network,
// no clock (the "as of" date is always passed in), so every result is reproducible.
import type { Message } from "./messages.ts";

export const PLATFORMS = ["tiktok", "instagram_reels", "instagram_feed", "youtube"] as const;
export type Platform = (typeof PLATFORMS)[number];

export type Quote = {
  platform: Platform;
  followers: number;
  deliverable: string;
  rateIdr: number;
};

export type Post = {
  /** Optional stable id; the engine falls back to `row-<index>`. */
  postId?: string;
  creatorId?: string;
  /** ISO date, YYYY-MM-DD. */
  postDate: string;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  isPinned: boolean;
  /** Undefined when the column is absent. */
  isSponsored?: boolean;
};

export type QuickStats = {
  medianViews: number;
  lowViews?: number;
  highViews?: number;
  medianEngagements?: number;
};

/** A CPM band in IDR per 1,000 views. */
export type Band = { low: number; high: number };

export type Settings = {
  /** Posts younger than this many days are dropped (C3). */
  maturityDays: number;
  /** Branded discount factor applied to non-sponsored reach (C2). 1 = off. */
  brandedFactor: number;
  /** Views the fair rate is based on: P50 ("typical") or P25 ("weak"). Verdicts don't use it. */
  priceOn: "typical" | "weak";
  /** How many of the newest posts to keep. */
  maxPosts: number;
  /** Below this many posts, confidence is low and no outlier rule runs. */
  minPosts: number;
  /** At or above this many posts (and a tight spread), confidence can be high. */
  highConfidencePosts: number;
  /** P75/P25 views above this ratio means low confidence. */
  maxSpreadRatio: number;
  /** Ids of IQR outliers the user chose to keep. */
  includeOutlierIds: string[];
};

export const DEFAULT_SETTINGS: Settings = {
  maturityDays: 7,
  brandedFactor: 1,
  priceOn: "typical",
  maxPosts: 12,
  minPosts: 6,
  highConfidencePosts: 10,
  maxSpreadRatio: 3,
  includeOutlierIds: [],
};

export type Range3 = { p25: number; p50: number; p75: number };

export type ExclusionReason =
  | "pinned"
  | "too_recent"
  | "duplicate"
  | "sponsored_too_few"
  | "not_sponsored"
  | "older_than_newest_n"
  | "outlier";

export type ExcludedPost = { id: string; reason: ExclusionReason };

export type Confidence = "low" | "medium" | "high";

export type PoolType = "sponsored" | "non_sponsored" | "quick";

export type Reach = {
  mode: "full" | "quick";
  pool: PoolType;
  /** Post ids used for the estimate (empty in quick mode). */
  usedIds: string[];
  excluded: ExcludedPost[];
  /** Outliers that were flagged but kept because the user re-included them. */
  keptOutlierIds: string[];
  factor: number;
  /** Null when no usable posts remain. */
  views: Range3 | null;
  /** Null when engagements are unknown (quick mode without them) or no posts. */
  engagements: Range3 | null;
  /** Creator's own sponsored ÷ non-sponsored median views, when both pools have ≥ 3 posts. */
  sponsoredRatioHint: number | null;
  confidence: Confidence;
};

/** Implied price per unit. `best` uses P75 reach, `worst` uses P25 reach. Null when undefined (division by zero). */
export type PriceRange = { best: number | null; p50: number | null; worst: number | null };

export type Prices = { cpv: PriceRange; cpm: PriceRange; cpe: PriceRange };

export type Verdict = "underpriced" | "fair" | "borderline" | "overpriced" | "unrated";

export type VerdictResult = {
  verdict: Verdict;
  /** Only for borderline. */
  lean: "over" | "under" | null;
  /** Why the verdict is unrated, when it is. */
  reason: Message | null;
};

export type FairRate = { low: number; suggested: number; high: number; bandSource: "lens1" | "lens3"; pricedOn: Settings["priceOn"] };

export type ValidationError = Message & { field: string; row: number | null };
