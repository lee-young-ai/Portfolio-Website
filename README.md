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

## Architecture
See `docs/superpowers/specs/` and `docs/superpowers/plans/`.
