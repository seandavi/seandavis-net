import { getCollection, type CollectionEntry } from 'astro:content';
import biocStats from '../data/bioc-stats.json';
import githubStats from '../data/github-stats.json';
import { grants } from './cv';

export type Project = CollectionEntry<'projects'>;
export type Program = CollectionEntry<'programs'>;
export type Kind = Project['data']['kind'];

/** Singular label on an entry, plural label on the /projects filter. In filter order. */
export const KIND_LABELS: Record<Kind, { one: string; many: string }> = {
  package: { one: 'Package', many: 'Packages' },
  data: { one: 'Data resource', many: 'Data resources' },
  app: { one: 'Hosted app', many: 'Hosted apps' },
  infrastructure: { one: 'Infrastructure', many: 'Infrastructure' },
  tool: { one: 'Tool', many: 'Tools' },
  list: { one: 'Curated list', many: 'Curated lists' },
  writing: { one: 'Writing', many: 'Writing' },
  course: { one: 'Course', many: 'Courses' },
};

/** How Sean's part in a project reads in its meta line. */
export const ROLE_LABELS = {
  created: 'Creator',
  maintains: 'Maintainer',
  'co-maintains': 'Co-maintainer',
  contributed: 'Contributor',
} as const;

/** Badge text for any lifecycle other than `active`. */
export const LIFECYCLE_LABELS = {
  experimental: 'Experimental',
  'maintained-elsewhere': 'Maintained elsewhere',
  retired: 'Retired',
} as const;

/** Stars below this say nothing about use, so they are not shown. */
const MIN_STARS = 10;

/** Every live project, sorted by `order` then name. Offline entries are dropped. */
export async function liveProjects(): Promise<Project[]> {
  const all = await getCollection('projects', (p) => p.data.status === 'live');
  return all.sort(
    (a, b) => a.data.order - b.data.order || a.data.name.localeCompare(b.data.name),
  );
}

export interface ProgramBlock {
  slug: string;
  program: Program['data'];
  /** "U24 CA289073 (MPI)" for each of the program's grants still in the CV export. */
  support: { number: string; role: string; url: string | null }[];
  /** Live, non-retired projects, in order. */
  projects: Project[];
  featured: Project[];
  rest: Project[];
  /** `rest` split by kind, in KIND_LABELS order, for programs long enough to need it. */
  restByKind: { kind: Kind; projects: Project[] }[];
  /** Projects that belong to another program and are cross-listed here (`also`). */
  related: Project[];
}

/** A program with more rows than this gets kind subheadings on /projects. */
const SUBHEAD_OVER = 10;

/** GitHub URL of the project's canonical repo when the main link goes somewhere else. */
export function sourceUrl(p: Project['data']): string | undefined {
  const repo = p.repos[0];
  if (!repo) return undefined;
  const url = `https://github.com/${repo}`;
  return p.url.toLowerCase().startsWith(url.toLowerCase()) ? undefined : url;
}

/**
 * Programs in order, each with its projects. A project naming a program that
 * doesn't exist fails the build, as does a program with no projects.
 */
export async function programBlocks(projects: Project[]): Promise<ProgramBlock[]> {
  const programs = (await getCollection('programs')).sort((a, b) => a.data.order - b.data.order);
  const slugs = new Set(programs.map((p) => p.id));
  for (const p of projects) {
    for (const slug of [p.data.program, ...p.data.also]) {
      if (!slugs.has(slug)) {
        throw new Error(`Project "${p.id}" names program "${slug}", which has no file in src/content/programs`);
      }
    }
    if (p.data.also.includes(p.data.program)) {
      throw new Error(`Project "${p.id}" cross-lists its own program`);
    }
    if (p.data.featured && p.data.lifecycle !== 'active') {
      throw new Error(`Project "${p.id}" is featured but its lifecycle is ${p.data.lifecycle}`);
    }
  }
  return programs.map((entry) => {
    const mine = projects.filter(
      (p) => p.data.program === entry.id && p.data.lifecycle !== 'retired',
    );
    if (mine.length === 0) throw new Error(`Program "${entry.id}" has no live projects`);
    const rest = mine.filter((p) => !p.data.featured);
    const support = entry.data.grants.flatMap((number) => {
      const g = grants.find((x) => x.number === number);
      if (!g) return [];
      return [{ number, role: g.role === 'Co-Investigator' ? 'Co-I' : g.role, url: g.url }];
    });
    return {
      slug: entry.id,
      program: entry.data,
      support,
      projects: mine,
      featured: mine.filter((p) => p.data.featured),
      rest,
      restByKind:
        rest.length > SUBHEAD_OVER
          ? (Object.keys(KIND_LABELS) as Kind[])
              .map((kind) => ({ kind, projects: rest.filter((p) => p.data.kind === kind) }))
              .filter((g) => g.projects.length > 0)
          : [],
      related: projects.filter(
        (p) => p.data.also.includes(entry.id) && p.data.lifecycle !== 'retired',
      ),
    };
  });
}

/**
 * "314,396 downloads in 2025" from the committed Bioconductor stats, or
 * undefined for non-Bioconductor projects. A `bioc` package missing from the
 * JSON fails the build so a stale file can't silently drop a number.
 */
export function usage(p: Project['data']): string | undefined {
  if (!p.bioc) return undefined;
  const stats = (biocStats.packages as Record<string, { downloads: number }>)[p.bioc];
  if (!stats) {
    throw new Error(`No Bioconductor stats for ${p.bioc}; run npm run update:bioc-stats`);
  }
  return `${stats.downloads.toLocaleString('en-US')} downloads in ${biocStats.year}`;
}

/**
 * Stars of the project's canonical (first) repo from the committed GitHub
 * stats, or undefined when there is no repo or too few stars to mean anything.
 * A repo missing from the JSON fails the build, like a missing `bioc` package.
 */
export function stars(p: Project['data']): number | undefined {
  const repo = p.repos[0];
  if (!repo) return undefined;
  const stats = (githubStats.repos as Record<string, { stars: number }>)[repo];
  if (!stats) {
    throw new Error(`No GitHub stats for ${repo}; run npm run update:github-stats`);
  }
  return stats.stars >= MIN_STARS ? stats.stars : undefined;
}

/**
 * "314,396 downloads in 2025 · Bioconductor" or "3,789 stars · GitHub" — the
 * meta line under a name. Bioconductor usage replaces stars when both exist.
 */
export function metaLine(p: Project['data']): string[] {
  const bits: string[] = [];
  const used = usage(p);
  const starred = stars(p);
  if (used) bits.push(used);
  else if (starred !== undefined) bits.push(`${starred.toLocaleString('en-US')} stars`);
  bits.push(p.home);
  if (p.meta) bits.push(p.meta);
  return bits;
}
