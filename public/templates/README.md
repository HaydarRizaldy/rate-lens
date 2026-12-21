# CSV templates

All values are illustrative placeholders, not real creators or real rates.

- `posts.csv`: one row per post (full mode). `is_pinned` and `is_sponsored` take `true`/`false`; `is_sponsored` is optional.
- `quick-stats.csv`: summary stats when you don't have post-level data (quick mode). `low_views`, `high_views` and `median_engagements` are optional.
- `past-deals.csv`: your own past deals for the rate history lens. `notes` with a word starting with a package keyword (bundle, boost, discount, visit, paket, diskon…) are left out by default. `followers` is optional, but a deal needs it to count as a peer.
- `quotes.csv`: one row per creator for the shortlist. Pair it with a `posts.csv` where every row has a `creator_id` matching a quote.
