# Formulas and rules (engine v1, Phase 1)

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

- **Fair rate range** = `band low × P50 views ÷ 1,000` to `band high × P50 views ÷ 1,000`
- **Suggested rate** = `band mid × P50 views ÷ 1,000`, where band mid = (low + high) ÷ 2
- **Value score** (batch ranking) = `band mid ÷ typical CPM`; above 1 is better value than the middle of your range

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

## 10. How the numbers are verified

- **Unit tests** (`tests/engine.test.ts`): every rule above, with expected values worked out by hand in the comments; 100% line coverage.
- **Independent cross-check** (`scripts/crosscheck.py`): a separate Python implementation written from the PRD with `numpy.percentile` recomputes 123 seeded synthetic scenarios (`scripts/make-fixtures.py`) and must match the TypeScript engine on every field to within 1e-9. CI runs it on every push.

## 11. Not in Phase 1

Lens 2 (rate history, Phase 3), batch grouping (Phase 3), calibration (Phase 4), CSV parsing and the UI (Phase 2). Display rounding (money to IDR 1,000, CPM to IDR 100) happens in the UI; the engine keeps full precision.
