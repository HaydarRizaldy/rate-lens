# RateLens

A KOL quote fairness checker.

Is a KOL's quoted rate fair for the reach they are likely to deliver? This tool turns a quote and a creator's recent posts into cost-per-view ranges and a clear, explained verdict. It runs entirely in your browser: nothing you paste is uploaded or stored.

> Status: work in progress. The single-check screen works (Lens 1 and an optional market range, with synthetic demo creators). Rate history (Lens 2), batch mode and the calibration panel are next. See `PRD.md` for the plan.

## How it judges a quote

- **Reach**: P25 / P50 / P75 views from the creator's recent mature posts (pinned, too-recent, duplicate and outlier posts are set aside and listed).
- **Price**: cost per view, per 1,000 views (CPM) and per engagement, as best / typical / worst cases.
- **Verdict**: compared with your own target CPM range (Lens 1), and optionally your past deals (Lens 2, coming) and a cited market range (Lens 3).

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

Static export hosted on Vercel; headers and the Content-Security-Policy live in `vercel.json`. Steps and checks: [`docs/DEPLOY.md`](docs/DEPLOY.md).
