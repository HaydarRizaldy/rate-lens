import { describe, expect, it } from "vitest";
import {
  ageInDays,
  bandFromTarget,
  confidenceFor,
  cpmVerdict,
  DEFAULT_SETTINGS,
  estimateReachFromPosts,
  estimateReachFromQuickStats,
  iqrOutlierIndices,
  isValidIsoDate,
  median,
  percentile,
  runCheck,
  tierOf,
  usesNormalPosts,
  type Post,
  type Quote,
} from "@/engine";

// Expected numbers below are worked out by hand from PRD §7.2–7.6; the arithmetic is in the comments.

const AS_OF = "2026-12-18";
const QUOTE: Quote = { platform: "tiktok", followers: 250_000, deliverable: "video", rateIdr: 9_000_000 };

function post(day: number, views: number, extra: Partial<Post> = {}): Post {
  return {
    postDate: `2026-11-${String(day).padStart(2, "0")}`,
    views,
    likes: views * 0.05,
    comments: 0,
    shares: 0,
    isPinned: false,
    ...extra,
  };
}

/** 8 mature posts, views 100K..800K, engagement = 5% of views. */
const EIGHT = [1, 2, 3, 4, 5, 6, 7, 8].map((d) => post(d, d * 100_000));

describe("percentile (linear, = PERCENTILE.INC)", () => {
  it("interpolates between ranks", () => {
    // n=4 → rank = p·3. p25: 0.75 → 1 + 0.75·1 = 1.75; p75: 2.25 → 3 + 0.25 = 3.25
    expect(percentile([4, 1, 3, 2], 0.25)).toBe(1.75);
    expect(percentile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(percentile([1, 2, 3, 4], 0.75)).toBe(3.25);
    expect(percentile([1, 2, 3, 4], 0)).toBe(1);
    expect(percentile([1, 2, 3, 4], 1)).toBe(4);
  });
  it("handles a single value and rejects bad input", () => {
    expect(median([10])).toBe(10);
    expect(() => percentile([], 0.5)).toThrow();
    expect(() => percentile([1], 1.5)).toThrow();
    expect(() => percentile([1], -0.1)).toThrow();
  });
  it("flags IQR outliers", () => {
    // [100..150, 1000]: q1 (rank 1.5) = 115, q3 (rank 4.5) = 145, IQR 30, upper fence 190
    expect(iqrOutlierIndices([100, 110, 120, 130, 140, 150, 1000])).toEqual([6]);
    // low-side outlier: [0, 100..150]: q1 (rank 1.5) = 105, q3 (rank 4.5) = 135, IQR 30, lower fence 60
    expect(iqrOutlierIndices([0, 100, 110, 120, 130, 140, 150])).toEqual([0]);
  });
});

describe("dates and tiers", () => {
  it("validates real ISO dates only", () => {
    expect(isValidIsoDate("2026-02-28")).toBe(true);
    expect(isValidIsoDate("2026-02-30")).toBe(false);
    expect(isValidIsoDate("18/12/2026")).toBe(false);
  });
  it("measures age in whole days", () => {
    expect(ageInDays("2026-12-11", AS_OF)).toBe(7);
  });
  it("uses exclusive upper tier bounds", () => {
    expect(tierOf(9_999)).toBe("nano");
    expect(tierOf(10_000)).toBe("micro");
    expect(tierOf(99_999)).toBe("micro");
    expect(tierOf(100_000)).toBe("mid");
    expect(tierOf(500_000)).toBe("macro");
    expect(tierOf(999_999)).toBe("macro");
    expect(tierOf(1_000_000)).toBe("mega");
  });
});

describe("reach engine, full mode", () => {
  it("computes P25/P50/P75 for a clean sample", () => {
    const r = estimateReachFromPosts(EIGHT, AS_OF, DEFAULT_SETTINGS);
    // n=8, rank = p·7. p25: 1.75 → 200K + 0.75·100K = 275K; p50: 3.5 → 450K; p75: 5.25 → 625K
    expect(r.views).toEqual({ p25: 275_000, p50: 450_000, p75: 625_000 });
    expect(r.engagements).toEqual({ p25: 13_750, p50: 22_500, p75: 31_250 });
    expect(r.usedIds).toHaveLength(8);
    expect(r.excluded).toEqual([]);
    expect(r.pool).toBe("non_sponsored");
    // 8 posts (6 ≤ n < 10), spread 625/275 = 2.27 ≤ 3 → medium
    expect(r.confidence).toBe("medium");
  });

  it("drops pinned, too-recent and duplicate posts", () => {
    const posts: Post[] = [
      ...EIGHT,
      post(9, 5_000_000, { isPinned: true, postId: "pinned" }),
      { ...post(1, 1), postDate: "2026-12-12", postId: "six-days" }, // age 6 < 7 → dropped
      { ...post(1, 900_000), postDate: "2026-12-11", postId: "seven-days" }, // age 7 → kept
      { ...EIGHT[0], postId: undefined }, // exact duplicate of row 1
    ];
    const r = estimateReachFromPosts(posts, AS_OF, DEFAULT_SETTINGS);
    expect(r.excluded).toEqual([
      { id: "pinned", reason: "pinned" },
      { id: "six-days", reason: "too_recent" },
      { id: "row-12", reason: "duplicate" },
    ]);
    expect(r.usedIds).toContain("seven-days");
    expect(r.usedIds).toHaveLength(9);
  });

  it("keeps only the 12 newest posts", () => {
    const posts = Array.from({ length: 14 }, (_, i) => post(i + 1, 100_000 + i * 1_000));
    const r = estimateReachFromPosts(posts, AS_OF, DEFAULT_SETTINGS);
    expect(r.usedIds).toHaveLength(12);
    expect(r.excluded).toEqual([
      { id: "row-2", reason: "older_than_newest_n" },
      { id: "row-1", reason: "older_than_newest_n" },
    ]);
    // 12 posts, spread small → high
    expect(r.confidence).toBe("high");
  });

  it("breaks same-date ties by input order", () => {
    const posts = Array.from({ length: 13 }, (_, i) => post(1, 100_000 + i));
    const r = estimateReachFromPosts(posts, AS_OF, DEFAULT_SETTINGS);
    expect(r.excluded).toEqual([{ id: "row-13", reason: "older_than_newest_n" }]);
  });

  it("excludes IQR outliers unless the user re-includes them", () => {
    const views = [100, 110, 120, 130, 140, 150, 1000].map((v) => v * 1_000);
    const posts = views.map((v, i) => post(i + 1, v));
    const r = estimateReachFromPosts(posts, AS_OF, DEFAULT_SETTINGS);
    expect(r.excluded).toEqual([{ id: "row-7", reason: "outlier" }]);
    // remaining [100..150]K, n=6, rank = p·5. p25: 1.25 → 112.5K; p50: 2.5 → 125K; p75: 3.75 → 137.5K
    expect(r.views).toEqual({ p25: 112_500, p50: 125_000, p75: 137_500 });

    const kept = estimateReachFromPosts(posts, AS_OF, { ...DEFAULT_SETTINGS, includeOutlierIds: ["row-7"] });
    expect(kept.keptOutlierIds).toEqual(["row-7"]);
    expect(kept.usedIds).toHaveLength(7);
    // n=7, rank = p·6. p25: 1.5 → 115K; p50: 3 → 130K; p75: 4.5 → 145K
    expect(kept.views).toEqual({ p25: 115_000, p50: 130_000, p75: 145_000 });
  });

  it("skips the outlier rule below 6 posts", () => {
    const posts = [100, 110, 120, 130, 5000].map((v, i) => post(i + 1, v * 1_000));
    const r = estimateReachFromPosts(posts, AS_OF, DEFAULT_SETTINGS);
    expect(r.excluded).toEqual([]);
    expect(r.confidence).toBe("low");
  });

  it("uses sponsored posts when there are at least 3, with no factor", () => {
    const sponsored = [1, 2, 3].map((d) => post(d, 100_000, { isSponsored: true }));
    const normal = [4, 5, 6, 7].map((d) => post(d, 200_000, { isSponsored: false }));
    const r = estimateReachFromPosts([...sponsored, ...normal], AS_OF, { ...DEFAULT_SETTINGS, brandedFactor: 0.5 });
    expect(r.pool).toBe("sponsored");
    expect(r.factor).toBe(1);
    expect(r.views).toEqual({ p25: 100_000, p50: 100_000, p75: 100_000 });
    expect(r.excluded.filter((e) => e.reason === "not_sponsored")).toHaveLength(4);
    // own ratio hint = 100K / 200K
    expect(r.sponsoredRatioHint).toBe(0.5);
  });

  it("falls back to non-sponsored posts × factor with fewer than 3 sponsored", () => {
    const sponsored = [1, 2].map((d) => post(d, 50_000, { isSponsored: true }));
    const r = estimateReachFromPosts([...sponsored, ...EIGHT.map((p) => ({ ...p, postDate: p.postDate.replace("-11-", "-10-") }))], AS_OF, {
      ...DEFAULT_SETTINGS,
      brandedFactor: 0.6,
    });
    expect(r.pool).toBe("non_sponsored");
    expect(r.factor).toBe(0.6);
    // 275K/450K/625K × 0.6
    expect(r.views?.p25).toBeCloseTo(165_000, 6);
    expect(r.views?.p50).toBeCloseTo(270_000, 6);
    expect(r.views?.p75).toBeCloseTo(375_000, 6);
    expect(r.excluded.filter((e) => e.reason === "sponsored_too_few")).toHaveLength(2);
    expect(r.sponsoredRatioHint).toBeNull();
  });

  it("returns no reach when nothing is usable", () => {
    const r = estimateReachFromPosts([post(1, 100, { isPinned: true })], AS_OF, DEFAULT_SETTINGS);
    expect(r.views).toBeNull();
    expect(r.engagements).toBeNull();
    expect(r.confidence).toBe("low");
  });
});

describe("confidence", () => {
  const s = DEFAULT_SETTINGS;
  it("follows the PRD §7.4 order", () => {
    expect(confidenceFor("quick", 0, { p25: 1, p50: 1, p75: 1 }, s)).toBe("low");
    expect(confidenceFor("full", 5, { p25: 1, p50: 1, p75: 1 }, s)).toBe("low");
    expect(confidenceFor("full", 12, { p25: 0, p50: 1, p75: 1 }, s)).toBe("low");
    expect(confidenceFor("full", 12, { p25: 1, p50: 2, p75: 3.01 }, s)).toBe("low");
    expect(confidenceFor("full", 12, { p25: 1, p50: 2, p75: 3 }, s)).toBe("high");
    expect(confidenceFor("full", 9, { p25: 1, p50: 2, p75: 3 }, s)).toBe("medium");
    expect(confidenceFor("full", 9, null, s)).toBe("low");
  });
});

describe("reach engine, quick mode", () => {
  it("collapses to the median when low/high are missing", () => {
    const r = estimateReachFromQuickStats({ medianViews: 100_000 }, DEFAULT_SETTINGS);
    expect(r.views).toEqual({ p25: 100_000, p50: 100_000, p75: 100_000 });
    expect(r.engagements).toBeNull();
    expect(r.confidence).toBe("low");
  });
  it("uses low/high and applies the factor", () => {
    const r = estimateReachFromQuickStats(
      { medianViews: 100_000, lowViews: 50_000, highViews: 200_000, medianEngagements: 4_000 },
      { ...DEFAULT_SETTINGS, brandedFactor: 0.5 },
    );
    expect(r.views).toEqual({ p25: 25_000, p50: 50_000, p75: 100_000 });
    expect(r.engagements).toEqual({ p25: 2_000, p50: 2_000, p75: 2_000 });
  });
});

describe("CPM verdict rule", () => {
  // From EIGHT at IDR 9M: best = 9M/625K·1000 = 14,400; p50 = 20,000; worst = 9M/275K·1000 = 32,727.27
  const cpm = { best: 14_400, p50: 20_000, worst: 9_000_000 / 275 };
  it("covers every verdict", () => {
    expect(cpmVerdict(cpm, { low: 10_000, high: 40_000 }).verdict).toBe("fair");
    expect(cpmVerdict(cpm, { low: 5_000, high: 12_000 }).verdict).toBe("overpriced");
    expect(cpmVerdict(cpm, { low: 35_000, high: 50_000 }).verdict).toBe("underpriced");
    // range sticks out of the band (best 14,400 < low 15,000) but P50 20,000 is inside → fair
    expect(cpmVerdict(cpm, { low: 15_000, high: 40_000 }).verdict).toBe("fair");
    // P50 exactly on an edge counts as inside
    expect(cpmVerdict(cpm, { low: 20_000, high: 25_000 }).verdict).toBe("fair");
    // range overlaps the band, P50 20,000 < low 22,000 → borderline, leans under
    expect(cpmVerdict(cpm, { low: 22_000, high: 40_000 })).toEqual({ verdict: "borderline", lean: "under", reason: null });
    // range overlaps the band, P50 20,000 > high 18,000 → borderline, leans over
    expect(cpmVerdict(cpm, { low: 6_000, high: 18_000 })).toEqual({ verdict: "borderline", lean: "over", reason: null });
  });
  it("is unrated without a band or without usable reach", () => {
    expect(cpmVerdict(cpm, null).verdict).toBe("unrated");
    expect(cpmVerdict({ best: 1, p50: 1, worst: null }, { low: 1, high: 2 }).verdict).toBe("unrated");
  });
  it("builds a band from a single target", () => {
    const b = bandFromTarget(20_000);
    expect(b.low).toBeCloseTo(17_000, 6);
    expect(b.high).toBeCloseTo(23_000, 6);
    expect(bandFromTarget(20_000, 0.1)).toEqual({ low: 18_000, high: 22_000 });
  });
});

describe("runCheck", () => {
  it("returns prices, verdicts, fair rate and value score", () => {
    const r = runCheck({ quote: QUOTE, posts: EIGHT, targetBand: { low: 10_000, high: 40_000 }, asOf: AS_OF });
    if (!r.ok) throw new Error("expected ok");
    expect(r.tier).toBe("mid");
    expect(r.prices.cpm.best).toBeCloseTo(14_400, 6);
    expect(r.prices.cpm.p50).toBeCloseTo(20_000, 6);
    expect(r.prices.cpm.worst).toBeCloseTo(32_727.2727, 3);
    expect(r.prices.cpv.p50).toBeCloseTo(20, 9);
    // CPE: 9M / 31,250 = 288; 9M / 22,500 = 400; 9M / 13,750 = 654.55
    expect(r.prices.cpe.best).toBeCloseTo(288, 6);
    expect(r.prices.cpe.p50).toBeCloseTo(400, 6);
    expect(r.prices.cpe.worst).toBeCloseTo(654.5454, 3);
    expect(r.lens1.verdict).toBe("fair");
    expect(r.lens3.verdict).toBe("unrated");
    // P50 views 450K → ×450. low 10K·450 = 4.5M; mid 25K·450 = 11.25M; high 40K·450 = 18M
    expect(r.fairRate).toEqual({ low: 4_500_000, suggested: 11_250_000, high: 18_000_000, bandSource: "lens1", pricedOn: "typical" });
    // 25,000 / 20,000
    expect(r.valueScore).toBeCloseTo(1.25, 9);
  });

  it("falls back to the market band for fair rate and value score", () => {
    const r = runCheck({ quote: QUOTE, posts: EIGHT, marketBand: { low: 5_000, high: 12_000 }, asOf: AS_OF });
    if (!r.ok) throw new Error("expected ok");
    expect(r.lens1.verdict).toBe("unrated");
    expect(r.lens3.verdict).toBe("overpriced");
    expect(r.fairRate?.bandSource).toBe("lens3");
    // mid 8,500 / 20,000
    expect(r.valueScore).toBeCloseTo(0.425, 9);
  });

  it("has no fair rate or value score without any band", () => {
    const r = runCheck({ quote: QUOTE, quick: { medianViews: 450_000 }, asOf: AS_OF });
    if (!r.ok) throw new Error("expected ok");
    expect(r.fairRate).toBeNull();
    expect(r.valueScore).toBeNull();
    expect(r.prices.cpe).toEqual({ best: null, p50: null, worst: null });
    expect(r.reach.confidence).toBe("low");
  });

  it("is unrated when P25 views are 0", () => {
    const posts = [0, 0, 0, 100, 200, 300].map((v, i) => post(i + 1, v));
    const r = runCheck({ quote: QUOTE, posts, targetBand: { low: 1, high: 2 }, asOf: AS_OF });
    if (!r.ok) throw new Error("expected ok");
    expect(r.prices.cpm.worst).toBeNull();
    expect(r.lens1.verdict).toBe("unrated");
    expect(r.reach.confidence).toBe("low");
  });

  it("is unrated when no posts are usable", () => {
    const r = runCheck({ quote: QUOTE, posts: [post(1, 1, { isPinned: true })], targetBand: { low: 1, high: 2 }, asOf: AS_OF });
    if (!r.ok) throw new Error("expected ok");
    expect(r.lens1.reason?.code).toBe("no_reach");
    expect(r.lens1.reason?.message).toMatch(/no usable reach/);
    expect(r.fairRate).toBeNull();
    expect(r.valueScore).toBeNull();
  });

  it("rejects invalid input with field-level errors", () => {
    const bad = runCheck({
      quote: { platform: "myspace" as never, followers: 0, deliverable: " ", rateIdr: -1 },
      posts: [{ ...post(1, -5), postDate: "2026-02-30", isPinned: "yes" as never, isSponsored: "no" as never, likes: Number.NaN }],
      targetBand: { low: 5, high: 1 },
      marketBand: { low: 0, high: 1 },
      asOf: AS_OF,
      settings: { brandedFactor: 0, maturityDays: -1, maxPosts: 0 },
    });
    expect(bad.ok).toBe(false);
    if (bad.ok) return;
    const fields = bad.errors.map((e) => e.field);
    for (const f of [
      "platform",
      "followers",
      "deliverable",
      "rate_idr",
      "post_date",
      "views",
      "likes",
      "is_pinned",
      "is_sponsored",
      "target_band",
      "market_band",
      "branded_factor",
      "maturity_days",
      "max_posts",
    ]) {
      expect(fields).toContain(f);
    }
    expect(bad.errors.find((e) => e.field === "views")?.row).toBe(1);
  });

  it("requires exactly one input mode", () => {
    const both = runCheck({ quote: QUOTE, posts: EIGHT, quick: { medianViews: 1 }, asOf: AS_OF });
    const neither = runCheck({ quote: QUOTE, asOf: AS_OF });
    expect(both.ok).toBe(false);
    expect(neither.ok).toBe(false);
  });

  it("validates quick stats", () => {
    const cases = [
      { medianViews: 0 },
      { medianViews: 100, lowViews: 200 },
      { medianViews: 100, lowViews: -1 },
      { medianViews: 100, highViews: 50 },
      { medianViews: 100, highViews: Number.NaN },
      { medianViews: 100, medianEngagements: -3 },
    ];
    for (const quick of cases) {
      const r = runCheck({ quote: QUOTE, quick, asOf: AS_OF });
      expect(r.ok, JSON.stringify(quick)).toBe(false);
    }
  });
});

describe("weak-case pricing and the sponsored-post warning", () => {
  const input = { quote: QUOTE, quick: { medianViews: 450_000, lowViews: 275_000, highViews: 625_000 }, targetBand: { low: 10_000, high: 40_000 }, asOf: AS_OF };

  it("prices on P25 and leaves the verdict alone", () => {
    const typical = runCheck(input);
    const weak = runCheck({ ...input, settings: { priceOn: "weak" } });
    if (!typical.ok || !weak.ok) throw new Error("expected ok");
    expect(weak.fairRate).toEqual({ low: 2_750_000, suggested: 6_875_000, high: 11_000_000, bandSource: "lens1", pricedOn: "weak" });
    expect([weak.lens1, weak.valueScore]).toEqual([typical.lens1, typical.valueScore]);
  });

  it("never suggests Rp 0", () => {
    const zero = runCheck({ ...input, quick: { medianViews: 450_000, lowViews: 0 }, settings: { priceOn: "weak" } });
    expect(zero.ok && zero.fairRate).toBeNull();
  });

  it("warns only for unadjusted non-sponsored posts", () => {
    const check = (posts: Post[], brandedFactor = 1) => {
      const r = runCheck({ quote: QUOTE, posts, asOf: AS_OF, settings: { brandedFactor } });
      if (!r.ok) throw new Error("expected ok");
      return usesNormalPosts(r.reach);
    };
    const normal = Array.from({ length: 6 }, (_, i) => post(i + 10, 1000));
    expect(check(normal)).toBe(true);
    expect(check(normal, 0.8)).toBe(false);
    expect(check(normal.map((p) => ({ ...p, isSponsored: true })))).toBe(false);
    expect(check([])).toBe(false);
  });
});
