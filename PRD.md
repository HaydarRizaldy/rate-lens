# RateLens — PRD

- **Status:** v0.6 (2026-12-19). Phases 1–2 merged and live; Phase 3 (Lens 2, batch, export) merged and live; Phase 4 (calibration, methodology page) merged and live; Phase 5 (hardening, sponsored-post warning, weak-case pricing) in review; calibration rules made precise (§7.7); Lens 2 and batch rules made precise (§7.3, §7.6). Scope decisions C1–C11 applied (§12); engine rules made precise for Phase 1 (§7.2–7.6, §14); phase plan in §11.
- **Name:** RateLens, a KOL quote fairness checker. Earlier working names: "Rate Card Checker", then "Quote Fairness Checker" (both 2026-12-18). The name reflects the three-lens design; the method and code are the owner's own
- **Owner:** Haydar Rizaldy
- **Type:** Personal portfolio project (standalone app, linked from the portfolio)
- **Diagrams:** `system-design.html` (architecture, reach engine, three lenses, verdict rules, user flows, calibration, data contracts, build plan — matches v0.3)

## 1. Problem

Brands and agencies receive KOL quotes (e.g. "IDR X for one TikTok video") and must decide whether to accept, negotiate or pass. The decision is usually made by gut feel or by a single "average views" number, which hides how uncertain a creator's reach is. There is no simple, transparent, free tool that turns a quote plus a creator's recent posts into an implied price per view and a clear, explained verdict.

## 2. Goal

Answer one question with evidence: **is this KOL's quoted rate fair for the reach they are likely to deliver?**

Output a verdict per lens (Underpriced / Fair / Borderline / Overpriced / Unrated), the price ranges behind it, a suggested fair rate with a ready-to-send counteroffer, and the working that produced it. The tool must work **without any external benchmark**, using the user's own target and the user's own deal history.

## 3. Non-goals (v1)

- No scraping, no platform APIs (TikTok, Instagram, YouTube) — input is CSV or manual entry only.
- No backend, accounts, database or stored user data.
- No fraud or fake-follower flags (v2, C8).
- No audience-geography adjustment (v2, C4) and no bootstrap intervals (v2, C5).
- No pricing of bundles, usage rights, exclusivity or paid-ads whitelisting (C10 — documented limitation).
- No blended "overall score" across lenses (avoids false precision).
- No real creator handles, real rate cards, real deal history, client or employer data anywhere in the repo or demo.

## 4. Users

| User | Need |
|---|---|
| Brand / agency marketer | Check one quote before replying; get a counteroffer to send |
| Campaign planner | Rank a shortlist of KOLs by value for money |
| Portfolio reviewer (recruiter, hiring manager) | See sound estimation thinking, self-testing, clean code, honest assumptions |

## 5. Constraints

- **Zero cost:** GitHub (public repo), GitHub Actions, Vercel Hobby (personal account `haydarrizaldy`, `vercel-hr`), `*.vercel.app` domain, MIT-licensed libraries only.
- **Safety:** all computation in the browser; pasted data never leaves the device.
- **Honesty:** estimates labelled as estimates; verdicts shown as ranges with a confidence level; any default factor or benchmark is cited or ships switched off. No invented numbers.
- **Confidentiality:** do not name the employer; no internal data, field names, IDs or screenshots.

## 6. Scope

### v1
1. **Single check** — quote + posts (full mode) or summary stats (quick mode, C7) → verdict per lens, CPV/CPM/CPE ranges, suggested fair rate, counteroffer text (C9), excluded posts, formulas used.
2. **Lens 1 — Target CPM** (primary, C1): the user's own acceptable CPM range.
3. **Lens 2 — Rate history** (optional, C11): the user's own past deals → creator history and peer price range.
4. **Lens 3 — Market bands** (optional): cited bands, only if research finds credible public sources; the app ships and works without them.
5. **Sponsored-post handling** (C2) and **7-day maturity window** (C3).
6. **Batch shortlist** — one CSV with many creators → ranked table by value score → export CSV.
7. **Calibration panel** (C6) — leave-newest-out check on the user's own data, in the browser.
8. **Demo mode** — ~10 synthetic creators with synthetic posts and synthetic deal history (seeded generator, labelled "synthetic").
9. **Methodology page** — formulas, lens rules, defaults, limitations (incl. C10).

