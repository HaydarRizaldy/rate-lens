import { describe, expect, it } from "vitest";
import Papa from "papaparse";
import { runBatch, runLens2, type FairRate, type Quote, type Reach, type Verdict } from "@/engine";
import { DEMO_CREATORS, demoDealsCsv, demoShortlist } from "@/lib/demo";
import { EXPORT_COLUMNS, shortlistCsv } from "@/lib/exportCsv";
import { DEFAULT_FORM, formReducer } from "@/lib/formState";
import { parseDealsCsv, parsePeriod, parsePlatform, parsePostsCsv, parseQuotesCsv } from "@/lib/parse";
import { recommend } from "@/lib/recommendation";

const rated = (verdict: Verdict) => ({ verdict, lean: null });
const plain = (s?: string) => s?.replace(/\u00a0/g, " ");

describe("deal and quote parsing", () => {
  it("reads friendly platform names and MM/YYYY periods", () => {
    expect(parsePlatform("IG Reels")).toBe("instagram_reels");
    expect(parsePlatform(" TikTok ")).toBe("tiktok");
    expect(parsePlatform("instagram-feed")).toBe("instagram_feed");
    expect(parsePlatform("myspace")).toBe("myspace");
    expect(parsePeriod("6/2026")).toBe("2026-06");
    expect(parsePeriod("2026-06")).toBe("2026-06");
  });

  it("parses deals, keeping empty optional cells undefined", () => {
    const r = parseDealsCsv("creator_id,platform,deliverable,rate_idr,period,brand,notes,followers\n a ,TikTok,Video,Rp 9.000.000,06/2026,,,\nb,tiktok,video,1000000,2026-07,Brand A,boosted,120000");
    expect(r.errors).toEqual([]);
    expect(r.creatorIds).toEqual(["a", "b"]);
    expect(r.deals[0]).toEqual({ creatorId: "a", platform: "tiktok", deliverable: "Video", rateIdr: 9_000_000, period: "2026-06", brand: undefined, notes: undefined, followers: undefined });
    expect(r.deals[1]).toMatchObject({ brand: "Brand A", notes: "boosted", followers: 120_000 });
  });

  it("reports missing deal and quote columns", () => {
    expect(parseDealsCsv("creator_id,rate_idr\na,1").errors.map((e) => e.params.column)).toEqual(["platform", "deliverable", "period"]);
    expect(parseQuotesCsv("creator_id\na").errors).toHaveLength(4);
  });

  it("parses quotes", () => {
    const r = parseQuotesCsv("creator_id,platform,followers,deliverable,rate_idr\nx,IG Reels,95.000,reel,1500000");
    expect(r.quotes).toEqual([{ creatorId: "x", platform: "instagram_reels", followers: 95_000, deliverable: "reel", rateIdr: 1_500_000 }]);
  });
});

describe("demo deals", () => {
  it("parse cleanly and give every Lens 2 outcome across the demos", () => {
    const verdicts = new Set<string>();
    const flags = new Set<string>();
    for (const c of DEMO_CREATORS) {
      const { deals, errors } = parseDealsCsv(demoDealsCsv(c.id));
      expect(errors).toEqual([]);
      const r = runLens2({ quote: c, creatorId: c.id, deals });
      if (!r.ok) throw new Error("expected ok");
      verdicts.add(r.verdict.verdict);
      flags.add(r.ownHistory?.flag ?? "none");
    }
    expect([...verdicts].sort()).toEqual(["fair", "overpriced", "underpriced", "unrated"]);
    expect([...flags].sort()).toEqual(["above", "below", "none", "within"]);
    expect(demoDealsCsv("demo-01")).toBe(demoDealsCsv("demo-01")); // deterministic
    expect(() => demoDealsCsv("nope")).toThrow();
  });

  it("load with a demo in the single check", () => {
    const s = formReducer(DEFAULT_FORM, { type: "demo", id: "demo-02", today: "2026-12-20" });
    expect(s.dealCreatorId).toBe("demo-02");
    expect(s.dealsText).toContain("demo-02,instagram_reels,reel");
    expect(formReducer(s, { type: "toggleDeal", id: "deal-3" }).includeDealIds).toEqual(["deal-3"]);
  });
});

describe("demo shortlist and export", () => {
  const d = demoShortlist("2026-12-20");
  const quotes = parseQuotesCsv(d.quotesCsv);
  const posts = parsePostsCsv(d.postsCsv);
  const deals = parseDealsCsv(d.dealsCsv);
  const r = runBatch({ quotes: quotes.quotes, posts: posts.posts, deals: deals.deals, targetBand: { low: 17_000, high: 23_000 }, asOf: "2026-12-20" });

  it("ranks all ten demo creators", () => {
    expect([quotes.errors, posts.errors, deals.errors]).toEqual([[], [], []]);
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    expect(r.rows).toHaveLength(10);
    expect(r.ignoredPosts).toBe(0);
    const scores = r.rows.map((x) => x.check.valueScore as number);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
  });

  it("exports one rounded row per creator", () => {
    if (!r.ok) throw new Error("expected ok");
    const parsed = Papa.parse<Record<string, string>>(shortlistCsv(r.rows), { header: true });
    expect(parsed.meta.fields).toEqual([...EXPORT_COLUMNS]);
    expect(parsed.data).toHaveLength(10);
    const first = parsed.data[0];
    expect(first.rank).toBe("1");
    expect(Number(first.suggested_rate) % 1000).toBe(0);
    expect(Number(first.p50_cpm) % 100).toBe(0);
    expect(first.value_score).toMatch(/^\d+\.\d{2}$/);
    expect(first.lens3).toBe("unrated");
  });
});

describe("counteroffer with own history", () => {
  const quote: Quote = { platform: "tiktok", followers: 250_000, deliverable: "video", rateIdr: 15_000_000 };
  const reach = { views: { p25: 275_000, p50: 450_000, p75: 625_000 } } as Reach;
  const fair: FairRate = { low: 4_500_000, suggested: 11_250_000, high: 18_000_000, bandSource: "lens1", pricedOn: "typical" };

  it("cites the creator's latest clean rate", () => {
    const own = { rate: 10_000_000, period: "2026-09" };
    expect(plain(recommend(quote, reach, fair, rated("overpriced"), "en", "", own)?.text)).toMatch(/For reference, our last video together \(2026-09\) was Rp 10,000,000\.$/);
    expect(plain(recommend(quote, reach, fair, rated("overpriced"), "id", "", own)?.text)).toMatch(/Sebagai referensi, kerja sama video terakhir kita \(2026-09\) di harga Rp 10\.000\.000\.$/);
    expect(recommend(quote, reach, fair, rated("overpriced"), "en")?.text).not.toMatch(/For reference/);
  });
});
