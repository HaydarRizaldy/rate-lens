export const TIERS = ["nano", "micro", "mid", "macro", "mega"] as const;
export type Tier = (typeof TIERS)[number];

/** Upper bounds are exclusive (PRD §8): nano < 10K ≤ micro < 100K ≤ mid < 500K ≤ macro < 1M ≤ mega. */
export const DEFAULT_TIER_BOUNDS = { micro: 10_000, mid: 100_000, macro: 500_000, mega: 1_000_000 };

export function tierOf(followers: number, bounds = DEFAULT_TIER_BOUNDS): Tier {
  if (followers >= bounds.mega) return "mega";
  if (followers >= bounds.macro) return "macro";
  if (followers >= bounds.mid) return "mid";
  if (followers >= bounds.micro) return "micro";
  return "nano";
}
