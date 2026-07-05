import { describe, it, expect } from 'vitest';
import { stripMarkdown, buildGeneratedContent } from './build-content';

describe('stripMarkdown', () => {
  it('strips headers, bold, italic, inline code, and links, collapsing blank lines', () => {
    const md = '## Problem\nSome **bold** and *italic* and `code` and a [link](https://x.com).\n\n\n## Result\nDone.';
    const result = stripMarkdown(md);
    expect(result).not.toMatch(/[#*`\[\]]/);
    expect(result).toContain('Some bold and italic and code and a link.');
    expect(result).toContain('Done.');
    expect(result).not.toMatch(/\n{3,}/);
  });
});

describe('buildGeneratedContent', () => {
  const site = { name: 'Lee Young', title: 'AI & Automation Engineer', email: 'lee_young@live.com', linkedin: 'https://linkedin.com/in/lee', tagline: 'Builds agents.' };

  it('maps project files into GeneratedProject entries with stripped bodies', () => {
    const result = buildGeneratedContent({
      projectFiles: [
        { slug: 'finance-ai-agent', frontmatter: { title: 'Finance Agent', tagline: 'Agentic AI', summary: 'Reads docs.', metric: '+20%' }, body: '## Problem\nSlow.' },
      ],
      experienceEntries: [],
      skills: [],
      site,
    });
    expect(result.projects).toEqual([
      { slug: 'finance-ai-agent', title: 'Finance Agent', tagline: 'Agentic AI', summary: 'Reads docs.', metric: '+20%', body: 'Problem\nSlow.' },
    ]);
  });

  it('omits metric when frontmatter has none', () => {
    const result = buildGeneratedContent({
      projectFiles: [{ slug: 'x', frontmatter: { title: 'X', tagline: 'T', summary: 'S' }, body: 'B' }],
      experienceEntries: [],
      skills: [],
      site,
    });
    expect(result.projects[0].metric).toBeUndefined();
  });

  it('maps experience entries, defaulting kind to "work"', () => {
    const result = buildGeneratedContent({
      projectFiles: [],
      experienceEntries: [
        { role: 'Senior AI Engineer', org: 'SL Info Sys', detail: 'Built agents.' },
        { role: 'BSc IT', org: 'UUM', kind: 'education' },
      ],
      skills: [],
      site,
    });
    expect(result.experience).toEqual([
      { role: 'Senior AI Engineer', org: 'SL Info Sys', detail: 'Built agents.', kind: 'work' },
      { role: 'BSc IT', org: 'UUM', detail: undefined, kind: 'education' },
    ]);
  });

  it('passes through skills and site unchanged', () => {
    const result = buildGeneratedContent({ projectFiles: [], experienceEntries: [], skills: ['Python', 'TypeScript'], site });
    expect(result.skills).toEqual(['Python', 'TypeScript']);
    expect(result.site).toEqual(site);
  });
});
