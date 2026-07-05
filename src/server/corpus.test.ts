import { describe, it, expect } from 'vitest';
import { buildCorpusChunks } from './corpus';
import type { GeneratedContent } from './data/build-content';

const content: GeneratedContent = {
  projects: [
    { slug: 'finance-ai-agent', title: 'Finance Agent', tagline: 'Agentic AI', summary: 'Reads docs.', metric: '+20%', body: 'Detailed body text.' },
  ],
  experience: [{ role: 'Senior AI Engineer', org: 'SL Info Sys', detail: 'Built agents.', kind: 'work' }],
  skills: ['Python', 'TypeScript'],
  site: { name: 'Lee Young', title: 'AI & Automation Engineer', email: 'lee_young@live.com', linkedin: 'https://linkedin.com/in/lee', tagline: 'Builds agents.' },
};

describe('buildCorpusChunks', () => {
  it('produces one deterministic-ID chunk per project including title, tagline, summary, metric, and body', () => {
    const chunks = buildCorpusChunks(content);
    const projectChunk = chunks.find((c) => c.id === 'project:finance-ai-agent');
    expect(projectChunk).toBeDefined();
    expect(projectChunk!.text).toContain('Finance Agent');
    expect(projectChunk!.text).toContain('Agentic AI');
    expect(projectChunk!.text).toContain('Reads docs.');
    expect(projectChunk!.text).toContain('+20%');
    expect(projectChunk!.text).toContain('Detailed body text.');
    expect(projectChunk!.source).toBe('Finance Agent');
  });

  it('produces one chunk per experience entry', () => {
    const chunks = buildCorpusChunks(content);
    const expChunk = chunks.find((c) => c.id === 'experience:0');
    expect(expChunk).toBeDefined();
    expect(expChunk!.text).toContain('Senior AI Engineer');
    expect(expChunk!.text).toContain('SL Info Sys');
    expect(expChunk!.text).toContain('Built agents.');
    expect(expChunk!.source).toBe('Senior AI Engineer (SL Info Sys)');
  });

  it('produces exactly one about/skills chunk mentioning name, tagline, and all skills', () => {
    const chunks = buildCorpusChunks(content);
    const aboutChunks = chunks.filter((c) => c.id === 'about:skills');
    expect(aboutChunks).toHaveLength(1);
    expect(aboutChunks[0].text).toContain('Lee Young');
    expect(aboutChunks[0].text).toContain('Builds agents.');
    expect(aboutChunks[0].text).toContain('Python');
    expect(aboutChunks[0].text).toContain('TypeScript');
  });

  it('total chunk count equals projects + experience + 1', () => {
    const chunks = buildCorpusChunks(content);
    expect(chunks).toHaveLength(content.projects.length + content.experience.length + 1);
  });
});
