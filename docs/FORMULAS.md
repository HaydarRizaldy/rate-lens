# Formulas and rules (engine v1, Phases 1, 3 and 4)

Everything the pricing engine computes, in the order it computes it. Code: `src/engine/`. Spec: `PRD.md` §7. Every default below can be changed by the user; defaults that are assumptions rather than sourced facts are marked **(assumption)**.

## 1. Inputs

| Input | Meaning |
|---|---|
| Quote | platform, followers, deliverable, quoted rate in IDR |
| Posts (full mode) | per post: date, views, likes, comments, shares, pinned?, sponsored? (optional) |
| Quick stats (quick mode) | median views, optional low/high views, optional median engagements |
| Target band (Lens 1) | your acceptable CPM range in IDR, or one target CPM ± tolerance |
| Market band (Lens 3) | a cited or self-set CPM range, optional |
| As-of date | the date post ages are measured against (today in the app, fixed in tests) |

## 2. Reach (full mode)

1. **Clean**
   - drop pinned posts
   - drop posts younger than **7 days** **(assumption)**: views keep growing for days after posting
   - drop exact duplicate rows
2. **Choose the pool**
   - **3 or more** clean sponsored posts → use only those; no adjustment
   - otherwise → use the non-sponsored posts (all posts if "sponsored" isn't filled in) and multiply reach by the **branded factor**, default **1.0 = off** **(assumption until sourced)**
   - when there are at least 3 of each, the creator's own *sponsored ÷ non-sponsored median views* is shown as a hint for choosing the factor
3. **Trim** to the **12 newest** posts.
4. **Outliers** (only when 6 or more posts remain): a post is an outlier if its views are below `Q1 − 1.5 × IQR` or above `Q3 + 1.5 × IQR`. Outliers are excluded by default; the user can put any of them back.
5. **Percentiles**: P25, P50 (median) and P75 of views and of engagements (`likes + comments + shares`), then × factor.
   - Percentiles use **linear interpolation**, identical to Excel `PERCENTILE.INC` and numpy's default, so any number can be checked in a spreadsheet.

Every excluded post is listed with its reason: pinned, too recent, duplicate, not sponsored (sponsored pool used), sponsored but too few, older than the newest 12, outlier.

## 3. Reach (quick mode)

`P25 = low views`, `P50 = median views`, `P75 = high views`. A missing low or high falls back to the median, so the range collapses to one number. Engagements exist only if a median is given (otherwise CPE is empty). Reach × branded factor, as in full mode. Confidence is always **low**.

## 4. Implied prices

With `rate` = quoted rate in IDR:

| Price | Best case (P75 reach) | Typical (P50) | Worst case (P25 reach) |
|---|---|---|---|
| CPV, cost per view | rate ÷ P75 views | rate ÷ P50 views | rate ÷ P25 views |
| CPM, cost per 1,000 views | CPV × 1,000 | CPV × 1,000 | CPV × 1,000 |
| CPE, cost per engagement | rate ÷ P75 engagements | rate ÷ P50 engagements | rate ÷ P25 engagements |

If a reach value is 0 the matching price is empty (no division by zero).

## 5. Verdict (Lens 1 and Lens 3)

With a CPM band `[low, high]`:

| Verdict | Rule | Plain meaning |
|---|---|---|
| **Overpriced** | best-case CPM > high | even if the post does well, it costs more than you accept |
| **Underpriced** | worst-case CPM < low | even if the post does poorly, it's cheaper than your range |
| **Fair** | low ≤ typical CPM ≤ high | the typical outcome lands in your range |
| **Borderline (over / under)** | anything else | the typical outcome is outside your range, but the best–worst range overlaps it; leans *over* if typical CPM > high, else *under* |
| **Unrated** | no band, or no usable reach (no posts, or P25 views = 0) | can't judge |

**Single target:** band = `target × (1 − 15%)` to `target × (1 + 15%)`. The 15% tolerance is an **(assumption)**.

**Why "Fair" uses the typical CPM:** an earlier draft required the *whole* best–worst range inside the band. That needs P75/P25 views ≤ high/low (1.35 for ±15%), while real view spreads are usually 2× or more. On 123 synthetic scenarios the old rule gave "Fair" once. Uncertainty is shown by the confidence level instead.

## 6. Confidence

Checked in this order:

1. **Low**: quick mode, fewer than 6 posts used, P25 views = 0, or P75 ÷ P25 views > 3 **(thresholds: assumption)**
2. **High**: 10 or more posts used
3. **Medium**: everything else

## 7. Fair rate and value score

Band = Lens 1 (target) if set, else Lens 3 (market), else none.

- **Views used (V)** = P50 (typical, default) or P25 (weak case), a setting. It changes only the fair rate, suggested rate and message, never a verdict. V = 0 gives no fair rate.
- **Fair rate range** = `band low × V ÷ 1,000` to `band high × V ÷ 1,000`
- **Suggested rate** = `band mid × V ÷ 1,000`, where band mid = (low + high) ÷ 2
- **Value score** (batch ranking) = `band mid ÷ typical CPM`; above 1 is better value than the middle of your range

**Sponsored-post warning:** shown when the estimate uses the non-sponsored pool, the branded factor is 1.0 and there is usable reach. Not shown in quick mode, where the source of the numbers is unknown.

## 8. Tiers

nano < 10K ≤ micro < 100K ≤ mid < 500K ≤ macro < 1M ≤ mega (followers). Used by Lens 2 peers and Lens 3 bands.

## 9. Worked example

8 mature posts with 100K, 200K, … 800K views, engagement 5% of views; quote IDR 9,000,000; target band IDR 10,000–40,000 CPM.

| Step | Calculation | Result |
|---|---|---|
| Views P25 / P50 / P75 | rank = p × 7 → 1.75 / 3.5 / 5.25 | 275,000 / 450,000 / 625,000 |
| CPM best / typical / worst | 9M ÷ 625K × 1000 · 9M ÷ 450K × 1000 · 9M ÷ 275K × 1000 | 14,400 / 20,000 / 32,727 |
| CPE best / typical / worst | 9M ÷ 31,250 · 9M ÷ 22,500 · 9M ÷ 13,750 | 288 / 400 / 655 |
| Verdict | 14,400 ≤ 40,000; 32,727 ≥ 10,000; 10,000 ≤ 20,000 ≤ 40,000 | **Fair** |
| Confidence | 8 posts; 625K ÷ 275K = 2.27 ≤ 3 | **Medium** |
| Fair rate | 10K × 450 · 25K × 450 · 40K × 450 | 4.5M – **11.25M** – 18M |
| Value score | 25,000 ÷ 20,000 | 1.25 |

## 10. Lens 2: rate history (Phase 3)

Compares the quoted **rate in IDR** with the user's own past deals. It doesn't use reach. Code: `src/engine/lens2.ts`. Spec: PRD §7.3.

1. **Normalise** creator ids and deliverables: trim, lower-case, collapse inner spaces. A deal *matches* when platform and normalised deliverable equal the quote's.
2. **Flag package deals.** Split the notes into lower-case tokens `[a-z0-9]+`. A deal is flagged when a token starts with a keyword: `bundle, bundling, package, paket, boost, ads, discount, diskon, promo, visit, kunjungan, extra, bonus, tambahan` **(assumption)**. Flagged deals are left out unless re-included by id (`deal-<row>`).
3. **Own history** (when the quote names a creator): the creator's clean matching deals grouped by period (`YYYY-MM`); each period's rate is the median of its rates; `change = rate ÷ previous rate − 1`. With the latest period's rate `L` and tolerance `τ` = 0.30 **(assumption)**:
   - quote > L × (1 + τ) → **above own history**
   - quote < L × (1 − τ) → **below own history**
   - otherwise → **within own history**
4. **Peers:** each *other* creator counts once. Using only their clean matching deals that carry `followers`, take the latest period: rate = median of that period's rates, followers = median of that period's followers. They're a peer when `tier(followers) = tier(quote followers)`. Creators whose matching deals have no follower count are skipped and counted.
5. **Verdict:** with ≥ 5 peers **(assumption)**, P25 / P50 / P75 of peer rates (linear interpolation). Quote > P75 → **Overpriced**; quote < P25 → **Underpriced**; otherwise **Fair**. No deals → Unrated ("no past deals"); fewer peers → Unrated ("not enough peers: n of 5").

**Worked example** (`tests/lens2.test.ts`). Quote: TikTok video, 250K followers (mid tier), Rp 10,000,000, creator `cr-1`.

| Step | Working | Result |
|---|---|---|
| Flagged | "Bundled with 2 stories" → token `bundled` starts with `bundle` | deal-4 left out |
| Own history | 2026-03: median(8M, 9M) = 8.5M; 2026-06: 7.5M (−11.8%) | latest 7.5M |
| Own flag | 10M > 7.5M × 1.3 = 9.75M | **above** (+33%) |
| Peers | p1 6M, p2 7M (latest of 5M → 7M), p3 8M, p4 9M, p5 10M, p6 11M; p7 is macro, p8 has no followers, p9 is Instagram | 6 peers, 1 skipped |
| Peer range | P25 = 7M + 0.25 × 1M; P75 = 9M + 0.75 × 1M | 7.25M – 8.5M – 9.75M |
| Verdict | 10M > 9.75M | **Overpriced** |

## 11. Batch shortlist (Phase 3)

Code: `src/engine/batch.ts`. Spec: PRD §7.6.

- **Inputs:** a quotes file (one row per `creator_id`), one posts file for everyone (`creator_id` on every row), optional past deals, and one target band. Default settings (§2).
- **Matching:** posts join quotes on the normalised `creator_id`. Posts for creators without a quote are ignored and counted; a creator without posts is listed with no reach. A repeated `creator_id` in the quotes is an error.
- **Per creator:** the single check (§2–7) and Lens 2 (§10), with the quote's `creator_id` as the creator.
- **Ranking:** value score (§7), highest first; no value score goes last; ties by `creator_id` as written (plain string order).
- **Export** (`src/lib/exportCsv.ts`): `rank, creator_id, platform, deliverable, followers, tier, rate_idr, posts_used, data_quality, p50_views, p50_cpm, lens1, lens2, own_history, lens3, fair_low, suggested_rate, fair_high, value_score`. Money is rounded to IDR 1,000, CPM to IDR 100, views to whole numbers and the value score to 2 decimals. Borderline verdicts are written as `borderline-over` / `borderline-under`.

## 12. Calibration check (Phase 4)

Code: `src/engine/calibration.ts`, run inside the batch. Spec: PRD §7.7.

1. **Eligible:** run the reach engine (§2) on a creator's posts; eligible when it used **7 or more** posts.
2. **Hide** the newest used post (by date; a tie goes to the first in the file).
3. **Predict** with the same engine on the other posts, same settings but branded factor 1: P25 / P50 / P75 views.
4. **Inside** when `P25 ≤ hidden views ≤ P75`. **Error** = `(hidden views − P50) ÷ P50`, empty when P50 = 0.
5. **Report** per platform and overall: eligible creators, coverage (share inside) and median error. A well-calibrated P25–P75 catches about half; fewer than 5 creators is flagged as too few to read.

**Worked example** (`tests/calibration.test.ts`): eight posts with views 200 (newest), 100, 110, … 160. Hidden: 200. The other seven give P25 = 110 + 0.5 × 10 = 115, P50 = 130, P75 = 140 + 0.5 × 10 = 145. 200 is outside; error = (200 − 130) ÷ 130 = +54%.

## 13. How the numbers are verified

- **Unit tests** (`tests/engine.test.ts`, `tests/lens2.test.ts`): every rule above, with expected values worked out by hand in the comments.
- **Independent cross-check** (`scripts/crosscheck.py`): a separate Python implementation written from the PRD with `numpy.percentile` recomputes seeded synthetic scenarios and must match the TypeScript engine on every field to within 1e-9. It covers 164 single checks, 41 of them priced on the weak case (`scripts/make-fixtures.py`), 120 Lens 2 scenarios, and 45 shortlists with 362 creators of whom 218 are eligible for calibration (`scripts/make-fixtures-phase3.py`). The Lens 2, batch and calibration reference was written from the PRD, without reference to the TypeScript. CI runs it on every push.

## 14. Not yet

Hardening (Phase 5). Display rounding (money to IDR 1,000, CPM to IDR 100) happens in the UI; the engine keeps full precision.
