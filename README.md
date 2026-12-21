# RateLens

Checks whether a KOL's quoted rate is fair for the views they're likely to get.

Paste a quote and the creator's recent posts, and RateLens works out what you'd pay per view and per 1,000 views, then compares that with your own budget. Everything runs in your browser. Nothing you paste is uploaded or stored.

Live at **https://ratelens-kol.vercel.app**. The single-check screen works with your own target CPM (Lens 1) and an optional market range (Lens 3), and there are ten synthetic demo creators to try. Rate history (Lens 2), batch mode and the calibration panel come next; `PRD.md` has the plan.

## How it judges a quote

It starts with reach. RateLens takes the creator's recent posts that are old enough to have settled, and reads the 25th, 50th and 75th percentile of their views. Pinned, too-recent, duplicate and outlier posts are set aside, and the result lists each one with the reason.

Those three view counts turn the quote into a best, typical and worst case for cost per view, per 1,000 views (CPM) and per engagement.

The verdict compares the typical CPM with the target range you set. A market range you trust can be added as a second check, and your own past deals will be a third once Lens 2 ships.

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
