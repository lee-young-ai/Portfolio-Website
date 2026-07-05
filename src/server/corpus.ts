import type { GeneratedContent } from './data/build-content';

export interface CorpusChunk {
  id: string;
  text: string;
  source: string;
}

export function buildCorpusChunks(content: GeneratedContent): CorpusChunk[] {
  const projectChunks: CorpusChunk[] = content.projects.map((p) => ({
    id: `project:${p.slug}`,
    text: `${p.title} — ${p.tagline}. ${p.summary}${p.metric ? ` Result: ${p.metric}.` : ''}\n${p.body}`,
    source: p.title,
  }));

  const experienceChunks: CorpusChunk[] = content.experience.map((e, i) => ({
    id: `experience:${i}`,
    text: `${e.role} at ${e.org}.${e.detail ? ` ${e.detail}` : ''}`,
    source: `${e.role} (${e.org})`,
  }));

  const aboutChunk: CorpusChunk = {
    id: 'about:skills',
    text: `${content.site.name}, ${content.site.title}. ${content.site.tagline} Skills: ${content.skills.join(', ')}.`,
    source: 'About & Skills',
  };

  return [...projectChunks, ...experienceChunks, aboutChunk];
}