### v2 candidates
- C4 audience-in-target-country adjustment.
- C5 bootstrap interval for the median.
- C8 neutral quality flags.
- YouTube Data API lookup (official API only).
- Add-ons pricing (bundles, usage rights, exclusivity).

## 7. Functional requirements

### 7.1 Inputs
| Object | Fields | Rules |
|---|---|---|
| Quote | `platform` (tiktok, instagram_reels, instagram_feed, youtube), `followers`, `deliverable`, `rate_idr` | All required; numbers > 0 |
| Target (Lens 1) | `target_cpm_low`, `target_cpm_high` — or a single `target_cpm` expanded by an editable tolerance (default ±15%) | Required for a Lens 1 verdict; otherwise Lens 1 = Unrated |
| Post (full mode) | `creator_id`, `post_date`, `views`, `likes`, `comments`, `shares`, `is_pinned`, `is_sponsored` (optional) | `creator_id` required in batch; numbers ≥ 0; dates parseable |
| Summary (quick mode, C7) | `median_views`, optional `low_views`, `high_views`, optional `median_engagements` | median > 0; low ≤ median ≤ high |
| Past deal (Lens 2, C11) | `creator_id`, `platform`, `deliverable`, `rate_idr`, `period` (YYYY-MM), `brand`, `notes`, optional `followers` | User's own records only |
| Market band (Lens 3) | `platform`, `tier`, `deliverable`, `cpm_low`, `cpm_high`, `source`, `year`, `url` | Shipped in `benchmarks.json` only if cited; user may override |

CSV templates and synthetic example files ship in the repo (`/public/templates`).

### 7.2 Reach engine (pure TypeScript, no UI dependencies)
1. **Validate** — row-level errors; nothing computed if invalid.
2. **Clean** — drop pinned posts; drop posts younger than **7 days** (C3, editable) measured against an **as-of date** (default: today; fixed in tests); drop exact duplicate rows. Show each post's age.
3. **Choose the pool (C2)**
   - If `is_sponsored` marks **≥ 3** clean sponsored posts → the pool is the sponsored posts and no factor is applied.
   - Otherwise → the pool is the non-sponsored posts (all posts when the column is absent), and reach is multiplied by the **branded discount factor**. Default **1.0 (off)** until a cited source is found; the user can set it (0 < factor ≤ 1), and the UI labels it as an assumption whenever it is not 1.0.
   - If the creator has ≥ 3 sponsored and ≥ 3 non-sponsored clean posts, return their own sponsored ÷ non-sponsored median ratio as a hint.
