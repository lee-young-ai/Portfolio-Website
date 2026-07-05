import { describe, it, expect } from 'vitest';
import { activeHref } from './enhance';

describe('activeHref', () => {
  const sections = [
    { id: 'demos', top: 0 },
    { id: 'work', top: 800 },
    { id: 'exp', top: 1600 },
    { id: 'contact', top: 2400 },
  ];
  it('returns the last section whose top is above scrollY+offset', () => {
    expect(activeHref(sections, 100, 80)).toBe('/#demos');
    expect(activeHref(sections, 850, 80)).toBe('/#work');
    expect(activeHref(sections, 2500, 80)).toBe('/#contact');
  });
  it('defaults to the first section near the top', () => {
    expect(activeHref(sections, 0, 80)).toBe('/#demos');
  });
});
