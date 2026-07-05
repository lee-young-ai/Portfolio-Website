import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, basename } from 'node:path';
import matter from 'gray-matter';
import { buildGeneratedContent, type BuildContentInput, type ExperienceEntryInput } from '../src/server/data/build-content.ts';

const PROJECTS_DIR = join(process.cwd(), 'src/content/projects');
const EXPERIENCE_FILE = join(process.cwd(), 'src/content/experience.json');
const OUTPUT_FILE = join(process.cwd(), 'src/server/data/content.generated.json');

async function main() {
  const projectFiles = readdirSync(PROJECTS_DIR)
    .filter((f) => f.endsWith('.md'))
    .map((filename) => {
      const raw = readFileSync(join(PROJECTS_DIR, filename), 'utf-8');
      const { data, content } = matter(raw);
      return { slug: basename(filename, '.md'), frontmatter: data, body: content };
    });

  const experienceRaw = JSON.parse(readFileSync(EXPERIENCE_FILE, 'utf-8')) as ExperienceEntryInput[];

  const { SITE } = (await import(new URL('../src/site.ts', import.meta.url).href)) as {
    SITE: { name: string; title: string; email: string; linkedin: string; tagline: string; skills: readonly string[] };
  };

  const input: BuildContentInput = {
    projectFiles,
    experienceEntries: experienceRaw,
    skills: [...SITE.skills],
    site: { name: SITE.name, title: SITE.title, email: SITE.email, linkedin: SITE.linkedin, tagline: SITE.tagline },
  };

  const generated = buildGeneratedContent(input);
  writeFileSync(OUTPUT_FILE, JSON.stringify(generated, null, 2));
  console.log(
    `Wrote ${OUTPUT_FILE} — ${generated.projects.length} projects, ${generated.experience.length} experience entries, ${generated.skills.length} skills.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