4. **Trim** — keep the 12 newest posts of the pool. Then, if ≥ 6 posts remain, flag views outliers with the IQR rule (below Q1 − 1.5×IQR or above Q3 + 1.5×IQR); flagged posts are excluded by default and the user can re-include them. With fewer than 6 posts no outlier rule is applied.
5. **Sample check** — fewer than 6 posts → continue with `confidence = low`.
6. **Expected reach** — views and engagements (likes + comments + shares) at P25 / P50 / P75, using **linear-interpolation percentiles** (same as Excel `PERCENTILE.INC` and numpy's default), then × factor.
   - Quick mode: P25/P75 = `low_views`/`high_views` if given, else the range collapses to the median; engagements only if `median_engagements` is given (else CPE is empty); confidence is always `low`.
   - No posts left after cleaning → no reach; every reach-based lens is Unrated with the reason "no usable posts".
7. **Implied prices** — `CPV = rate ÷ views`, `CPM = CPV × 1000`, `CPE = rate ÷ engagements`, each as a range. Best case uses P75, worst case uses P25. Division guard: P25 views = 0 → CPM-based verdicts are Unrated; engagements P25 = 0 → CPE worst case is empty.
8. **Precision** — the engine keeps full precision; the UI rounds money to IDR 1,000 and CPM to IDR 100.

### 7.3 Lenses and verdicts
Shown side by side, Lens 1 as the headline. An agreement line summarises them (e.g. "2 of 3 lenses: Overpriced"). No blended score.

**CPM verdict rule (Lens 1 and Lens 3)** — with a band `[low, high]`:
- `best_cpm = rate ÷ P75 views × 1000`; `worst_cpm = rate ÷ P25 views × 1000`
- `best_cpm > high` → **Overpriced**
- `worst_cpm < low` → **Underpriced**
- `low ≤ P50 CPM ≤ high` → **Fair** (the typical case is inside the band)
- otherwise → **Borderline** (P50 is outside the band but the best–worst range still overlaps it), leaning **over** if P50 CPM > high, else **under**
- *Why not "whole range inside the band"?* That rule (v0.3–v0.4) made Fair nearly unreachable: it needs P75/P25 views ≤ band high/low, i.e. ≤ 1.35 for a ±15% band, while real view spreads are usually 2× or more. The 123-scenario cross-check produced 1 Fair under the old rule. Uncertainty is carried by the confidence level instead.
- no band, or no usable reach → **Unrated**
- Single-target input: band = `[target × (1 − tolerance), target × (1 + tolerance)]`, tolerance 0.15 by default.

**Lens 2 — Rate history (C11)**, from the user's past deals. Rules made precise for Phase 3 (2026-12-22):
- **Deal rows:** `creator_id` (required), `platform` (one of the four), `deliverable` (required), `rate_idr` (> 0), `period` (a real `YYYY-MM`), optional `brand`, `notes`, `followers` (> 0 when given). A deal's id is `deal-<row>` (1-based data row).
- **Normalising:** creator ids and deliverables are compared after trimming, lower-casing and collapsing inner spaces. A deal *matches* the quote when its platform equals the quote's platform and its normalised deliverable equals the quote's.
- **Clean deals:** the notes are split into lower-case tokens of letters and digits (`[a-z0-9]+`). A deal is *flagged* when any token **starts with** any keyword. Default keywords (an assumption, editable): `bundle, bundling, package, paket, boost, ads, discount, diskon, promo, visit, kunjungan, extra, bonus, tambahan`. Flagged deals are left out unless the user re-includes them by id. The first matching keyword (in list order) is reported as the reason. Keywords are trimmed and lower-cased; empty ones are ignored. Re-including a deal that isn't flagged has no effect.
- **Own history** (only when the quote names a creator id): the clean matching deals of that creator, grouped by period. A period's rate is the **median** (linear interpolation) of its rates. Periods are listed oldest first; each after the first shows `change = rate ÷ previous rate − 1`. The latest period's rate is the reference: quote > latest × (1 + tolerance) → **Above own history**; quote < latest × (1 − tolerance) → **Below own history**; otherwise **Within own history**. Tolerance 0.30 by default (assumption, editable). Own history is a flag shown next to Lens 2, not the Lens 2 verdict.
- **Peers:** every *other* creator (all creators when the quote names none) with clean matching deals that carry `followers`. For each peer, take their latest period among those deals; the peer's rate is the median of that period's rates and their followers the median of that period's followers. The peer counts when `tier(followers) = tier(quote followers)`. **Peers are distinct creators**, so one creator with many deals counts once.
- **Lens 2 verdict:** with ≥ 5 peers (editable), compute P25 / P50 / P75 of the peer rates (linear interpolation). Quote > P75 → **Overpriced**; quote < P25 → **Underpriced**; otherwise **Fair**. No deals at all → **Unrated** ("no past deals"); fewer peers → **Unrated** ("not enough peers: n of 5"). Lens 2 compares rates in IDR, not CPM, so it does not use reach.
- Deals with no `followers` can still build own history but can't count as peers; the UI says how many were skipped.
- Clarified by the independent cross-check (2026-12-22): a peer's latest period and rate use only that peer's deals that carry `followers`; peer percentiles are reported only at or above the minimum (the count is always reported); when deals exist but none match the quote, the reason is "not enough peers", not "no past deals"; the batch tie-break uses `creator_id` as written in the quotes, not the normalised id.
- Tier comes from `followers` using the tier split in §8.

### 7.4 Confidence
Evaluated in this order:
- `low`: quick mode, < 6 posts used, or P75/P25 views > 3 (or P25 = 0)
- `high`: ≥ 10 posts used
- `medium`: otherwise
(Initial assumptions; revisit with the calibration panel.)

### 7.5 Suggested fair rate and counteroffer (C9)
- Fair rate range = `band_low × V ÷ 1000` to `band_high × V ÷ 1000` (Lens 1 band; Lens 3 if Lens 1 is empty; none if neither); suggested rate = `band_mid × V ÷ 1000`. `V` is the views the price is based on: **typical** (P50, default) or **weak case** (P25), a user setting (`priceOn`, added 2026-12-23). No fair rate when `V` = 0.
- The setting moves the fair rate, suggested rate and the message only. Verdicts, prices and the value score don't change. In the weak case the message cites P25 views ("your quieter recent posts").
- **Only when the quote is above the suggested rate and the verdict is Overpriced or Borderline-over**: counteroffer text from a fixed template (no LLM), copy button, e.g.: *"Based on your recent posts (median ~X views), our budget works out to IDR A–B for one {deliverable}. Could we agree on IDR C?"* If Lens 2 has own history, an optional sentence cites the creator's previous rate for the same deliverable.
- When the quote is at or below the suggested rate: show "Accept — the quote is at or below the suggested rate" instead of a counteroffer (never ask a KOL for a higher price).
- **Fair but above the suggested rate** (changed 2026-12-22): show "Fair — fine to accept; if you'd like to negotiate, try IDR C" instead of a counteroffer, so the advice never contradicts the verdict. The verdict used is the one from the lens whose band set the fair rate. Weak-case pricing can also put a Borderline-under quote above the suggested rate; it gets the same "fine to accept" advice.
- The value score is not shown on the single check (the headline already states the same gap as "X% above/below the suggested rate"); it is kept for ranking the batch shortlist (§7.6).
- Tone and language: English and Bahasa Indonesia templates.

- **Sponsored-post warning** (added 2026-12-23): when the estimate uses the non-sponsored pool with the branded factor off (1.0) and there is usable reach, the result says that sponsored posts often get fewer views, so the quote may look fairer than it is. The shortlist says how many creators this applies to. Quick mode shows no warning, because the app can't know which posts the typed numbers came from.

### 7.6 Batch shortlist
- **Inputs:** a **quotes CSV** (one row per creator: `creator_id`, `platform`, `followers`, `deliverable`, `rate_idr`), a **posts CSV** for all creators (`creator_id` required on every row), optional past deals (§7.3), and one target CPM with tolerance (Lens 1). The shortlist screen uses the default settings (§7.2); the engine accepts other settings and applies them to every row and to calibration.
- **Validation:** quote rows follow the single-check quote rules, with row numbers. A `creator_id` that appears twice in the quotes (after normalising) is an error. Posts are matched to quotes by normalised `creator_id`; posts for creators with no quote are ignored, and the UI says how many. A creator with a quote but no posts is still listed, with no reach.
- **Per creator:** the single-check engine (§7.2–7.5) runs on that creator's posts, and Lens 2 runs with the quote's `creator_id`. Posts without a `post_id` are named `row-<n>` by their row in the whole posts file.
- **Value score** = `band_mid_cpm ÷ P50 CPM` (> 1 = better value than the target mid; same band choice as the fair rate; empty if no band or no reach).
- **Ranking:** value score, highest first; creators without a value score go last; ties are broken by `creator_id` (plain string order).
- **Ranked table:** rank, creator, verdicts per lens (Lens 2 with its own-history flag), data quality, P50 views, P50 CPM, suggested rate, value score. **Export CSV** with the same columns plus platform, deliverable, followers, tier, quoted rate and the fair-rate range; money rounded to IDR 1,000, CPM to IDR 100, views to whole numbers, value score to 2 decimals; empty cells for missing values.

### 7.7 Calibration panel (C6)
Rules made precise for Phase 4 (2026-12-23). It runs on the shortlist's data (quotes give each creator's platform; posts are grouped as in §7.6), with the shortlist's settings.
- **Eligible creators:** run the reach engine (§7.2) on the creator's posts. A creator is eligible when the engine used **≥ 7 posts** (after cleaning, pool choice, the newest-12 trim and the outlier rule).
- **Hidden post:** among the posts the engine used, the newest by `post_date`; on a date tie, the one that comes first in the posts file.
- **Prediction:** run the same engine on the creator's posts **without the hidden post** (same as-of date and settings). The range is that run's P25 / P50 / P75 views, before the branded factor (calibration checks the views estimate, not the factor).
- **Inside:** `P25 ≤ hidden views ≤ P75`, both ends included. **Error** = `(hidden views − P50) ÷ P50`; empty when P50 = 0.
- **Report**, per platform and overall: eligible creators `n`, **coverage** = share inside, and **median error** (linear interpolation, over creators with an error). A well-calibrated P25–P75 range catches about half the hidden posts; much less means the range is too narrow (or biased), much more means it's too wide. Platforms with no eligible creator are not listed; with fewer than 5 eligible creators the UI says the sample is too small to read.
- Runs in the browser on the user's own data. On the synthetic demo it is labelled a code check, not proof of real-world accuracy.
- Clarified by the independent cross-check (2026-12-23): only the hidden row is removed for the prediction, so if the file has an exact duplicate of it, that duplicate is used in the prediction (§7.2 normally drops duplicates); creators with too few used posts are left out of every count.

