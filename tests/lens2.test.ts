import { describe, expect, it } from "vitest";
import { flagKeyword, runBatch, runLens2, type BatchQuote, type Deal, type Post, type Quote } from "@/engine";

const QUOTE: Quote = { platform: "tiktok", followers: 250_000, deliverable: "video", rateIdr: 10_000_000 }; // mid tier
const deal = (creatorId: string, period: string, rateIdr: number, extra: Partial<Deal> = {}): Deal => ({
  creatorId,
  platform: "tiktok",
  deliverable: "video",
  rateIdr,
  period,
  ...extra,
});

// Hand-checked fixture (PRD §7.3):
// own history for cr-1: 2026-03 has 8M and 9M (median 8.5M), 2026-06 has 7.5M; a 12M bundle in 2026-09 is flagged.
// peers (mid tier, tiktok video): p1..p6 at 6M, 7M (latest of p2), 8M, 9M, 10M, 11M → P25 7.25M, P50 8.5M, P75 9.75M.
const DEALS: Deal[] = [
  deal("cr-1", "2026-03", 8_000_000),
  deal("cr-1", "2026-03", 9_000_000),
  deal("cr-1", "2026-06", 7_500_000),
  deal("cr-1", "2026-09", 12_000_000, { notes: "Bundled with 2 stories" }), // deal-4, flagged
  deal("p1", "2026-04", 6_000_000, { followers: 120_000 }),
  deal("p2", "2026-01", 5_000_000, { followers: 150_000 }),
  deal("p2", "2026-05", 7_000_000, { followers: 160_000 }), // p2 counts once, at its latest period
  deal("p3", "2026-04", 8_000_000, { followers: 300_000, notes: "embundle is not a keyword match" }),
  deal("p4", "2026-04", 9_000_000, { followers: 400_000 }),
  deal("p5", "2026-04", 10_000_000, { followers: 200_000 }),
  deal("p6", "2026-04", 11_000_000, { followers: 499_999 }),
  deal("p7", "2026-04", 30_000_000, { followers: 600_000 }), // macro: other tier
  deal("p8", "2026-04", 9_000_000), // no followers: can't be a peer
  deal("p9", "2026-04", 9_000_000, { followers: 200_000, platform: "instagram_reels", deliverable: "reel" }), // other platform
];

describe("flagKeyword", () => {
  it("matches words that start with a keyword, in list order, and ignores near-misses", () => {
    expect(flagKeyword("Bundled with 2 stories", ["boost", "bundle"])).toBe("bundle");
    expect(flagKeyword("BOOSTED post + bundle", ["bundle", "boost"])).toBe("bundle");
    expect(flagKeyword("embundle", ["bundle"])).toBeNull();
    expect(flagKeyword(undefined, ["bundle"])).toBeNull();
    expect(flagKeyword("bundle", [" ", "  "])).toBeNull();
  });
});

