import { message, type MessageCode, type MessageParams } from "./messages.ts";
import { PLATFORMS } from "./types.ts";
import type { Band, Post, QuickStats, Quote, Settings, ValidationError } from "./types.ts";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const err = (field: string, row: number | null, code: MessageCode, params?: MessageParams): ValidationError => ({
  field,
  row,
  ...message(code, params),
});

const isFiniteNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function isValidIsoDate(s: string): boolean {
  if (!ISO_DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function validateQuote(q: Quote): ValidationError[] {
  const errors: ValidationError[] = [];
  if (!PLATFORMS.includes(q.platform)) {
    errors.push(err("platform", null, "platform_invalid", { platforms: PLATFORMS.join(", ") }));
  }
  if (!isFiniteNumber(q.followers) || q.followers <= 0) {
    errors.push(err("followers", null, "followers_invalid"));
  }
  if (typeof q.deliverable !== "string" || q.deliverable.trim() === "") {
    errors.push(err("deliverable", null, "deliverable_required"));
  }
  if (!isFiniteNumber(q.rateIdr) || q.rateIdr <= 0) {
    errors.push(err("rate_idr", null, "rate_invalid"));
  }
  return errors;
}

export function validatePosts(posts: readonly Post[]): ValidationError[] {
  const errors: ValidationError[] = [];
  posts.forEach((p, i) => {
    const row = i + 1;
    if (typeof p.postDate !== "string" || !isValidIsoDate(p.postDate)) {
      errors.push(err("post_date", row, "post_date_invalid"));
    }
    for (const [field, value] of [
      ["views", p.views],
      ["likes", p.likes],
      ["comments", p.comments],
      ["shares", p.shares],
    ] as const) {
      if (!isFiniteNumber(value) || value < 0) {
        errors.push(err(field, row, "number_min_zero", { field }));
      }
    }
    if (typeof p.isPinned !== "boolean") {
      errors.push(err("is_pinned", row, "is_pinned_invalid"));
    }
    if (p.isSponsored !== undefined && typeof p.isSponsored !== "boolean") {
      errors.push(err("is_sponsored", row, "is_sponsored_invalid"));
    }
  });
  return errors;
}

export function validateQuickStats(q: QuickStats): ValidationError[] {
  const errors: ValidationError[] = [];
  if (!isFiniteNumber(q.medianViews) || q.medianViews <= 0) {
    errors.push(err("median_views", null, "median_views_invalid"));
    return errors;
  }
  if (q.lowViews !== undefined) {
    if (!isFiniteNumber(q.lowViews) || q.lowViews < 0) {
      errors.push(err("low_views", null, "number_min_zero", { field: "low_views" }));
    } else if (q.lowViews > q.medianViews) {
      errors.push(err("low_views", null, "low_above_median"));
    }
  }
  if (q.highViews !== undefined) {
    if (!isFiniteNumber(q.highViews) || q.highViews < 0) {
      errors.push(err("high_views", null, "number_min_zero", { field: "high_views" }));
    } else if (q.highViews < q.medianViews) {
      errors.push(err("high_views", null, "high_below_median"));
    }
  }
  if (q.medianEngagements !== undefined && (!isFiniteNumber(q.medianEngagements) || q.medianEngagements < 0)) {
    errors.push(err("median_engagements", null, "number_min_zero", { field: "median_engagements" }));
  }
  return errors;
}

export function validateBand(b: Band, field: string): ValidationError[] {
  if (!isFiniteNumber(b.low) || !isFiniteNumber(b.high) || b.low <= 0 || b.high < b.low) {
    return [err(field, null, "band_invalid", { field })];
  }
  return [];
}

export function validateSettings(s: Settings): ValidationError[] {
  const errors: ValidationError[] = [];
  if (!isFiniteNumber(s.brandedFactor) || s.brandedFactor <= 0 || s.brandedFactor > 1) {
    errors.push(err("branded_factor", null, "branded_factor_invalid"));
  }
  if (!Number.isInteger(s.maturityDays) || s.maturityDays < 0) {
    errors.push(err("maturity_days", null, "maturity_invalid"));
  }
  if (!Number.isInteger(s.maxPosts) || s.maxPosts < 1) {
    errors.push(err("max_posts", null, "max_posts_invalid"));
  }
  return errors;
}
