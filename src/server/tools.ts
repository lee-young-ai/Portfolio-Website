import type { GeneratedContent } from './data/build-content';

export function executeTool(name: string, args: Record<string, unknown>, content: GeneratedContent): unknown {
  switch (name) {
    case 'get_project': {
      const slug = typeof args.slug === 'string' ? args.slug : '';
      const project = content.projects.find((p) => p.slug === slug);
      return project ?? { error: `No project found for slug "${slug}"` };
    }
    case 'list_skills':
      return { skills: content.skills };
    case 'get_experience':
      return { experience: content.experience };
    case 'get_contact':
      return { email: content.site.email, linkedin: content.site.linkedin };
    default:
      return { error: `Unknown tool "${name}"` };
  }
}
