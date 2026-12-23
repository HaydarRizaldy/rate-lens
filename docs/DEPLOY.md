# Deploying RateLens

RateLens is a static site (`output: "export"`): `npm run build` writes plain files to `out/`, with no server or
database at request time. It is hosted on Vercel Hobby under the owner's **personal** account (team `hy-zer`), never a
work account.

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

## First deployment (Git-connected; recommended)

Same setup as the portfolio site: Vercel builds every push, with no tokens or CLI.

1. **Merge to `main` first.** Vercel makes a project's first deployment of the production branch live, and production
   follows `main`. Until PR #2 is merged, `main` has only the Phase 1 placeholder page.
2. Vercel dashboard → personal account (`hy-zer`) → **Add New → Project** → import `HaydarRizaldy/rate-lens`.
   The repo is private, so the Vercel GitHub app needs access to it (GitHub → Settings → Applications → Vercel →
   Repository access).
3. Settings: project name **`ratelens-kol`** (the site is then `https://ratelens-kol.vercel.app`), framework **Next.js** (auto-detected), and leave the build command, output directory and environment
   variables empty. Deploy.
4. In **Settings → Domains**, check that `ratelens-kol.vercel.app` is listed; add it if Vercel picked another name.
5. Check the live site:
   - `curl -sI https://ratelens-kol.vercel.app | grep -i content-security-policy` shows the policy;
   - load a demo creator and switch the language and theme;
   - `/anything` returns the 404 page.

After that, every push to `main` deploys to production, and every other branch gets a preview URL. On Hobby, previews
are behind Vercel login by default.

## Alternative: CLI from this machine

Plain `vercel` here is logged into the **work** account; use the personal wrapper `vercel-hr` (a zsh function that
passes `--global-config ~/.vercel-haydarrizaldy`).

```sh
vercel-hr whoami            # must print: haydarrizaldy
vercel-hr link --yes --scope hy-zer --project ratelens-kol   # creates .vercel/ (gitignored)
vercel-hr deploy            # preview
vercel-hr deploy --prod     # production
```

## Domain name

**`ratelens-kol.vercel.app`** (chosen 2026-12-21). `rate-lens.vercel.app` and `ratelens.vercel.app` already belong to
other sites.

## Before making the repo public (PRD §11, Phase 5/7)

- [x] Lens 2 (past deals), shortlist, calibration check and methodology page.
- [x] LICENSE (MIT), README screenshots.
- [x] Lighthouse ≥ 90 (2026-12-23, local build, median of repeated runs): performance 91 to 100, accessibility 100. Run it on
      an idle machine: background load lowers the performance score.
- [x] 5,000-row posts file (250 creators) ranks in under a second; kept as an e2e test.
- [ ] Make the GitHub repo public.
- [ ] Portfolio case study entry.
