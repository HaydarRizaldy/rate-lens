// Every message the engine, parser and form can show has a code and its values. The English text
// is built here; the UI translates by code (src/lib/i18n.ts), so rewording English can't silently
// break a translation, and a new code without a translation fails the type check.

export type MessageParams = Record<string, string | number>;

const EN = {
  input_posts_or_quick: () => "give either posts (full mode) or quick stats (quick mode), not both",
  platform_invalid: (p: MessageParams) => `platform must be one of ${p.platforms}`,
  followers_invalid: () => "followers must be a number above 0",
  deliverable_required: () => "deliverable is required",
  rate_invalid: () => "rate_idr must be a number above 0",
  post_date_invalid: () => "post_date must be a real date in YYYY-MM-DD format",
  post_date_format: () => "post_date must be YYYY-MM-DD or DD/MM/YYYY",
  number_min_zero: (p: MessageParams) => `${p.field} must be a number of 0 or more`,
  is_pinned_invalid: () => "is_pinned must be true or false",
  is_sponsored_invalid: () => "is_sponsored must be true, false or empty",
  median_views_invalid: () => "median_views must be a number above 0",
  low_above_median: () => "low_views cannot be above median_views",
  high_below_median: () => "high_views cannot be below median_views",
  band_invalid: (p: MessageParams) => `${p.field} needs low > 0 and high ≥ low`,
  branded_factor_invalid: () => "branded factor must be above 0 and at most 1",
  maturity_invalid: () => "maturity window must be a whole number of days, 0 or more",
  max_posts_invalid: () => "max posts must be a whole number of 1 or more",
  missing_column: (p: MessageParams) => `missing column "${p.column}"`,
  csv_parse: (p: MessageParams) => `could not read the CSV: ${p.detail}`,
  warn_no_engagement_columns: (p: MessageParams) =>
    `No ${p.columns} column: counted as 0, so engagements are undercounted and cost per engagement looks higher than it is.`,
  warn_no_pinned_column: () => "No is_pinned column: every post is treated as not pinned.",
  band_inputs_invalid: () => "enter both numbers, with the low value above 0 and not above the high value",
  target_invalid: () => "target CPM must be above 0 and tolerance between 0 and 99%",
  many_creators: (p: MessageParams) => `found ${p.count} creators (${p.sample}…); a single check takes one creator at a time`,
  creator_id_required: () => "creator_id is required",
  period_invalid: () => "period must be a real month in YYYY-MM format",
  duplicate_creator: (p: MessageParams) => `creator_id "${p.id}" appears more than once in the quotes`,
  post_creator_missing: () => "every post needs a creator_id in a shortlist",
  warn_posts_ignored: (p: MessageParams) => `${p.count} posts belong to creators with no quote, so they were left out.`,
  own_tolerance_invalid: () => "own-history band must be between 0 and 99%",
  no_deals: () => "no past deals",
  not_enough_peers: (p: MessageParams) => `not enough peers: ${p.count} of ${p.needed}`,
  no_band: () => "no band set",
  no_reach: () => "no usable reach (no posts, or P25 views = 0)",
} satisfies Record<string, (p: MessageParams) => string>;

export type MessageCode = keyof typeof EN;

export type Message = { code: MessageCode; params: MessageParams; message: string };

export function message(code: MessageCode, params: MessageParams = {}): Message {
  return { code, params, message: EN[code](params) };
}

export const MESSAGE_CODES = Object.keys(EN) as MessageCode[];
