# Deploying RateLens

RateLens is a static site (`output: "export"`): `npm run build` writes plain files to `out/`, with no server or
database at request time. It is hosted on Vercel Hobby.

## What is already in the repo

| File | Purpose |
|---|---|
| `vercel.json` | Security headers on every response, long-term caching for `/_next/static`, and `/templates/*` served as downloads. Vercel detects Next.js and its static export on its own, so no build settings are overridden. |
| `scripts/serve.mjs` | Local server for `out/` that sends the same headers as `vercel.json`. The Playwright tests run against it, locally and in CI, so a Content-Security-Policy change that breaks the page fails CI before it reaches Vercel. |
| `src/app/icon.svg`, `src/app/not-found.tsx` | Site icon and the 404 page. |

### Content-Security-Policy

`default-src 'self'`, with `connect-src 'self'`: the browser refuses to send data anywhere except RateLens's own
origin. This is what backs the "nothing is uploaded" promise, as a browser-enforced rule and not only a code
convention. `script-src` and `style-src` allow `'unsafe-inline'`, because the Next.js static export inlines its bootstrap
scripts (their hashes change on every build) and the theme script must run before first paint.

## Deploying

The Vercel project is connected to this GitHub repo. Every push to `main` deploys to
https://ratelens-kol.vercel.app, and every other branch gets a preview URL. No build settings or environment variables
are needed: Vercel detects Next.js and the static export on its own.

To host your own copy, import the repo in Vercel (**Add New → Project**) and keep the defaults, or serve `out/` from any
static host that can send the headers in `vercel.json`.

## Checking a deployment

- `curl -sI https://ratelens-kol.vercel.app | grep -i content-security-policy` shows the policy.
- Load a demo creator, then switch the language and theme.
- `/anything` returns the 404 page.
- Lighthouse on the live site (mobile, 2026-12-23): performance 100, accessibility 100.