### 7.8 Edge cases
Empty file; all posts pinned or immature; zero views; P25 = 0; duplicate rows; non-IDR values; follower count missing; deals with no matching deliverable; one-creator batch; quick-mode low > high.

### 7.9 Methodology page
A separate page (`/methodology`), linked from the main screen, that explains in plain language: how reach is estimated, the three lenses and their verdict rules, data quality, the fair rate and counteroffer, the shortlist and calibration, every default (marking assumptions), and the limitations (§13, including C10). In English and Bahasa Indonesia, following the interface language (changed 2026-12-27); the numbers and rules in both match `docs/FORMULAS.md`.

## 8. Benchmarks and tiers

- **Lens 3 is optional.** Bands are stored in `src/data/benchmarks.json`, one entry per platform × tier × deliverable with `cpm_low`, `cpm_high`, `source`, `year`, `url`.
- Ship only bands from credible, cited public sources, approved by the owner. If none qualify, ship no bands — Lens 3 shows "No market band; set your own" with an editable band.
- Bands older than 18 months show a "stale" badge.
- **Tier split** (Lens 2 peers, Lens 3): nano < 10K, micro 10K to < 100K, mid 100K to < 500K, macro 500K to < 1M, mega ≥ 1M followers — editable; if a cited Lens 3 source uses a different split, Lens 3 follows its source and the UI says so.

