// Deliverable choices per platform. A fixed list keeps the names consistent, so past deals
// can later be matched on the same deliverable (Lens 2); "Other" still allows free text.
import type { Platform } from "../engine/index.ts";

export const OTHER = "__other";

export const DELIVERABLES: Record<Platform, readonly string[]> = {
  tiktok: ["video", "photo carousel"],
  instagram_reels: ["reel", "collab reel"],
  instagram_feed: ["feed post", "carousel"],
  youtube: ["integration", "dedicated video", "short"],
};

/** Splits a deliverable name into the dropdown choice and the free-text value used with "Other". */
export function toChoice(platform: Platform, deliverable: string): { choice: string; custom: string } {
  const name = deliverable.trim().toLowerCase();
  return DELIVERABLES[platform].includes(name) ? { choice: name, custom: "" } : { choice: OTHER, custom: deliverable.trim() };
}

/** After a platform change: keep "Other" (and its text) or a choice the new platform also has; otherwise use its first option. */
export function choiceAfterPlatformChange(platform: Platform, choice: string): string {
  return choice === OTHER || DELIVERABLES[platform].includes(choice) ? choice : DELIVERABLES[platform][0];
}
