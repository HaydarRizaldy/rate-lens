import { PLATFORMS } from "./types.ts";
import type { Band, Post, QuickStats, Quote, Settings, ValidationError } from "./types.ts";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const isFiniteNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function isValidIsoDate(s: string): boolean {
  if (!ISO_DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function validateQuote(q: Quote): ValidationError[] {
  const errors: ValidationError[] = [];
  if (!PLATFORMS.includes(q.platform)) {
    errors.push({ field: "platform", row: null, message: `platform must be one of ${PLATFORMS.join(", ")}` });
  }
  if (!isFiniteNumber(q.followers) || q.followers <= 0) {
    errors.push({ field: "followers", row: null, message: "followers must be a number above 0" });
  }
  if (typeof q.deliverable !== "string" || q.deliverable.trim() === "") {
    errors.push({ field: "deliverable", row: null, message: "deliverable is required" });
  }
  if (!isFiniteNumber(q.rateIdr) || q.rateIdr <= 0) {
    errors.push({ field: "rate_idr", row: null, message: "rate_idr must be a number above 0" });
  }
  return errors;
}

export function validatePosts(posts: readonly Post[]): ValidationError[] {
  const errors: ValidationError[] = [];
  posts.forEach((p, i) => {
    const row = i + 1;
    if (typeof p.postDate !== "string" || !isValidIsoDate(p.postDate)) {
      errors.push({ field: "post_date", row, message: "post_date must be a real date in YYYY-MM-DD format" });
    }
    for (const [field, value] of [
      ["views", p.views],
      ["likes", p.likes],
      ["comments", p.comments],
      ["shares", p.shares],
    ] as const) {
      if (!isFiniteNumber(value) || value < 0) {
        errors.push({ field, row, message: `${field} must be a number of 0 or more` });
      }
    }
    if (typeof p.isPinned !== "boolean") {
      errors.push({ field: "is_pinned", row, message: "is_pinned must be true or false" });
    }
    if (p.isSponsored !== undefined && typeof p.isSponsored !== "boolean") {
      errors.push({ field: "is_sponsored", row, message: "is_sponsored must be true, false or empty" });
    }
  });
  return errors;
}

export function validateQuickStats(q: QuickStats): ValidationError[] {
  const errors: ValidationError[] = [];
  if (!isFiniteNumber(q.medianViews) || q.medianViews <= 0) {
    errors.push({ field: "median_views", row: null, message: "median_views must be a number above 0" });
    return errors;
  }
  if (q.lowViews !== undefined) {
    if (!isFiniteNumber(q.lowViews) || q.lowViews < 0) {
      errors.push({ field: "low_views", row: null, message: "low_views must be a number of 0 or more" });
    } else if (q.lowViews > q.medianViews) {
      errors.push({ field: "low_views", row: null, message: "low_views cannot be above median_views" });
    }
  }
  if (q.highViews !== undefined) {
    if (!isFiniteNumber(q.highViews) || q.highViews < 0) {
      errors.push({ field: "high_views", row: null, message: "high_views must be a number of 0 or more" });
    } else if (q.highViews < q.medianViews) {
      errors.push({ field: "high_views", row: null, message: "high_views cannot be below median_views" });
    }
  }
  if (q.medianEngagements !== undefined && (!isFiniteNumber(q.medianEngagements) || q.medianEngagements < 0)) {
    errors.push({ field: "median_engagements", row: null, message: "median_engagements must be a number of 0 or more" });
  }
  return errors;
}

export function validateBand(b: Band, field: string): ValidationError[] {
  if (!isFiniteNumber(b.low) || !isFiniteNumber(b.high) || b.low <= 0 || b.high < b.low) {
    return [{ field, row: null, message: `${field} needs low > 0 and high ≥ low` }];
  }
  return [];
}

export function validateSettings(s: Settings): ValidationError[] {
  const errors: ValidationError[] = [];
  if (!isFiniteNumber(s.brandedFactor) || s.brandedFactor <= 0 || s.brandedFactor > 1) {
    errors.push({ field: "branded_factor", row: null, message: "branded factor must be above 0 and at most 1" });
  }
  if (!Number.isInteger(s.maturityDays) || s.maturityDays < 0) {
    errors.push({ field: "maturity_days", row: null, message: "maturity window must be a whole number of days, 0 or more" });
  }
  if (!Number.isInteger(s.maxPosts) || s.maxPosts < 1) {
    errors.push({ field: "max_posts", row: null, message: "max posts must be a whole number of 1 or more" });
  }
  return errors;
}
