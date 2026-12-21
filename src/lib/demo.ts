import { tierOf, type Platform } from "../engine/index.ts";

// Seeded synthetic demo creators (PRD §6 v1 item 8). Nothing here is a real creator or a real rate.

/** mulberry32: tiny deterministic PRNG, so the demo is identical on every load. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normal from two uniforms (Box–Muller). */
const normal = (rand: () => number) => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());

export type DemoCreator = {
  id: string;
  label: string;
  story: string;
  platform: Platform;
  followers: number;
  deliverable: string;
  rateIdr: number;
};

type Profile = DemoCreator & { medianViews: number; spread: number; sponsoredAt: number[]; sponsoredLift: number; spike: boolean };

const PROFILES: Profile[] = [
  { id: "demo-01", label: "Steady mid-tier", story: "Consistent views, fairly priced", platform: "tiktok", followers: 250_000, deliverable: "video", rateIdr: 7_500_000, medianViews: 420_000, spread: 0.35, sponsoredAt: [5], sponsoredLift: 0.8, spike: false },
  { id: "demo-02", label: "Overpriced macro", story: "Big following, views lag behind the price", platform: "instagram_reels", followers: 820_000, deliverable: "reel", rateIdr: 45_000_000, medianViews: 260_000, spread: 0.4, sponsoredAt: [5, 11], sponsoredLift: 0.7, spike: false },
  { id: "demo-03", label: "Bargain micro", story: "Small account that punches above its weight", platform: "tiktok", followers: 48_000, deliverable: "video", rateIdr: 1_500_000, medianViews: 210_000, spread: 0.45, sponsoredAt: [], sponsoredLift: 0.9, spike: false },
  { id: "demo-04", label: "Volatile creator", story: "Hits and misses: low data quality", platform: "tiktok", followers: 140_000, deliverable: "video", rateIdr: 2_300_000, medianViews: 180_000, spread: 1.6, sponsoredAt: [7], sponsoredLift: 0.8, spike: false },
  { id: "demo-05", label: "One viral post", story: "An outlier the engine sets aside", platform: "instagram_reels", followers: 95_000, deliverable: "reel", rateIdr: 1_500_000, medianViews: 70_000, spread: 0.3, sponsoredAt: [9], sponsoredLift: 0.8, spike: true },
  { id: "demo-06", label: "Lots of sponsored posts", story: "Enough sponsored posts to use them instead of normal ones", platform: "tiktok", followers: 310_000, deliverable: "video", rateIdr: 7_000_000, medianViews: 500_000, spread: 0.35, sponsoredAt: [3, 5, 7, 9, 11], sponsoredLift: 0.6, spike: false },
  { id: "demo-07", label: "Feed-post creator", story: "Instagram feed, lower reach per post", platform: "instagram_feed", followers: 180_000, deliverable: "feed post", rateIdr: 5_000_000, medianViews: 60_000, spread: 0.4, sponsoredAt: [], sponsoredLift: 0.8, spike: false },
  { id: "demo-08", label: "YouTube integration", story: "Longer content, steady views", platform: "youtube", followers: 600_000, deliverable: "integration", rateIdr: 34_000_000, medianViews: 1_300_000, spread: 0.3, sponsoredAt: [6], sponsoredLift: 0.85, spike: false },
  { id: "demo-09", label: "Nano creator", story: "Tiny audience, priced to match", platform: "tiktok", followers: 8_500, deliverable: "video", rateIdr: 450_000, medianViews: 15_000, spread: 0.5, sponsoredAt: [], sponsoredLift: 0.8, spike: false },
  { id: "demo-10", label: "Mega celebrity", story: "Huge reach, premium price", platform: "instagram_reels", followers: 3_200_000, deliverable: "reel", rateIdr: 150_000_000, medianViews: 2_400_000, spread: 0.35, sponsoredAt: [4, 10], sponsoredLift: 0.75, spike: false },
];

export const DEMO_CREATORS: DemoCreator[] = PROFILES.map((p) => ({
  id: p.id,
  label: p.label,
  story: p.story,
  platform: p.platform,
  followers: p.followers,
  deliverable: p.deliverable,
  rateIdr: p.rateIdr,
}));

/** Example Lens 1 target used by the demo (an illustration, not a market rate). */
export const DEMO_TARGET_CPM = 20_000;

const addDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/**
 * Posts CSV for one demo creator. Dates are relative to `asOf` so the demo never goes stale:
 * 2 recent posts (inside the 7-day window), 1 pinned post, then 14 mature posts every 4 days.
 */
export function demoPostsCsv(id: string, asOf: string): string {
  const index = PROFILES.findIndex((p) => p.id === id);
  if (index < 0) throw new Error(`unknown demo creator ${id}`);
  const p = PROFILES[index];
  const rand = mulberry32(20261218 + index);
  const rows: string[] = ["creator_id,post_date,views,likes,comments,shares,is_pinned,is_sponsored"];
  const er = 0.03 + rand() * 0.05;

  const offsets = [2, 5, 30, ...Array.from({ length: 14 }, (_, i) => 8 + i * 4)];
  offsets.forEach((daysAgo, i) => {
    const sponsored = p.sponsoredAt.includes(i);
    let views = p.medianViews * Math.exp(p.spread * normal(rand)) * (sponsored ? p.sponsoredLift : 1);
    if (p.spike && i === 6) views *= 9;
    if (daysAgo < 7) views *= daysAgo / 10; // young posts are still growing
    const v = Math.round(views);
    const likes = Math.round(v * er);
    const pinned = i === 2;
    rows.push(
      [p.id, addDays(asOf, -daysAgo), pinned ? v * 6 : v, likes, Math.round(likes * 0.04), Math.round(likes * 0.02), pinned, sponsored].join(","),
    );
  });
  return rows.join("\n");
}

