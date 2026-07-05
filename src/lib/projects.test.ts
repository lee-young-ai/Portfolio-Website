import { describe, it, expect } from 'vitest';
import { featuredProjects, projectBySlug, type ProjectEntry } from './projects';

const make = (id: string, order: number, featured = true): ProjectEntry =>
  ({ id, slug: id, collection: 'projects', data: { order, featured } } as unknown as ProjectEntry);

describe('featuredProjects', () => {
  it('returns only featured, sorted by order', () => {
    const all = [make('c', 3), make('a', 1), make('b', 2, false)];
    const result = featuredProjects(all);
    expect(result.map((p) => p.id)).toEqual(['a', 'c']);
  });
});

describe('projectBySlug', () => {
  it('finds by slug or returns undefined', () => {
    const all = [make('finance-ai-agent', 1)];
    expect(projectBySlug(all, 'finance-ai-agent')?.id).toBe('finance-ai-agent');
    expect(projectBySlug(all, 'nope')).toBeUndefined();
  });
});
