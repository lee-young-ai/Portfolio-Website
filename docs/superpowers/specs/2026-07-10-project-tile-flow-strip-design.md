# Project Tile Icon Flow Strip — Design Spec

**Date:** 2026-07-10
**Owner:** Lee Young
**Status:** Approved — ready for implementation planning

---

## 1. Purpose

The home page's "selected engineering projects" bento grid (`BentoGrid.astro` / `ProjectTile.astro`) currently renders pure text (tagline, title, summary+metric) bottom-aligned within each tile, leaving a visually empty top area — especially pronounced on the taller/wider tiles. This adds a small animated "flow strip" — 3 connected icon nodes representing that specific project's actual input → process → output pipeline — to the top of every tile, filling the empty space with content that's both visually dynamic and factually tied to the project, not generic decoration.

**Success criteria:** every tile has a distinct, animated, project-accurate icon flow instead of blank space; each tile has its own accent color (currently 3 of 5 tiles have no color identity at all); the treatment reuses the site's established gradient-icon-badge and pulse-animation patterns (already used in `AgentFlowTrace.astro`/`IdpFlowTrace.astro`) rather than inventing a new visual language.

## 2. Scope

**In scope:**
- `src/content.config.ts` — extend the `projects` collection schema: add an `icons` field (exactly 3 Lucide icon names) and expand the `glow` enum from `'amber' | 'violet' | 'none'` to the full 5-color palette (`'coral' | 'amber' | 'violet' | 'indigo' | 'teal'`), removing `'none'`.
- All 5 files in `src/content/projects/*.md` — add the `icons` field and update `glow` per the table in §3.2.
- `src/components/ProjectTile.astro` — render the flow strip, update the glow background logic for the new 5-color enum.

**Explicitly out of scope:**
- No changes to `BentoGrid.astro`'s grid layout, section copy, or the `span`/`row` sizing system.
- No changes to `/work/[slug]` case-study detail pages.
- No changes to any other component's icon/animation pattern (`AgentFlowTrace.astro`, `IdpFlowTrace.astro`, `PipelineArt.astro` are precedent, not modified).

## 3. Design

### 3.1 Content schema changes

In `src/content.config.ts`, the `projects` collection schema changes from:
```ts
glow: z.enum(['amber', 'violet', 'none']).default('none'),
```
to:
```ts
icons: z.tuple([z.string(), z.string(), z.string()]),
glow: z.enum(['coral', 'amber', 'violet', 'indigo', 'teal']),
```
`icons` is a required 3-tuple of Lucide icon names (without the `lucide:` prefix, matching the convention already used in `AgentFlowTrace.astro`'s `steps` array, where the prefix is added at render time). `glow` becomes required (no default) since every project now gets a color — there is no more "no color" option.

### 3.2 Per-project data (exact values, all icon names pre-verified against the installed `@iconify-json/lucide` package)

| Project (file) | `glow` | `icons` (in order: input → process → output) |
|---|---|---|
| `finance-ai-agent.md` | `violet` (unchanged) | `file-text`, `brain`, `file-check-2` |
| `delivery-order-ocr.md` | `amber` (unchanged) | `send`, `scan-text`, `database` |
| `sales-lifecycle-api.md` | `indigo` (was `none`) | `refresh-cw`, `server`, `circle-check-big` |
| `bank-recon-ad-onboarding.md` | `coral` (was `amber` — changed so it no longer duplicates `delivery-order-ocr`'s color) | `landmark`, `workflow`, `user-plus` |
| `retail-cv-analytics.md` | `teal` (was `none`) | `camera`, `scan-line`, `bar-chart-3` |

### 3.3 Flow strip rendering (`ProjectTile.astro`)

Above the existing tag/title/summary text block, render a horizontal row of 3 small icon nodes connected by short gradient lines, structurally modeled on `AgentFlowTrace.astro`'s pattern but more compact (smaller icon size, no captions under each icon — tile space is tight):

- Each icon: a small rounded-square badge, background `color-mix(in srgb, var(--{glow}) 13%, transparent)` (same formula already used elsewhere), icon color `var(--{glow})`.
- Connecting lines between nodes: a short horizontal gradient bar in the tile's single accent color (not a multi-hue gradient, per the "one accent per project" decision — this is a deliberate change from `AgentFlowTrace`'s multi-hue arrows, since that component represents one universal pipeline shown once, while this grid shows 5 tiles side by side and needs each to read as visually distinct without competing hues within one tile).
- Animation: reuse the existing staggered pulse technique (a `--pulse` CSS custom property set per node, referenced inside a shared `@keyframes`) — same technique as `AgentFlowTrace.astro`/`IdpFlowTrace.astro`, just with all 3 nodes sharing the tile's one accent instead of 3 different ones.
- Icons are `aria-hidden="true"` (decorative — the tile's existing text content, and the destination case-study page, carry the actual information).

### 3.4 Glow background update

`ProjectTile.astro`'s existing glow classes (`.glow-amber`, `.glow-violet`) expand to cover all 5 tokens (`.glow-coral`, `.glow-amber`, `.glow-violet`, `.glow-indigo`, `.glow-teal`), each following the exact same radial-gradient formula already in use, just parameterized by token. Since `glow` is no longer optional, every tile always applies one of these classes — the current `data.glow !== 'none' && ...` conditional in the class-list logic is removed.

## 4. Testing

- `npm run build` — confirms the schema change doesn't break content parsing (Zod will throw a build-time error if any of the 5 `.md` files is missing `icons` or has fewer/more than 3 entries, or an invalid `glow` value — this is real, meaningful validation, not just a smoke test).
- Manual/visual check: screenshot the home page's project grid at desktop width, confirm all 5 tiles show a visibly distinct-colored, 3-node animated flow strip with no empty space above the text, and that the icons plausibly match each project's description at a glance.
- No new unit or e2e tests are strictly required (this is a presentational content+component change with no new interactive behavior to test), but if an existing e2e test asserts specific classes/structure on `.card.proj` tiles, it must still pass unchanged.

## 5. Out of scope / explicitly deferred

- No per-tile hover-reveal of additional detail (e.g. showing the full pipeline description on hover) — considered, not requested.
- No changes to the `/work/[slug]` pages' own visual treatment.
- No dynamic/CMS-driven icon selection — icons are curated per project in frontmatter, matching how `AgentFlowTrace`/`IdpFlowTrace` hardcode their own steps.
