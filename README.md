# RateLens

Checks whether a KOL's quoted rate is fair for the views they're likely to get.

Paste a quote and the creator's recent posts, and RateLens works out what you'd pay per view and per 1,000 views, then compares that with your own budget and, if you add them, your own past deals. Everything runs in your browser and nothing you paste is uploaded. The form is kept as a draft in your browser only, and "Copy link" puts a check in the link itself, after the `#`.

Live at **https://ratelens-kol.vercel.app**. There are two screens. **Single check** judges one quote against your target CPM (Lens 1), your past deals (Lens 2) and an optional market range (Lens 3). **Shortlist** ranks many creators at once and exports the table as CSV. The shortlist also runs a **calibration check**: for each creator it hides the newest post, predicts it from the rest and reports how often the real views land in the predicted range. Ten synthetic demo creators, with synthetic deal history, show how it works. [How it works](https://ratelens-kol.vercel.app/methodology) explains every rule in plain language; `PRD.md` has the plan.

![Single check: an overpriced synthetic creator, with the verdict, suggested rate and three lenses](docs/images/single-check.png)

![Shortlist: ten synthetic creators ranked by value score](docs/images/shortlist.png)

## How it judges a quote

It starts with reach. RateLens takes the creator's recent posts that are old enough to have settled, and reads the 25th, 50th and 75th percentile of their views. Pinned, too-recent, duplicate and outlier posts are set aside, and the result lists each one with the reason.

Those three view counts turn the quote into a best, typical and worst case for cost per view, per 1,000 views (CPM) and per engagement.

The verdict compares the typical CPM with the target range you set. Your own past deals add a second check: the creator's earlier rates for the same deliverable, and what similar creators in your records charged. Deals that mention a bundle, boost or discount are left out, since their price isn't comparable. A market range you trust can be added as a third check.

All formulas, defaults and assumptions: [`docs/FORMULAS.md`](docs/FORMULAS.md).

## Develop

Requires Node 24+ and Python 3 with numpy (for the cross-check).

```bash
npm install
npm run dev            # local app
npm test               # unit tests
npm run test:coverage  # tests + coverage (90% minimum)
npm run crosscheck     # compare the engine with the independent Python reference
npm run build          # static export to out/
npm run e2e            # smoke-test the built site (uses your installed Chrome locally)
```

## Data

All example data is synthetic. The repo contains no real creators, rates or deals.

## Deploy

The site is a static export hosted on Vercel, and every push to `main` redeploys it. Headers and the Content-Security-Policy are in `vercel.json`. Setup steps and checks: [`docs/DEPLOY.md`](docs/DEPLOY.md).

## Licence

[MIT](LICENSE)
