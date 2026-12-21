import Papa from "papaparse";
import {
  isValidIsoDate,
  message,
  type BatchQuote,
  type Deal,
  type Message,
  type MessageCode,
  type MessageParams,
  type Platform,
  type Post,
  type ValidationError,
} from "../engine/index.ts";

const err = (field: string, row: number | null, code: MessageCode, params?: MessageParams): ValidationError => ({
  field,
  row,
  ...message(code, params),
});

/**
 * Parse a number typed or pasted by a person. Accepts plain digits, decimals with a dot,
 * and thousands separators in either style ("9,000,000" or "9.000.000").
 * Returns NaN for anything else (including empty input).
 */
export function parseNumber(raw: string | number | null | undefined): number {
  if (typeof raw === "number") return raw;
  if (raw === null || raw === undefined) return Number.NaN;
  const s = raw.trim().replace(/^rp\.?\s*/i, "").replace(/[\s_]/g, "");
  if (s === "") return Number.NaN;
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) return Number(s.replace(/[.,]/g, ""));
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return Number.NaN;
}

/** Optional number: empty input means "not given". */
export function parseOptionalNumber(raw: string): number | undefined {
  return raw.trim() === "" ? undefined : parseNumber(raw);
}

const TRUE = new Set(["true", "yes", "y", "1", "ya"]);
const FALSE = new Set(["false", "no", "n", "0", "tidak", ""]);

function parseBool(raw: string | undefined): boolean | undefined | null {
  const s = (raw ?? "").trim().toLowerCase();
  if (TRUE.has(s)) return true;
  if (FALSE.has(s)) return s === "" ? undefined : false;
  return null; // unreadable
}

/** YYYY-MM-DD, or DD/MM/YYYY (common in Indonesian exports), normalised to YYYY-MM-DD. */
export function parseDate(raw: string | undefined): string | null {
  const s = (raw ?? "").trim();
  if (isValidIsoDate(s)) return s;
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (m) {
    const iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    if (isValidIsoDate(iso)) return iso;
  }
  return null;
}

const normaliseHeader = (h: string) => h.trim().toLowerCase().replace(/[\s-]+/g, "_");

export type ParsedPosts = {
  posts: Post[];
  creatorIds: string[];
  errors: ValidationError[];
  warnings: Message[];
};

/** Parse the posts CSV (see public/templates/posts.csv). Row numbers in errors are 1-based data rows. */
export function parsePostsCsv(text: string): ParsedPosts {
  const errors: ValidationError[] = [];
  const warnings: Message[] = [];
  const result = Papa.parse<Record<string, string>>(text.trim(), {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: normaliseHeader,
  });
  const fields = result.meta.fields ?? [];

  for (const required of ["post_date", "views"]) {
    if (!fields.includes(required)) {
      errors.push(err(required, null, "missing_column", { column: required }));
    }
  }
  if (errors.length > 0) return { posts: [], creatorIds: [], errors, warnings };

  const missing = ["likes", "comments", "shares"].filter((f) => !fields.includes(f));
  if (missing.length > 0) warnings.push(message("warn_no_engagement_columns", { columns: missing.join(", ") }));
  if (!fields.includes("is_pinned")) warnings.push(message("warn_no_pinned_column"));

  const posts: Post[] = [];
  const creators = new Set<string>();
  result.data.forEach((row, i) => {
    const r = i + 1;
    const postDate = parseDate(row.post_date);
    if (postDate === null) errors.push(err("post_date", r, "post_date_format"));
    const num = (f: string) => (fields.includes(f) ? parseNumber(row[f]) : 0);
    const isPinned = parseBool(row.is_pinned);
    const isSponsored = parseBool(row.is_sponsored);
    if (isPinned === null) errors.push(err("is_pinned", r, "is_pinned_invalid"));
    if (isSponsored === null) errors.push(err("is_sponsored", r, "is_sponsored_invalid"));
    const creatorId = (row.creator_id ?? "").trim();
    if (creatorId) creators.add(creatorId);
    posts.push({
      postId: (row.post_id ?? "").trim() || `row-${r}`,
      creatorId: creatorId || undefined,
      postDate: postDate ?? "",
      views: num("views"),
      likes: num("likes"),
      comments: num("comments"),
      shares: num("shares"),
      isPinned: isPinned ?? false,
      isSponsored: isSponsored ?? undefined,
    });
  });

  for (const e of result.errors) {
    errors.push(err("csv", e.row === undefined ? null : e.row + 1, "csv_parse", { detail: e.message }));
  }
  return { posts, creatorIds: [...creators], errors, warnings };
}