## 9. Non-functional requirements

- Static export; Lighthouse ≥ 90 on performance and accessibility.
- Works at phone width; keyboard accessible; light and dark themes.
- Engine unit-test coverage ≥ 90% (Vitest); CI must be green before merge.
- No network requests at runtime besides static assets.

## 10. Tech stack

Next.js + TypeScript (static export), Papa Parse (CSV), a small hand-written SVG chart (Recharts dropped: one strip chart doesn't justify the bundle), Vitest, Playwright smoke tests against the static build (added in Phase 2, extended in Phase 5), GitHub Actions, Vercel Hobby.

## 11. Development phases

Durations are estimates in focused days. Each phase ships on its own branch and PR, merged only with CI green.

| Phase | Deliverable | Est. | Gate |
|---|---|---|---|
| 0 | Foundations — local repo, Next.js static export, strict TS, ESLint, Vitest, CI workflow, CSV templates | ~1 d | Build + CI green |
| 1 | Reach engine + Lens 1 + C2/C3 + quick mode + confidence + fair rate + value score; tests cross-checked by an independent Python script; `docs/FORMULAS.md` | ~3 d | Owner reviews `FORMULAS.md` |
| 2 | Single-check UI + counteroffer (EN/ID) + seeded synthetic demo data | ~4 d | Local preview review |
| 3 | Lens 2 (rate history) + batch + export | ~3 d | Local preview review |
| 4 | Calibration panel + methodology page | ~2 d | Local preview review |
| 5 | Hardening — Lighthouse, Playwright e2e, 5k-row CSV, CSP, README, MIT licence | ~2 d | Owner review |
| 6 | Lens 3 research — cited public IDR bands (optional, any time after Phase 1) | ~2 d | Owner approves bands |
| 7 | Launch — GitHub repo public, Vercel (`vercel-hr`), portfolio case study | ~1 d | Owner says "commit n push" |

Benchmark research no longer blocks the engine (C1 + C11).

## 12. Scope decisions (2026-12-18)

| # | Challenge | Decision | Where |
|---|---|---|---|
| C1 | Market bands are weak and circular | **v1** — Target CPM is the primary lens | §7.3 |
| C2 | Sponsored posts get fewer views than organic | **v1** — sponsored posts if ≥ 3, else editable factor (default off) | §7.2 |
| C3 | Young posts haven't finished growing | **v1** — 7-day maturity window | §7.2 |
| C4 | Views outside the target market are worth less | **v2** | §6 |
| C5 | Six-post percentiles are shaky | **v2** (bootstrap) | §6 |
| C6 | No proof the estimate works | **v1** — calibration panel | §7.7 |
| C7 | Most users lack post-level CSVs | **v1** — quick mode | §7.2 |
| C8 | Inflated or volatile accounts | **v2** (neutral flags) | §6 |
| C9 | A verdict alone doesn't help the reply | **v1** — counteroffer template | §7.5 |
| C10 | Bundles and usage rights raise prices | **Out** — documented limitation | §3 |
| C11 | Practitioners compare with past and peer rates | **v1** — Lens 2 from the user's own deals | §7.3 |

## 13. Known limitations

- Prices bundles, usage rights, exclusivity and whitelisting as if they were a single deliverable (C10).
- Reach is estimated from public-style metrics only; no audience geography or quality signals in v1.
- Lens 2 is only as good as the user's records; it needs ≥ 5 distinct same-tier peer creators.
- Default factors and tolerances are assumptions, labelled in the UI, until a cited source or calibration supports them.

## 14. Build decisions (2026-12-18)

- **Release:** stays local/private until Phase 5 is done; first public version is complete (no early v0.1).
- **Percentiles:** linear interpolation (`PERCENTILE.INC`), so results can be checked in a spreadsheet.
- **Language:** English UI; counteroffer templates in English and Bahasa Indonesia.
- **Messages:** every engine, parser and form message carries a `code` plus values; the UI translates by code, and a code without an Indonesian text fails the type check (2026-12-22).
- **Form state, draft and share link (2026-12-22):** the single-check form is one state object with one reducer. It is saved as a draft in the visitor's browser (localStorage) and survives a reload; "Clear form" resets it. "Copy link" puts the deflate-compressed form in the URL after `#`, which browsers never send to a server, with the as-of date pinned so the recipient sees the same result. The link holds the entered numbers, and the UI says so.
- **Remote:** no GitHub repo or Vercel project is created until the owner asks; commits carry the owner's identity only.
