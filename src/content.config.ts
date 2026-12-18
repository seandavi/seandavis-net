import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// Blog / notes. A post is `<slug>.md`, or `<slug>/index.md` with co-located
// images referenced relatively; both route to /blog/<slug>/. Visibility
// (drafts) and ordering live in src/lib/blog.ts.
// Posts dated on or after this day must declare AI use (see `aiAssistance`).
// Earlier posts are exempt so the backlog needn't be audited retroactively.
const AI_DISCLOSURE_FROM = new Date('2026-10-08T00:00:00Z');

const blog = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/blog' }),
  schema: z
    .object({
    title: z.string(),
    // Original publication (or draft) date.
    date: z.coerce.date(),
    description: z.string().optional(),
    // Drafts render only under `astro dev` and SHOW_DRAFTS=1 builds (PR previews).
    draft: z.boolean().default(false),
    // Old post kept for the record: listed under "Archive" with a dated-content note.
    archived: z.boolean().default(false),
    // Former URL paths (Hugo-era paths, or a pre-rename slug); each redirects to the post (src/pages/[...alias].astro).
    aliases: z.array(z.string()).default([]),
    // Disclosure rendered only as <meta name="ai-assistance">, never in the prose.
    // Required from AI_DISCLOSURE_FROM on (archived posts excepted): a sentence
    // describing the AI use, or the literal string "none" when there was none.
    aiAssistance: z.string().optional(),
  })
    .superRefine((post, ctx) => {
      if (!post.archived && post.date >= AI_DISCLOSURE_FROM && !post.aiAssistance?.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['aiAssistance'],
          message:
            'Posts dated 2026-10-08 or later must set aiAssistance: a short description of the AI use, or "none".',
        });
      }
    }),
});

// Programs — the handful of lines of work everything else hangs off. A program
// is the unit people ask about ("the Bioconductor work"); a project belongs to
// exactly one. The file name is the slug projects refer to and the anchor on
// /projects (`/projects#bioconductor`).
const programs = defineCollection({
  loader: glob({ pattern: '**/*.yaml', base: './src/content/programs' }),
  schema: z.object({
    name: z.string(),
    // One or two sentences, shown on the homepage and at the top of the program's section.
    summary: z.string(),
    // A further paragraph, shown only on /projects.
    description: z.string().optional(),
    // A standing role that is not a grant role: "Associate Director for…".
    role: z.string().optional(),
    // Grant numbers as they appear in src/data/cv/grants.json. The grant's
    // role and RePORTER link come from that file; a number that has dropped out
    // of it (the grant ended) is skipped, not an error.
    grants: z.array(z.string()).default([]),
    // A shelf is a grouping that isn't a line of work (the reference lists). It
    // renders like a program but isn't counted as one.
    shelf: z.boolean().default(false),
    // Lower sorts first, on the homepage and on /projects.
    order: z.number(),
  }),
});

// Projects — the single source of truth for the project directory. `/projects`
// renders every live entry under its program; the homepage names each program's
// `featured` entries, from the same data, so the two can't drift. Adding a
// project means adding one YAML file.
const projects = defineCollection({
  loader: glob({ pattern: '**/*.yaml', base: './src/content/projects' }),
  schema: z.object({
    name: z.string(),
    // Shown verbatim on /projects.
    description: z.string(),
    url: z.string().url(),
    // Call-to-action wording — "Docs" for documentation sites, "Open" for apps.
    linkLabel: z.string().default('Open'),
    // Where the thing actually lives: cancerdatasci.org, Bioconductor, GitHub…
    home: z.string(),
    // Optional qualifier rendered after the home badge.
    meta: z.string().optional(),
    // GitHub repositories behind the project, as owner/name. A project is what
    // a person would name (OmicIDX), which is often several repos. The first is
    // canonical: its star count (src/data/github-stats.json, refreshed by
    // `npm run update:github-stats`) is the one shown.
    repos: z.array(z.string().regex(/^[\w.-]+\/[\w.-]+$/)).default([]),
    // Bioconductor package name. Usage comes from src/data/bioc-stats.json,
    // refreshed by `npm run update:bioc-stats`; the build never fetches.
    bioc: z.string().optional(),
    // Sean's part in it, from public data: Bioconductor DESCRIPTION
    // Author/Maintainer, GitHub ownership and commit history, or the CV.
    // Omitted when the record doesn't settle it.
    role: z.enum(['created', 'maintains', 'co-maintains', 'contributed']).optional(),
    // Set only on hard evidence (Bioconductor deprecation/removal, an archived
    // repo, an explicit README statement), never inferred from inactivity.
    // `retired` entries render in their own group at the bottom of /projects.
    // `experimental` is for work that calls itself an experiment, a proof of
    // concept, or a reference implementation; it gets a badge and can't be featured.
    lifecycle: z
      .enum(['active', 'experimental', 'maintained-elsewhere', 'retired'])
      .default('active'),
    // Where the work continues, linked from the lifecycle badge.
    successor: z.object({ name: z.string(), url: z.string().url() }).optional(),
    // The paper to cite, with a DOI link.
    paper: z.object({ title: z.string(), url: z.string().url() }).optional(),
    // The one program this belongs to: a file name in src/content/programs.
    // Checked in src/lib/projects.ts, so a typo fails the build.
    program: z.string(),
    // Other programs to cross-list it under, as a plain row. bioc-mcp is
    // Bioconductor's, and it is also agent tooling. Use sparingly.
    also: z.array(z.string()).default([]),
    // What you get when you follow the link, independent of topic; /projects
    // filters on it. package: installed from a package repository (Bioconductor,
    // CRAN, PyPI). data: a dataset or database you query or download. app:
    // something hosted that you open in a browser. infrastructure: a service or
    // pipeline that other things run on. tool: software you run or adapt that
    // is none of the above (CLIs, extensions, agent skills). list: a curated
    // list. writing: a book or paper. course: a course or workshop materials.
    kind: z.enum(['package', 'data', 'app', 'infrastructure', 'tool', 'list', 'writing', 'course']),
    // Featured entries get the full two-column treatment on /projects and are
    // named under their program on the homepage. Keep it to a few per program.
    featured: z.boolean().default(false),
    // Lower sorts first within a program; ties fall back to name.
    order: z.number().default(100),
    // `offline` entries are kept for the record but rendered nowhere. Flip back
    // to `live` once the host is reachable again.
    status: z.enum(['live', 'offline']).default('live'),
  }),
});

export const collections = { blog, programs, projects };
