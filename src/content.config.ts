import { defineCollection, z } from 'astro:content';
import { glob, file } from 'astro/loaders';

const projects = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/projects' }),
  schema: z.object({
    title: z.string(),
    tagline: z.string(),          // short mono tag, e.g. "Agentic AI · LLMs · Python"
    summary: z.string(),          // one-line for the tile
    metric: z.string().optional(),// e.g. "95%"
    featured: z.boolean().default(true),
    order: z.number(),
    span: z.enum(['1', '2']).default('1'),  // bento column span
    row: z.enum(['1', '2']).default('1'),   // bento row span
    icons: z.tuple([z.string(), z.string(), z.string()]),
    glow: z.enum(['coral', 'amber', 'violet', 'indigo', 'teal', 'green', 'rose']),
    repo: z.string().url().optional(),
  }),
});

const experience = defineCollection({
  loader: file('./src/content/experience.json'),
  schema: z.object({
    role: z.string(),
    org: z.string(),
    period: z.string().optional(),
    detail: z.string().optional(),
    kind: z.enum(['work', 'education']).default('work'),
    order: z.number(),
  }),
});

export const collections = { projects, experience };
