import type { Platform } from "../engine/index.ts";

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
