import { describe, it, expect } from 'vitest';
import { executeTool } from './tools';
import type { GeneratedContent } from './data/build-content';

const content: GeneratedContent = {
  projects: [{ slug: 'finance-ai-agent', title: 'Finance Agent', tagline: 'Agentic AI', summary: 'Reads docs.', metric: '+20%', body: 'Body.' }],
  experience: [{ role: 'Senior AI Engineer', org: 'SL Info Sys', detail: 'Built agents.', kind: 'work' }],
  skills: ['Python', 'TypeScript'],
  site: { name: 'Lee Young', title: 'AI & Automation Engineer', email: 'lee_young@live.com', linkedin: 'https://linkedin.com/in/lee', tagline: 'Builds agents.' },
};

describe('executeTool', () => {
  it('get_project returns the matching project by slug', () => {
    const result = executeTool('get_project', { slug: 'finance-ai-agent' }, content);
    expect(result).toEqual(content.projects[0]);
  });

  it('get_project returns an error object for an unknown slug', () => {
    const result = executeTool('get_project', { slug: 'nope' }, content);
    expect(result).toEqual({ error: 'No project found for slug "nope"' });
  });

  it('list_skills returns the skills array', () => {
    expect(executeTool('list_skills', {}, content)).toEqual({ skills: ['Python', 'TypeScript'] });
  });

  it('get_experience returns the experience array', () => {
    expect(executeTool('get_experience', {}, content)).toEqual({ experience: content.experience });
  });

  it('get_contact returns email and linkedin only', () => {
    expect(executeTool('get_contact', {}, content)).toEqual({ email: 'lee_young@live.com', linkedin: 'https://linkedin.com/in/lee' });
  });

  it('returns an error object for an unknown tool name', () => {
    expect(executeTool('delete_everything', {}, content)).toEqual({ error: 'Unknown tool "delete_everything"' });
  });
});
