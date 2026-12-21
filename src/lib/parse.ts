import Papa from "papaparse";
import { isValidIsoDate, message, type Message, type MessageCode, type MessageParams, type Post, type ValidationError } from "../engine/index.ts";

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