// Synthetic past deals (Lens 2). For each demo creator: their own earlier rates for the same
// deliverable, and same-tier peers whose rates centre on quote × peerCentre, so the demos cover
// every Lens 2 outcome. Periods are fixed months; brands are placeholders.
type DealPlan = { own: [string, number][]; ownFlagged?: [string, number, string]; peerCentre: number; peers: number };

const DEAL_PLANS: Record<string, DealPlan> = {
  "demo-01": { own: [["2026-03", 6_800_000], ["2026-06", 7_000_000], ["2026-09", 7_200_000]], peerCentre: 1, peers: 6 },
  "demo-02": { own: [["2026-04", 28_000_000], ["2026-08", 30_000_000]], peerCentre: 0.6, peers: 6 },
  "demo-03": { own: [["2026-05", 2_200_000], ["2026-09", 2_300_000]], peerCentre: 1.6, peers: 6 },
  "demo-04": { own: [], peerCentre: 1, peers: 6 },
  "demo-05": { own: [["2026-06", 1_200_000], ["2026-09", 1_300_000]], ownFlagged: ["2026-10", 2_500_000, "Bundle: 3 reels + 2 stories"], peerCentre: 1, peers: 6 },
  "demo-06": { own: [["2026-05", 5_500_000], ["2026-09", 6_000_000]], peerCentre: 0.9, peers: 6 },
  "demo-07": { own: [["2026-07", 4_000_000]], peerCentre: 1, peers: 4 },
  "demo-08": { own: [["2026-02", 22_000_000], ["2026-08", 25_000_000]], peerCentre: 1.1, peers: 6 },
  "demo-09": { own: [], peerCentre: 0.8, peers: 6 },
  "demo-10": { own: [["2026-06", 160_000_000]], peerCentre: 1.25, peers: 6 },
};

const BRANDS = ["Brand A", "Brand B", "Brand C", "Brand D", "Brand E", "Brand F"];
const DEAL_HEADER = "creator_id,platform,deliverable,rate_idr,period,brand,notes,followers";

function dealRows(index: number): string[] {
  const p = PROFILES[index];
  const plan = DEAL_PLANS[p.id];
  const rand = mulberry32(20261222 + index);
  const rows: string[] = [];
  const row = (creator: string, rate: number, period: string, brand: string, notes: string, followers: number | "") =>
    rows.push([creator, p.platform, p.deliverable, rate, period, brand, notes, followers].join(","));

  plan.own.forEach(([period, rate], i) => row(p.id, rate, period, BRANDS[i % BRANDS.length], "", p.followers));
  if (plan.ownFlagged) row(p.id, plan.ownFlagged[1], plan.ownFlagged[0], "Brand F", plan.ownFlagged[2], p.followers);

  const tier = tierOf(p.followers);
  for (let k = 1; k <= plan.peers; k++) {
    const f = Math.round(p.followers * (0.85 + 0.3 * rand()));
    const followers = tierOf(f) === tier ? f : p.followers;
    const rate = Math.round((p.rateIdr * plan.peerCentre * Math.exp(0.25 * normal(rand))) / 50_000) * 50_000 || 50_000;
    row(`peer-${index + 1}-${k}`, rate, `2026-0${4 + (k % 5)}`, BRANDS[k % BRANDS.length], "", followers);
  }
  // A boosted deal (flagged) and a peer without a follower count (can't be a peer) on one demo each.
  if (p.id === "demo-01") {
    row(`peer-${index + 1}-1`, p.rateIdr * 2, "2026-10", "Brand B", "Includes boost / paid ads", p.followers);
    row(`peer-${index + 1}-x`, p.rateIdr, "2026-07", "Brand C", "", "");
  }
  return rows;
}

/** Past deals CSV: one demo creator's own deals and peers, or every demo creator's when no id is given. */
export function demoDealsCsv(id?: string): string {
  const indices = id === undefined ? PROFILES.map((_, i) => i) : [PROFILES.findIndex((p) => p.id === id)];
  if (indices.includes(-1)) throw new Error(`unknown demo creator ${id}`);
  return [DEAL_HEADER, ...indices.flatMap(dealRows)].join("\n");
}

/** Shortlist demo: a quotes CSV and one posts CSV for all ten demo creators. */
export function demoShortlist(asOf: string): { quotesCsv: string; postsCsv: string; dealsCsv: string } {
  const quotes = PROFILES.map((p) => [p.id, p.platform, p.followers, p.deliverable, p.rateIdr].join(","));
  const posts = PROFILES.flatMap((p) => demoPostsCsv(p.id, asOf).split("\n").slice(1));
  return {
    quotesCsv: ["creator_id,platform,followers,deliverable,rate_idr", ...quotes].join("\n"),
    postsCsv: ["creator_id,post_date,views,likes,comments,shares,is_pinned,is_sponsored", ...posts].join("\n"),
    dealsCsv: demoDealsCsv(),
  };
}
