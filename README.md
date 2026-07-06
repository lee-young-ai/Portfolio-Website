# Lee Young — Portfolio

AI & Automation Engineer portfolio. Astro + Cloudflare Pages.

## Develop
```bash
npm install
npm run dev
```

## Build & preview
```bash
npm run build
npm run preview
```

## Test
```bash
npm test        # unit (Vitest)
npm run check   # types
```

## Deploy
Cloudflare Pages (see `wrangler.toml`). Production URL: https://lee-young.pages.dev

Before deploying, complete this pre-deploy checklist:
- [ ] Replace `public/resume.pdf` with the real résumé.
- [ ] Replace `TODO_GITHUB` in `src/site.ts` with the real GitHub username (and add `repo:` frontmatter to any project with a public repo).
- [ ] Confirm no secrets are committed: `git ls-files | grep -i -E '\.env|\.dev\.vars$'` should return nothing.

Then deploy (requires `wrangler login` once):
```bash
npx wrangler pages deploy dist --project-name lee-young
```

After deploying, smoke-check the live site:
- [ ] Load `https://lee-young.pages.dev`, scroll all sections, click a work tile and a demo teaser.
- [ ] Run Lighthouse (Chrome DevTools) on the deployed home page. Targets: Performance ≥ 90, Accessibility ≥ 95, SEO ≥ 95. Note any gaps as follow-ups.

## Demo 01 (live AI agent) setup

One-time Cloudflare resource provisioning (already done for this deployment; kept here for reference / disaster recovery):

1. `npx wrangler vectorize create lee-young-rag --dimensions=768 --metric=cosine`
2. `npx wrangler d1 create lee-young-rag-db` → paste `database_id` into `wrangler.toml`
3. `npx wrangler d1 migrations apply lee-young-rag-db --local` and `--remote`
4. `npx wrangler kv namespace create RATE_LIMIT_KV` (+ `--preview`) → paste both ids into `wrangler.toml`
5. Create an AI Gateway named `lee-young-gateway` in the Cloudflare dashboard
6. `npx wrangler pages project create lee-young --production-branch=master` (if the Pages project doesn't exist yet)
7. `wrangler pages secret put TURNSTILE_SECRET` / `SEED_SECRET` (use a real random string for `SEED_SECRET`, not a placeholder)
8. Seed the corpus (see Task 16 verification): `curl -X POST https://lee-young.pages.dev/api/admin/seed-corpus -H "X-Seed-Secret: <your SEED_SECRET>"`
9. Re-run seeding any time `src/content/` changes (idempotent, safe to re-run).

### Before going live with real bot protection
Swap the Turnstile test keys for real ones: register a widget at the Cloudflare dashboard (Turnstile → Add Site), update the `data-sitekey` in `src/pages/demos/[slug].astro`'s chat widget markup, and re-run step 7 above with the real secret key.

## Architecture
See `docs/superpowers/specs/` and `docs/superpowers/plans/`.