const PLATFORM_ALIASES: Record<string, Platform> = {
  tiktok: "tiktok",
  tt: "tiktok",
  instagram_reels: "instagram_reels",
  ig_reels: "instagram_reels",
  reels: "instagram_reels",
  instagram_reel: "instagram_reels",
  ig_reel: "instagram_reels",
  instagram_feed: "instagram_feed",
  ig_feed: "instagram_feed",
  instagram: "instagram_feed",
  youtube: "youtube",
  yt: "youtube",
};

/** "IG Reels", "instagram-reels" and "TikTok" all map to engine platforms; anything else is passed on for the engine to reject. */
export function parsePlatform(raw: string | undefined): Platform {
  const key = normaliseHeader(raw ?? "");
  return PLATFORM_ALIASES[key] ?? (key as Platform);
}

/** YYYY-MM, or MM/YYYY, normalised to YYYY-MM; anything else is passed on for the engine to reject. */
export function parsePeriod(raw: string | undefined): string {
  const s = (raw ?? "").trim();
  const m = /^(\d{1,2})\/(\d{4})$/.exec(s);
  return m ? `${m[2]}-${m[1].padStart(2, "0")}` : s;
}

function readCsv(text: string, required: readonly string[]) {
  const result = Papa.parse<Record<string, string>>(text.trim(), {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: normaliseHeader,
  });
  const fields = result.meta.fields ?? [];
  const errors: ValidationError[] = required.filter((f) => !fields.includes(f)).map((column) => err(column, null, "missing_column", { column }));
  for (const e of result.errors) {
    // A one-column file has no delimiter to detect; the missing-column errors already say what's wrong.
    if (e.code === "UndetectableDelimiter") continue;
    errors.push(err("csv", e.row === undefined ? null : e.row + 1, "csv_parse", { detail: e.message }));
  }
  return { rows: result.data, fields, errors };
}

export type ParsedDeals = { deals: Deal[]; creatorIds: string[]; errors: ValidationError[] };

/** Past deals CSV (public/templates/past-deals.csv). Row checks happen in the engine (validateDeals). */
export function parseDealsCsv(text: string): ParsedDeals {
  const { rows, errors } = readCsv(text, ["creator_id", "platform", "deliverable", "rate_idr", "period"]);
  if (errors.some((e) => e.code === "missing_column")) return { deals: [], creatorIds: [], errors };
  const creators = new Set<string>();
  const deals = rows.map((row): Deal => {
    const creatorId = (row.creator_id ?? "").trim();
    if (creatorId) creators.add(creatorId);
    const followers = (row.followers ?? "").trim();
    return {
      creatorId,
      platform: parsePlatform(row.platform),
      deliverable: (row.deliverable ?? "").trim(),
      rateIdr: parseNumber(row.rate_idr),
      period: parsePeriod(row.period),
      brand: (row.brand ?? "").trim() || undefined,
      notes: (row.notes ?? "").trim() || undefined,
      followers: followers === "" ? undefined : parseNumber(followers),
    };
  });
  return { deals, creatorIds: [...creators], errors };
}

export type ParsedQuotes = { quotes: BatchQuote[]; errors: ValidationError[] };

/** Shortlist quotes CSV (public/templates/quotes.csv): one row per creator. Row checks happen in the engine (runBatch). */
export function parseQuotesCsv(text: string): ParsedQuotes {
  const { rows, errors } = readCsv(text, ["creator_id", "platform", "followers", "deliverable", "rate_idr"]);
  if (errors.some((e) => e.code === "missing_column")) return { quotes: [], errors };
  const quotes = rows.map(
    (row): BatchQuote => ({
      creatorId: (row.creator_id ?? "").trim(),
      platform: parsePlatform(row.platform),
      followers: parseNumber(row.followers),
      deliverable: (row.deliverable ?? "").trim(),
      rateIdr: parseNumber(row.rate_idr),
    }),
  );
  return { quotes, errors };
}
