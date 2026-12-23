import { describe, expect, it } from "vitest";
import { bandFromTarget, runCheck, type FairRate, type Quote, type Reach, type Verdict } from "@/engine";
import { DEMO_CREATORS, DEMO_TARGET_CPM, demoPostsCsv } from "@/lib/demo";
import { formatCount, formatCpm, formatIdr, formatSmallIdr, orDash } from "@/lib/format";
import { parseDate, parseNumber, parseOptionalNumber, parsePostsCsv } from "@/lib/parse";
import { recommend } from "@/lib/recommendation";

/** Display strings join "Rp" with a non-breaking space; compare them as plain text. */
const rated = (verdict: Verdict) => ({ verdict, lean: null });
const plain = (s: string | undefined) => s?.replace(/\u00a0/g, " ");

describe("parseNumber", () => {
  it("reads plain, grouped and Rp-prefixed numbers", () => {
    expect(parseNumber("9000000")).toBe(9_000_000);
    expect(parseNumber("9,000,000")).toBe(9_000_000);
    expect(parseNumber("9.000.000")).toBe(9_000_000);
    expect(parseNumber("Rp 9.000.000")).toBe(9_000_000);
    expect(parseNumber("rp9,000")).toBe(9_000);
    expect(parseNumber(" 1 500 ")).toBe(1_500);
    expect(parseNumber("0.6")).toBe(0.6);
    expect(parseNumber(42)).toBe(42);
  });
  it("rejects anything ambiguous or empty", () => {
    for (const bad of ["", "  ", "abc", "1.2.3", "9,00", "1e5", null, undefined]) {
      expect(Number.isNaN(parseNumber(bad as string))).toBe(true);
    }
    expect(parseOptionalNumber("")).toBeUndefined();
    expect(parseOptionalNumber("12")).toBe(12);
  });
});

describe("parseDate", () => {
  it("accepts ISO and DD/MM/YYYY", () => {
    expect(parseDate("2026-11-02")).toBe("2026-11-02");
    expect(parseDate("2/11/2026")).toBe("2026-11-02");
    expect(parseDate("31/02/2026")).toBeNull();
    expect(parseDate("11-02-2026")).toBeNull();
    expect(parseDate(undefined)).toBeNull();
  });
});

describe("parsePostsCsv", () => {
  it("parses the template shape, with header variations", () => {
    const csv = ["Creator ID,Post Date,Views,Likes,Comments,Shares,Is Pinned,Is Sponsored", "a,2026-11-02,\"120,000\",5400,210,90,FALSE,yes", "a,03/11/2026,98000,4100,160,60,,"].join("\n");
    const r = parsePostsCsv(csv);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.creatorIds).toEqual(["a"]);
    expect(r.posts[0]).toMatchObject({ postId: "row-1", postDate: "2026-11-02", views: 120_000, isPinned: false, isSponsored: true });
    expect(r.posts[1]).toMatchObject({ postDate: "2026-11-03", isPinned: false, isSponsored: undefined });
  });
  it("defaults missing optional columns and warns", () => {
    const r = parsePostsCsv("post_date,views\n2026-11-02,100");
    expect(r.errors).toEqual([]);
    expect(r.posts[0]).toMatchObject({ likes: 0, comments: 0, shares: 0, isPinned: false });
    expect(r.warnings).toHaveLength(2);
    expect(r.warnings[0].message).toMatch(/looks higher/);
  });
  it("uses a post_id column when present", () => {
    const r = parsePostsCsv("post_id,post_date,views\nabc,2026-11-02,100");
    expect(r.posts[0].postId).toBe("abc");
  });
  it("reports missing required columns and bad cells", () => {
    expect(parsePostsCsv("date,views\n2026-11-02,1").errors[0]).toMatchObject({ field: "post_date", row: null });
    const r = parsePostsCsv("post_date,views,is_pinned,is_sponsored\nnope,1,maybe,perhaps");
    expect(r.errors.map((e) => e.field)).toEqual(["post_date", "is_pinned", "is_sponsored"]);
    expect(r.errors[0].row).toBe(1);
  });
  it("surfaces CSV structure errors", () => {
    const r = parsePostsCsv('post_date,views\n2026-11-02,"100');
    expect(r.errors.some((e) => e.field === "csv")).toBe(true);
  });
});

describe("format", () => {
  it("rounds money and CPM for display", () => {
    expect(plain(formatIdr(11_250_400))).toBe("Rp 11,250,000");
    expect(plain(formatIdr(11_250_400, "id"))).toBe("Rp 11.250.000");
    expect(plain(formatCpm(32_727.27))).toBe("Rp 32,700");
    expect(plain(formatSmallIdr(19.6))).toBe("Rp 20");
  });
  it("shortens counts", () => {
    expect(formatCount(950)).toBe("950");
    expect(formatCount(1_500)).toBe("1.5K");
    expect(formatCount(450_000)).toBe("450K");
    expect(formatCount(1_234_567)).toBe("1.2M");
    expect(formatCount(25_000_000)).toBe("25M");
  });
  it("shows a dash for missing values", () => {
    expect(orDash(null, String)).toBe("—");
    expect(orDash(3, String)).toBe("3");
  });
});