describe("runLens2", () => {
  it("rates against distinct same-tier peers and flags own history", () => {
    const r = runLens2({ quote: QUOTE, creatorId: "cr-1", deals: DEALS });
    if (!r.ok) throw new Error("expected ok");
    expect(r.flagged).toEqual([{ id: "deal-4", keyword: "bundle", kept: false }]);
    expect(r.peerCount).toBe(6);
    expect(r.peersSkippedNoFollowers).toBe(1);
    expect(r.peers?.p25).toBeCloseTo(7_250_000, 6);
    expect(r.peers?.p50).toBeCloseTo(8_500_000, 6);
    expect(r.peers?.p75).toBeCloseTo(9_750_000, 6);
    expect(r.verdict).toEqual({ verdict: "overpriced", lean: null, reason: null }); // 10M > P75 9.75M

    expect(r.ownHistory?.points.map((p) => [p.period, p.rate])).toEqual([
      ["2026-03", 8_500_000],
      ["2026-06", 7_500_000],
    ]);
    expect(r.ownHistory?.points[0].changePct).toBeNull();
    expect(r.ownHistory?.points[1].changePct).toBeCloseTo(7.5 / 8.5 - 1, 9);
    expect(r.ownHistory?.flag).toBe("above"); // 10M > 7.5M × 1.3 = 9.75M
    expect(r.ownHistory?.vsLatest).toBeCloseTo(10 / 7.5 - 1, 9);
  });

  it("uses a re-included flagged deal", () => {
    const r = runLens2({ quote: QUOTE, creatorId: "cr-1", deals: DEALS, settings: { includeDealIds: ["deal-4"] } });
    if (!r.ok) throw new Error("expected ok");
    expect(r.flagged).toEqual([{ id: "deal-4", keyword: "bundle", kept: true }]);
    expect(r.ownHistory?.latest).toEqual({ period: "2026-09", rate: 12_000_000, changePct: 12 / 7.5 - 1 });
    expect(r.ownHistory?.flag).toBe("within"); // 8.4M ≤ 10M ≤ 15.6M
  });

  it("flags below own history and gives fair or underpriced against peers", () => {
    const below = runLens2({ quote: { ...QUOTE, rateIdr: 5_000_000 }, creatorId: "cr-1", deals: DEALS });
    if (!below.ok) throw new Error("expected ok");
    expect(below.ownHistory?.flag).toBe("below"); // 5M < 7.5M × 0.7 = 5.25M
    expect(below.verdict.verdict).toBe("underpriced"); // 5M < P25 7.25M
    const fair = runLens2({ quote: { ...QUOTE, rateIdr: 9_750_000 }, creatorId: "cr-1", deals: DEALS });
    expect(fair.ok && fair.verdict.verdict).toBe("fair"); // P75 itself is inside
  });

  it("normalises creator ids and deliverables", () => {
    const r = runLens2({ quote: { ...QUOTE, deliverable: "  Video " }, creatorId: " CR-1", deals: DEALS });
    if (!r.ok) throw new Error("expected ok");
    expect(r.ownHistory?.points).toHaveLength(2);
    expect(r.peerCount).toBe(6);
  });

  it("treats everyone as a peer when the quote names no creator", () => {
    const r = runLens2({ quote: QUOTE, creatorId: "", deals: DEALS });
    if (!r.ok) throw new Error("expected ok");
    expect(r.ownHistory).toBeNull();
    expect(r.peerCount).toBe(6);
    expect(r.peersSkippedNoFollowers).toBe(2); // p8 and cr-1 have no follower counts
  });

  it("is unrated with no deals or too few peers", () => {
    const none = runLens2({ quote: QUOTE, creatorId: "cr-1", deals: [] });
    expect(none.ok && none.verdict.reason?.code).toBe("no_deals");
    const few = runLens2({ quote: QUOTE, creatorId: "cr-1", deals: DEALS, settings: { minPeers: 7 } });
    if (!few.ok) throw new Error("expected ok");
    expect(few.verdict.verdict).toBe("unrated");
    expect(few.verdict.reason).toMatchObject({ code: "not_enough_peers", params: { count: 6, needed: 7 } });
    expect(few.peers).toBeNull();
  });

  it("validates deal rows", () => {
    const r = runLens2({
      quote: QUOTE,
      creatorId: "",
      deals: [deal(" ", "2026-13", 0, { followers: -1, deliverable: "" }), { ...deal("x", "2026-01", 1), platform: "myspace" as Deal["platform"] }],
    });
    if (r.ok) throw new Error("expected errors");
    expect(r.errors.map((e) => [e.row, e.code])).toEqual([
      [1, "creator_id_required"],
      [1, "deliverable_required"],
      [1, "rate_invalid"],
      [1, "period_invalid"],
      [1, "followers_invalid"],
      [2, "platform_invalid"],
    ]);
  });
});

describe("runBatch", () => {
  const AS_OF = "2026-12-20";
  // Eight posts aged 20–27 days at a flat view count, so P25 = P50 = P75 = views.
  const posts = (creatorId: string, views: number): Post[] =>
    Array.from({ length: 8 }, (_, i) => ({
      creatorId,
      postDate: `2026-11-${String(23 - i).padStart(2, "0")}`,
      views,
      likes: 0,
      comments: 0,
      shares: 0,
      isPinned: false,
    }));
  const q = (creatorId: string, rateIdr = 2_000_000): BatchQuote => ({ creatorId, platform: "tiktok", followers: 50_000, deliverable: "video", rateIdr });
  const band = { low: 16_000, high: 24_000 }; // mid 20,000

  it("ranks by value score, breaks ties by creator id, and lists creators without posts last", () => {
    const r = runBatch({
      quotes: [q("nopost"), q("beta"), q("zeta"), q("alpha")],
      posts: [...posts("beta", 100_000), ...posts("zeta", 200_000), ...posts("ALPHA ", 100_000), ...posts("ghost", 1)],
      targetBand: band,
      asOf: AS_OF,
    });
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    // CPM: zeta 10,000 → score 2; alpha and beta 20,000 → score 1; nopost has no reach.
    expect(r.rows.map((x) => [x.rank, x.creatorId, x.check.valueScore])).toEqual([
      [1, "zeta", 2],
      [2, "alpha", 1],
      [3, "beta", 1],
      [4, "nopost", null],
    ]);
    expect(r.ignoredPosts).toBe(8);
    expect(r.warnings[0]).toMatchObject({ code: "warn_posts_ignored", params: { count: 8 } });
    expect(r.rows[3].lens2.verdict.reason?.code).toBe("no_deals");
    expect(r.rows[0].check.reach.usedIds[0]).toBe("row-9"); // ids come from the whole posts file
  });

  it("reports duplicate creators, posts without a creator and bad quote rows", () => {
    const r = runBatch({
      quotes: [q("a"), q(" A "), { ...q("b"), rateIdr: 0 }],
      posts: [{ ...posts("a", 1)[0], creatorId: undefined }],
      deals: [deal("a", "2026-1", 1)],
      asOf: AS_OF,
    });
    if (r.ok) throw new Error("expected errors");
    expect(r.errors.map((e) => [e.field, e.row, e.code])).toEqual([
      ["quotes creator_id", 2, "duplicate_creator"],
      ["quotes rate_idr", 3, "rate_invalid"],
      ["posts creator_id", 1, "post_creator_missing"],
      ["deals period", 1, "period_invalid"],
    ]);
  });
});
