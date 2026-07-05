export interface GeneratedProject {
  slug: string;
  title: string;
  tagline: string;
  summary: string;
  metric?: string;
  body: string;
}

export interface GeneratedExperience {
  role: string;
  org: string;
  detail?: string;
  kind: 'work' | 'education';
}

export interface GeneratedSite {
  name: string;
  title: string;
  email: string;
  linkedin: string;
  tagline: string;
}

export interface GeneratedContent {
  projects: GeneratedProject[];
  experience: GeneratedExperience[];
  skills: string[];
  site: GeneratedSite;
}

export function stripMarkdown(md: string): string {
  return md
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/`(.+?)`/g, '$1')
    .replace(/\[(.+?)\]\((.+?)\)/g, '$1')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

export interface ProjectFileInput {
  slug: string;
  frontmatter: Record<string, unknown>;
  body: string;
}

export interface ExperienceEntryInput {
  role: string;
  org: string;
  detail?: string;
  kind?: string;
}

export interface BuildContentInput {
  projectFiles: ProjectFileInput[];
  experienceEntries: ExperienceEntryInput[];
  skills: string[];
  site: GeneratedSite;
}

export function buildGeneratedContent(input: BuildContentInput): GeneratedContent {
  const projects: GeneratedProject[] = input.projectFiles.map((f) => ({
    slug: f.slug,
    title: String(f.frontmatter.title ?? ''),
    tagline: String(f.frontmatter.tagline ?? ''),
    summary: String(f.frontmatter.summary ?? ''),
    metric: typeof f.frontmatter.metric === 'string' ? f.frontmatter.metric : undefined,
    body: stripMarkdown(f.body),
  }));

  const experience: GeneratedExperience[] = input.experienceEntries.map((e) => ({
    role: e.role,
    org: e.org,
    detail: e.detail,
    kind: e.kind === 'education' ? 'education' : 'work',
  }));

  return { projects, experience, skills: input.skills, site: input.site };
}
