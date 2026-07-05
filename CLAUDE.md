# CLAUDE.md — Lee Young Portfolio

Warm-light portfolio site for an AI & Automation Engineer. Astro 5 static site
deployed to Cloudflare Pages. Leads with live AI demos (Demo 01 backend is Plan 2).

## Commands
- `npm run dev` — local dev server
- `npm run build` — production build to `dist/`
- `npm run preview` — serve the build locally
- `npm run check` — Astro + TypeScript checks
- `npm test` — Vitest unit tests

## Structure
- `src/site.ts` — owner facts + external links (single source).
- `src/content/` — projects (markdown case studies) + experience (json). SINGLE SOURCE OF TRUTH for content; never inline copy in pages.
- `src/content.config.ts` — content collection schemas.
- `src/lib/` — typed content helpers.
- `src/styles/` — design tokens + global styles (all colors come from tokens; no ad-hoc hex).
- `src/layouts/Base.astro` — html shell, head, fonts, meta.
- `src/components/` — presentational sections (one responsibility each).
- `src/scripts/enhance.ts` — the only client JS (scroll-reveal + active-nav).
- `src/pages/` — routes: `/`, `/work/[slug]`, `/demos/[slug]`.

## Conventions
- TypeScript everywhere. Small, single-purpose components.
- Colors only via CSS variables from `tokens.css`. SVG icons via `astro-icon`/Lucide — no emoji as structural icons.
- Accessible + responsive by default: keyboard nav, focus rings, `prefers-reduced-motion`, no horizontal scroll.
- Secrets never committed (`.dev.vars` local, `wrangler secret` in prod).

## Design reference
- Spec: `docs/superpowers/specs/2026-07-05-lee-young-portfolio-design.md`
- Approved visual mockup: `.superpowers/brainstorm/**/portfolio-mockup-light-v2.html` (git-ignored).
