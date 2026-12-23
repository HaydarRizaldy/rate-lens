import { describe, expect, it } from "vitest";
import { calibrateCreator, DEFAULT_SETTINGS, runBatch, summariseCalibration, type BatchQuote, type Post } from "@/engine";

const AS_OF = "2026-12-20";
// Posts every 3 days from 2026-12-10 back, so all are mature (≥ 7 days) and the first is the newest.
const posts = (creatorId: string, views: number[], dates?: string[]): Post[] =>
  views.map((v, i) => ({
    postId: `${creatorId}-${i + 1}`,
    creatorId,
    postDate: dates?.[i] ?? `2026-12-${String(10 - i).padStart(2, "0")}`,
    views: v,
    likes: 0,
    comments: 0,
    shares: 0,
    isPinned: false,
  }));

// Hand-checked: hide the newest (200). The rest [100,110,120,130,140,150,160] give
// P25 = 110 + 0.5×10 = 115, P50 = 130, P75 = 140 + 0.5×10 = 145. 200 is outside; error = 70/130.
// The IQR rule on all eight keeps 200 (Q1 117.5, Q3 152.5, upper fence 205).
const EIGHT = [200, 100, 110, 120, 130, 140, 150, 160];

describe("calibrateCreator", () => {
  it("hides the newest used post and predicts it from the rest", () => {
    const r = calibrateCreator("a", "tiktok", posts("a", EIGHT), AS_OF, DEFAULT_SETTINGS);
    expect(r).toMatchObject({ creatorId: "a", hiddenId: "a-1", actual: 200, p25: 115, p50: 130, p75: 145, inside: false });
    expect(r?.error).toBeCloseTo(70 / 130, 12);
  });

  it("counts both ends of the range as inside", () => {
    const r = calibrateCreator("a", "tiktok", posts("a", [145, ...EIGHT.slice(1)]), AS_OF, DEFAULT_SETTINGS);
    expect(r).toMatchObject({ actual: 145, p75: 145, inside: true });
  });

  it("breaks a newest-date tie by file order", () => {
    const dates = ["2026-12-01", "2026-12-10", "2026-12-10", "2026-11-30", "2026-11-29", "2026-11-28", "2026-11-27", "2026-11-26"];
    expect(calibrateCreator("a", "tiktok", posts("a", EIGHT, dates), AS_OF, DEFAULT_SETTINGS)?.hiddenId).toBe("a-2");
  });

  it("skips a newest post the engine didn't use, and creators with fewer than 7 used posts", () => {
    const withRecent = [...posts("a", [999]).map((p) => ({ ...p, postId: "recent", postDate: "2026-12-18" })), ...posts("a", EIGHT)];
    expect(calibrateCreator("a", "tiktok", withRecent, AS_OF, DEFAULT_SETTINGS)?.hiddenId).toBe("a-1");
    expect(calibrateCreator("a", "tiktok", posts("a", EIGHT.slice(0, 6)), AS_OF, DEFAULT_SETTINGS)).toBeNull();
  });

  it("predicts before the branded factor", () => {
    expect(calibrateCreator("a", "tiktok", posts("a", EIGHT), AS_OF, { ...DEFAULT_SETTINGS, brandedFactor: 0.5 })?.p50).toBe(130);
  });

  it("leaves the error empty when P50 is 0", () => {
    const r = calibrateCreator("a", "tiktok", posts("a", [0, 0, 0, 0, 0, 0, 0, 0]), AS_OF, DEFAULT_SETTINGS);
    expect(r).toMatchObject({ p50: 0, inside: true, error: null });
  });
});

describe("summariseCalibration", () => {
  it("reports coverage and median error per platform and overall", () => {
    const row = (platform: "tiktok" | "youtube", inside: boolean, error: number | null) =>
      ({ creatorId: "x", platform, hiddenId: "h", actual: 1, p25: 0, p50: 1, p75: 2, inside, error }) as const;
    const c = summariseCalibration([row("youtube", true, 0.1), row("tiktok", false, 0.5), row("tiktok", true, -0.1), row("tiktok", true, null)]);
    expect(c.groups.map((g) => g.platform)).toEqual(["tiktok", "youtube"]);
    expect(c.groups[0]).toMatchObject({ n: 3, coverage: 2 / 3 });
    expect(c.groups[0].medianError).toBeCloseTo(0.2, 12); // median of 0.5 and −0.1
    expect(c.overall).toMatchObject({ platform: "all", n: 4, coverage: 0.75 });
    expect(c.overall?.medianError).toBeCloseTo(0.1, 12);
    expect(summariseCalibration([]).overall).toBeNull();
  });
});

describe("batch calibration", () => {
  it("runs on the shortlist's posts, in quote order", () => {
    const q = (creatorId: string, platform: BatchQuote["platform"]): BatchQuote => ({ creatorId, platform, followers: 50_000, deliverable: "video", rateIdr: 1_000_000 });
    const r = runBatch({
      quotes: [q("b", "youtube"), q("a", "tiktok"), q("short", "tiktok")],
      posts: [...posts("a", EIGHT), ...posts("b", [130, ...EIGHT.slice(1)]), ...posts("short", [1, 2, 3])].map((p) => ({ ...p, postId: undefined })),
      asOf: AS_OF,
    });
    if (!r.ok) throw new Error("expected ok");
    expect(r.calibration.rows.map((x) => [x.creatorId, x.hiddenId, x.inside])).toEqual([
      ["b", "row-9", true],
      ["a", "row-1", false],
    ]);
    expect(r.calibration.overall).toMatchObject({ n: 2, coverage: 0.5 });
  });
});
