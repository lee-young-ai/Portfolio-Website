import type { CollectionEntry } from 'astro:content';

export type ProjectEntry = CollectionEntry<'projects'>;

export function featuredProjects(all: ProjectEntry[]): ProjectEntry[] {
  return all.filter((p) => p.data.featured).sort((a, b) => a.data.order - b.data.order);
}

export function projectBySlug(all: ProjectEntry[], slug: string): ProjectEntry | undefined {
  return all.find((p) => p.id === slug);
}