describe("recommend", () => {
  const quote: Quote = { platform: "tiktok", followers: 250_000, deliverable: "video", rateIdr: 9_000_000 };
  const reach = { views: { p25: 275_000, p50: 450_000, p75: 625_000 } } as Reach;
  const fair: FairRate = { low: 4_500_000, suggested: 11_250_000, high: 18_000_000, bandSource: "lens1", pricedOn: "typical" };

  it("recommends accepting when the quote is at or below the suggested rate", () => {
    const r = recommend(quote, reach, fair, rated("underpriced"), "en");
    expect(r?.kind).toBe("accept");
    expect(plain(r?.text)).toBe("Accept. Rp 9,000,000 is at or below the suggested rate (Rp 11,250,000).");
    expect(recommend({ ...quote, rateIdr: 11_250_000 }, reach, fair, rated("fair"), "id")?.kind).toBe("accept");
  });
  it("writes a counteroffer when the quote is above the suggested rate", () => {
    const en = recommend({ ...quote, rateIdr: 15_000_000 }, reach, fair, rated("overpriced"), "en", "Sam");
    expect({ ...en, text: plain(en?.text) }).toEqual({
      kind: "counter",
      suggested: 11_250_000,
      text: "Hi Sam, thanks for the quote. Your recent posts typically get around 450K views, so our budget for one video is Rp 4,500,000–Rp 18,000,000. Would Rp 11,250,000 work for you?",
    });
    const id = recommend({ ...quote, rateIdr: 15_000_000 }, reach, fair, rated("borderline"), "id");
    expect(id?.text).toMatch(/^Halo, terima kasih/);
    expect(plain(id?.text)).toContain("Rp 11.250.000");
  });
  it("says fine to accept, or try the suggested rate, when a Fair quote is above it", () => {
    const r = recommend({ ...quote, rateIdr: 12_000_000 }, reach, fair, rated("fair"), "en");
    expect(r?.kind).toBe("accept");
    expect(plain(r?.text)).toBe(
      "Fair. Rp 12,000,000 is within your range, so it's fine to accept. If you'd like to negotiate, you could try Rp 11,250,000, the middle of your range.",
    );
    expect(plain(recommend({ ...quote, rateIdr: 12_000_000 }, reach, fair, rated("fair"), "id")?.text)).toMatch(/^Wajar\. Rp 12\.000\.000/);
  });
  it("prices on the weak case without contradicting the verdict", () => {
    const weak: FairRate = { low: 2_750_000, suggested: 6_875_000, high: 11_000_000, bandSource: "lens1", pricedOn: "weak" };
    expect(plain(recommend({ ...quote, rateIdr: 20_000_000 }, reach, weak, rated("overpriced"), "en")?.text)).toMatch(/Your quieter recent posts get around 275K views/);
    const fairQuote = recommend(quote, reach, weak, rated("fair"), "en");
    expect(fairQuote?.kind).toBe("accept");
    expect(plain(fairQuote?.text)).toMatch(/is within your range\. To allow for a weak post, you could try Rp 6,875,000/);
    const under = recommend(quote, reach, weak, { verdict: "borderline", lean: "under" }, "en");
    expect(under?.kind).toBe("accept");
    expect(plain(under?.text)).toMatch(/is below your range/);
    expect(recommend(quote, reach, weak, { verdict: "borderline", lean: "over" }, "id")?.kind).toBe("counter");
  });
  it("gives nothing without a fair rate or reach", () => {
    expect(recommend(quote, reach, null, rated("overpriced"), "en")).toBeNull();
    expect(recommend(quote, { views: null } as Reach, fair, rated("overpriced"), "en")).toBeNull();
  });
});

describe("demo data", () => {
  const asOf = "2026-12-19";
  it("is deterministic and parses cleanly", () => {
    for (const c of DEMO_CREATORS) {
      const csv = demoPostsCsv(c.id, asOf);
      expect(demoPostsCsv(c.id, asOf)).toBe(csv);
      const parsed = parsePostsCsv(csv);
      expect(parsed.errors).toEqual([]);
      expect(parsed.posts).toHaveLength(17);
    }
    expect(() => demoPostsCsv("nope", asOf)).toThrow();
  });
  it("covers every verdict and both confidence extremes with the demo target", () => {
    const verdicts = new Set<string>();
    const confidences = new Set<string>();
    for (const c of DEMO_CREATORS) {
      const r = runCheck({ quote: c, posts: parsePostsCsv(demoPostsCsv(c.id, asOf)).posts, targetBand: bandFromTarget(DEMO_TARGET_CPM), asOf });
      if (!r.ok) throw new Error(c.id);
      verdicts.add(r.lens1.verdict);
      confidences.add(r.reach.confidence);
      // every demo shows the cleaning step at work
      expect(r.reach.excluded.some((e) => e.reason === "too_recent")).toBe(true);
      expect(r.reach.excluded.some((e) => e.reason === "pinned")).toBe(true);
    }
    expect([...verdicts].sort()).toEqual(["borderline", "fair", "overpriced", "underpriced"]);
    expect(confidences.has("low") && confidences.has("high")).toBe(true);
  });
  it("shifts dates with the as-of date so the demo never goes stale", () => {
    const a = parsePostsCsv(demoPostsCsv("demo-01", "2026-12-19")).posts[0].postDate;
    const b = parsePostsCsv(demoPostsCsv("demo-01", "2027-03-01")).posts[0].postDate;
    expect(a).toBe("2026-12-17");
    expect(b).toBe("2027-02-27");
  });
});
