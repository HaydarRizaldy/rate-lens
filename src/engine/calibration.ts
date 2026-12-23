// Calibration (PRD §7.7): for each creator with enough posts, hide the newest post the engine
// used, predict it from the rest, and check whether it lands inside the predicted P25–P75.
import { estimateReachFromPosts } from "./reach.ts";
import { median } from "./stats.ts";
import { PLATFORMS } from "./types.ts";
import type { Platform, Post, Settings } from "./types.ts";

export const MIN_CALIBRATION_POSTS = 7;

export type CalibrationRow = {
  creatorId: string;
  platform: Platform;
  hiddenId: string;
  actual: number;
  p25: number;
  p50: number;
  p75: number;
  inside: boolean;
  /** (actual − P50) ÷ P50; null when P50 = 0. */
  error: number | null;
};

export type CalibrationGroup = { platform: Platform | "all"; n: number; coverage: number; medianError: number | null };

export type Calibration = { rows: CalibrationRow[]; groups: CalibrationGroup[]; overall: CalibrationGroup | null };

/** Posts must carry ids (the batch names them `row-<n>`). Null when the creator isn't eligible. */
export function calibrateCreator(creatorId: string, platform: Platform, posts: readonly Post[], asOf: string, s: Settings): CalibrationRow | null {
  const full = estimateReachFromPosts(posts, asOf, s);
  if (full.usedIds.length < MIN_CALIBRATION_POSTS) return null;
  const used = new Set(full.usedIds);
  // Newest used post; on a date tie, the first in the file.
  let hidden: Post | undefined;
  for (const p of posts) if (used.has(p.postId as string) && (!hidden || p.postDate > hidden.postDate)) hidden = p;
  const h = hidden as Post;
  const rest = estimateReachFromPosts(
    posts.filter((p) => p !== h),
    asOf,
    { ...s, brandedFactor: 1 },
  );
  const v = rest.views;
  if (v === null) return null; // can't happen with ≥ 6 used posts left, but keeps the types honest
  return {
    creatorId,
    platform,
    hiddenId: h.postId as string,
    actual: h.views,
    ...v,
    inside: v.p25 <= h.views && h.views <= v.p75,
    error: v.p50 > 0 ? (h.views - v.p50) / v.p50 : null,
  };
}

function group(platform: CalibrationGroup["platform"], rows: readonly CalibrationRow[]): CalibrationGroup {
  const errors = rows.flatMap((r) => (r.error === null ? [] : [r.error]));
  return {
    platform,
    n: rows.length,
    coverage: rows.filter((r) => r.inside).length / rows.length,
    medianError: errors.length > 0 ? median(errors) : null,
  };
}

export function summariseCalibration(rows: CalibrationRow[]): Calibration {
  const groups = PLATFORMS.filter((p) => rows.some((r) => r.platform === p)).map((p) =>
    group(
      p,
      rows.filter((r) => r.platform === p),
    ),
  );
  return { rows, groups, overall: rows.length > 0 ? group("all", rows) : null };
}
