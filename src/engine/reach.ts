import { iqrOutlierIndices, median, range3, scaleRange } from "./stats.ts";
import type { Confidence, ExcludedPost, Post, QuickStats, Range3, Reach, Settings } from "./types.ts";

const DAY_MS = 86_400_000;

type IdPost = Post & { id: string; index: number };

export function ageInDays(postDate: string, asOf: string): number {
  return (Date.parse(`${asOf}T00:00:00Z`) - Date.parse(`${postDate}T00:00:00Z`)) / DAY_MS;
}

const engagementOf = (p: Post) => p.likes + p.comments + p.shares;

function duplicateKey(p: Post): string {
  return JSON.stringify([p.creatorId ?? null, p.postDate, p.views, p.likes, p.comments, p.shares, p.isPinned, p.isSponsored ?? null]);
}

/** Newest first; ties keep input order. */
function newestFirst(a: IdPost, b: IdPost): number {
  if (a.postDate !== b.postDate) return a.postDate < b.postDate ? 1 : -1;
  return a.index - b.index;
}

export function confidenceFor(mode: "full" | "quick", postsUsed: number, views: Range3 | null, s: Settings): Confidence {
  if (mode === "quick" || views === null) return "low";
  if (postsUsed < s.minPosts) return "low";
  if (views.p25 === 0 || views.p75 / views.p25 > s.maxSpreadRatio) return "low";
  if (postsUsed >= s.highConfidencePosts) return "high";
  return "medium";
}

/**
 * Full mode (PRD §7.2): clean → choose pool → trim → outliers → percentiles × factor.
 * Assumes posts are already validated.
 */
/** True when nothing accounts for sponsored posts getting fewer views (PRD §7.5 warning). */
export const usesNormalPosts = (r: Reach) => r.pool === "non_sponsored" && r.factor === 1 && r.views !== null;

export function estimateReachFromPosts(posts: readonly Post[], asOf: string, s: Settings): Reach {
  const excluded: ExcludedPost[] = [];
  const withIds: IdPost[] = posts.map((p, index) => ({ ...p, id: p.postId ?? `row-${index + 1}`, index }));

  // 2. Clean: pinned, too recent, duplicates.
  const seen = new Set<string>();
  const clean: IdPost[] = [];
  for (const p of withIds) {
    if (p.isPinned) {
      excluded.push({ id: p.id, reason: "pinned" });
    } else if (ageInDays(p.postDate, asOf) < s.maturityDays) {
      excluded.push({ id: p.id, reason: "too_recent" });
    } else if (seen.has(duplicateKey(p))) {
      excluded.push({ id: p.id, reason: "duplicate" });
    } else {
      seen.add(duplicateKey(p));
      clean.push(p);
    }
  }

  // 3. Choose the pool (C2).
  const sponsored = clean.filter((p) => p.isSponsored === true);
  const nonSponsored = clean.filter((p) => p.isSponsored !== true);
  const useSponsored = sponsored.length >= 3;
  let pool: IdPost[];
  let factor: number;
  if (useSponsored) {
    pool = sponsored;
    factor = 1;
    nonSponsored.forEach((p) => excluded.push({ id: p.id, reason: "not_sponsored" }));
  } else {
    pool = nonSponsored;
    factor = s.brandedFactor;
    sponsored.forEach((p) => excluded.push({ id: p.id, reason: "sponsored_too_few" }));
  }

  let sponsoredRatioHint: number | null = null;
  if (sponsored.length >= 3 && nonSponsored.length >= 3) {
    const denom = median(nonSponsored.map((p) => p.views));
    if (denom > 0) sponsoredRatioHint = median(sponsored.map((p) => p.views)) / denom;
  }

  // 4. Trim to the newest N, then flag outliers when the sample is big enough.
  const sorted = [...pool].sort(newestFirst);
  const kept = sorted.slice(0, s.maxPosts);
  sorted.slice(s.maxPosts).forEach((p) => excluded.push({ id: p.id, reason: "older_than_newest_n" }));

  let used = kept;
  const keptOutlierIds: string[] = [];
  if (kept.length >= s.minPosts) {
    const outlierIdx = new Set(iqrOutlierIndices(kept.map((p) => p.views)));
    used = [];
    kept.forEach((p, i) => {
      if (!outlierIdx.has(i)) {
        used.push(p);
      } else if (s.includeOutlierIds.includes(p.id)) {
        keptOutlierIds.push(p.id);
        used.push(p);
      } else {
        excluded.push({ id: p.id, reason: "outlier" });
      }
    });
  }

  // 6. Percentiles × factor.
  const views = used.length > 0 ? scaleRange(range3(used.map((p) => p.views)), factor) : null;
  const engagements = used.length > 0 ? scaleRange(range3(used.map(engagementOf)), factor) : null;

  return {
    mode: "full",
    pool: useSponsored ? "sponsored" : "non_sponsored",
    usedIds: used.map((p) => p.id),
    excluded,
    keptOutlierIds,
    factor,
    views,
    engagements,
    sponsoredRatioHint,
    confidence: confidenceFor("full", used.length, views, s),
  };
}

/**
 * Quick mode (C7). Assumes stats are already validated. The stats are treated as
 * normal (non-sponsored) posts, so the branded factor applies as in full mode.
 */
export function estimateReachFromQuickStats(q: QuickStats, s: Settings): Reach {
  const factor = s.brandedFactor;
  const views = scaleRange({ p25: q.lowViews ?? q.medianViews, p50: q.medianViews, p75: q.highViews ?? q.medianViews }, factor);
  const engagements: Range3 | null =
    q.medianEngagements === undefined
      ? null
      : scaleRange({ p25: q.medianEngagements, p50: q.medianEngagements, p75: q.medianEngagements }, factor);
  return {
    mode: "quick",
    pool: "quick",
    usedIds: [],
    excluded: [],
    keptOutlierIds: [],
    factor,
    views,
    engagements,
    sponsoredRatioHint: null,
    confidence: confidenceFor("quick", 0, views, s),
  };
}
