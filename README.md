# seandavis.net

Personal portfolio hub for Sean Davis — physician-scientist; open software, data, and AI tools
for biomedical research. This site is the **superset front door** for the whole body of work;
`cancerdatasci.org` is the operational home for the data-infrastructure subset and its apex
`301`-redirects here (to `/projects`). Replaces the dormant `seandavi.github.io` (Hugo/HugoBlox).

## Stack

- **Astro 7** (static output), deployed as a **Cloudflare Worker with static assets** via
  wrangler — same pattern as the talks site (domain `seandavis.net` registered 2026-07-22;
  live since 2026-07-24; CI deploys on push to `main`, PRs get a `workers.dev` preview).
- **Markdown pipeline pinned to `unified()`** via `@astrojs/markdown-remark`, *not* the default
  Rust "Sätteri" engine — because Sätteri does not run remark/rehype plugins and we need them.
- **Citations:** `rehype-citation` (Pandoc-style `[@key]`, BibTeX, APA CSL, auto-bibliography).
- **Math:** `remark-math` + `rehype-katex`.
- **Type:** Source Serif 4 (SIL OFL), self-hosted from `@fontsource-variable/source-serif-4`
  (variable `opsz` + `wght`, upright and italic, `font-display: swap`); the old system serif
  stack stays as fallback in `--serif`. Unicode-range subsets mean browsers fetch only Latin.
- **Analytics:** GA4 `G-KLLV1GCF4E`, `content_group: 'seandavis-net'`, hand-written gtag in
  `Base.astro` that loads only when the host is exactly `seandavis.net` (no previews/localhost).

Heavy academic documents (papers, books, crossref-numbered Quarto docs) stay in **Quarto**,
published standalone and *linked* — not reproduced here. Astro remains the default for notes;
Quarto is reserved for documents whose computation, cross-references, or multi-format output justify
its additional build environment. See [Publishing architecture](docs/publishing.md) for the boundary,
a possible computational-note pipeline, and the decision rules.

## Commands

```
npm install       # install dependencies (first run)
npm run dev        # local dev server
npm run build      # static build -> dist/
npm run preview    # preview the build
npm run update:bioc-stats  # refresh src/data/bioc-stats.json (last complete year); commit it
npm run update:github-stats  # refresh src/data/github-stats.json (needs `gh` logged in); commit it
```

## Structure

```
src/
  pages/
    index.astro          # the portfolio hub (one page)
    projects.astro       # the full project directory (cancerdatasci.org apex 301s here)
    publications.astro   # selected publications + current funding (from src/data/cv/)
    404.astro            # not-found page (wrangler serves the built 404.html)
    blog/index.astro     # notes listing
    blog/[...slug].astro # note rendering (citations + math work here)
  content/
    blog/                # markdown posts (agent-drafted posts drop in here)
    programs/            # one YAML file per program (Bioconductor, CFDE, …); projects hang off these
    projects/            # one YAML file per project — source of truth for / and /projects
    references.bib       # bibliography for citations
  content.config.ts      # blog, programs and projects collection schemas
  data/bioc-stats.json   # generated Bioconductor download stats (npm run update:bioc-stats)
  data/github-stats.json # generated GitHub star counts (npm run update:github-stats)
  data/cv/               # CV exports (meta, publications, grants); written by `just publish-site`
  lib/projects.ts        # programs with their projects, kind labels, and the meta line
  lib/blog.ts            # which posts are built/listed (drafts), newest first
  lib/cv.ts              # reads src/data/cv/ for /publications, the funding line, and CV dates
  layouts/Base.astro
  styles/global.css      # design tokens + styles
public/
  favicon.svg
  files/CV.pdf           # hosted CV, written by `just publish-site` in the curriculumvitae repo
scripts/
  update-bioc-stats.mjs  # writes src/data/bioc-stats.json from bioconductor.org stats files
  update-github-stats.mjs # writes src/data/github-stats.json via `gh api` for every repo in a project's `repos`
worker.js                # www → apex 301, cancerdatasci.org → /projects 301; serves dist/ otherwise
wrangler.jsonc           # Cloudflare Workers deploy config (see DEPLOY.md)
```

## Content model

- **Talks:** live entirely at [talks.seandavis.net](https://talks.seandavis.net) (the sibling
  talks Worker); this site just links there. The old native listing (`src/data/talks.json` +
  `/talks` page) was removed 2026-07-24 — it pointed at stale `seandavi.github.io/talks/` URLs.
- **Blog / notes:** `src/content/blog/<slug>.md`, or `<slug>/index.md` with co-located images
  referenced relatively; both publish at `/blog/<slug>/`.
  Slugs are lowercase kebab-case, short and descriptive, with no date prefix: the date lives in
  frontmatter and can move while a post is a draft, but a URL shouldn't. Posts migrated from the old
  Hugo blog keep their original (sometimes dated) slugs so their URLs survive; don't rename them. Frontmatter: `title`, `date` (original
  publication date), optional `description`, and:
  - `draft` (default `false`): drafts render under `npm run dev` and in PR previews (built with
    `SHOW_DRAFTS=1`) with a banner and `noindex`; production builds give them no URL.
  - `archived` (default `false`): listed under "Archive" with a "written in <year>" note.
  - Dollar signs: `remark-math` treats `$…$` as inline math, so write currency as `\$5,000`
    (also in image alt text). Code spans and fenced code are unaffected.
  - `aliases` (default `[]`): old URL paths (the former Hugo paths, or a slug before a rename). Each becomes a static redirect page to the post; duplicates fail the build.
  - `aiAssistance`: rendered only as `<meta name="ai-assistance">`, never in the prose. **Required**
    on non-archived posts dated 2026-10-08 or later: a sentence describing the AI use, or `none`.
    The build fails without it. Older posts may omit it.

  Citations and math render natively; `rendering-citations-in-astro.md` is the (draft) rendering
  fixture. Fenced code is highlighted by Shiki.
- **Programs:** one YAML file per program in `src/content/programs/` (`bioconductor`, `open-data`,
  `microbiome`, `cfde`, `agents`, `teaching`, `cancer-center`, `lists`). A program is the
  unit people ask about ("the Bioconductor work"). It has a `name`, a `summary` (homepage and
  `/projects`), an optional `description` (`/projects` only), an optional standing `role`, an
  `order`, an optional `shelf: true` (a grouping that isn't a line of work, like the reference
  lists: shown, not counted as a program), and `grants`: grant numbers that are looked up in `src/data/cv/grants.json` for the
  role and RePORTER link. A grant that has dropped out of the CV export is skipped silently.
- **Projects:** one YAML file per project in `src/content/projects/`. A project is what a person
  would name (OmicIDX), not a repository; `repos` lists the repositories behind it. Every project
  has exactly one `program` and one `kind` (`package | data | app | infrastructure | tool | list |
  writing | course`). `/projects` renders every entry under its program, `featured` ones in full
  and the rest as compact rows, with a filter on `kind`. The homepage lists the programs and names
  each one's `featured` projects from the *same* collection, so the two can't drift.
  `status: offline` keeps an entry on record without rendering it anywhere. Adding a project is
  one new file; no page edits. Only public work is listed.
  - `kind` is what you get when you follow the link: `package` (installed from Bioconductor, CRAN
    or PyPI), `data` (a dataset or database), `app` (hosted, opened in a browser),
    `infrastructure` (a service or pipeline other things run on), `tool` (other software you run
    or adapt), `list`, `writing` (a book or paper), `course`.
  - `also: [program, …]` cross-lists a project as a row under other programs ("Also relevant,
    from other programs"). It still counts once, under its own program.
  - A program with more than ten non-featured projects gets kind subheadings on `/projects`.
  - The `/projects` kind filter is a radio group; the choice is kept in `?kind=<kind>`, so
    `/projects/?kind=package` is a link you can share. Without JavaScript everything shows.

  Optional fields, all from public data:
  - `repos: [owner/name, …]`: the first is canonical, and its star count from
    `src/data/github-stats.json` shows in the meta line when it is 10 or more and there are no
    Bioconductor download stats. `npm run update:github-stats` rewrites the JSON for every repo
    named in any project; commit the result. The build fails if a repo is missing from it.
  - `bioc: <Package>`: Bioconductor package name. The meta line shows its downloads for the year
    in `src/data/bioc-stats.json` in place of stars. `npm run update:bioc-stats` (optionally
    `-- <year>`, default the last complete calendar year) fetches
    `bioconductor.org/packages/stats/{bioc,data-experiment}/<pkg>/<pkg>_<year>_stats.tab` for
    every `bioc` entry and rewrites the JSON; commit the result. The build only reads it and fails
    if a `bioc` package is missing from it.
  - `role`: `created | maintains | co-maintains | contributed`, from the package's DESCRIPTION
    Author/Maintainer, GitHub ownership and commit history, or the CV. Leave it out when the
    record doesn't settle it. Shown on `/projects` as Creator / Maintainer / Co-maintainer /
    Contributor.
  - `lifecycle`: `active` (default) `| experimental | maintained-elsewhere | retired`, plus optional
    `successor: { name, url }`. Set only on hard evidence: Bioconductor deprecation or removal, an
    archived repo, or an explicit README statement; never from inactivity. `experimental` is for
    work whose own repo calls it an experiment, a proof of concept, or a reference
    implementation; it can't be `featured`. Non-active entries get
    a badge on `/projects`; `retired` ones move to a "Retired" group at the bottom and drop out of
    their program.
  - `paper: { title, url }`: the paper to cite (DOI link), from the package CITATION or the CV.
    Rendered as a "Paper" link on `/projects`.
- **CV, publications, funding:** generated from Sean's private `curriculumvitae` repo so the CV
  and the site can't drift. To update them, edit the CV data there, then run
  `just publish-site SITE=../seandavis-net` from that repo and commit the results here. It builds
  the CV PDF, copies it to `public/files/CV.pdf`, and writes `src/data/cv/meta.json` (the CV
  build date shown on the CV links), `publications.json` (selected publications and Google
  Scholar totals), and `grants.json` (current grants only, linked to NIH RePORTER). The export is
  limited to what the public CV PDF already prints: no dollar amounts, no pending or completed
  grants, no other-support data. Don't edit these files by hand.

## Writing

- **Backlog:** post topics are GitHub issues labelled
  [`post-idea`](https://github.com/seandavi/seandavis-net/issues?q=is%3Aopen+label%3Apost-idea);
  add one with the "Post idea" issue form.
- **Process:** the `blog-post` skill (`.claude/skills/blog-post/SKILL.md`) walks a topic from
  backlog through brief, outline, draft PR (`post/<slug>`), voice pass, review, and publish.
- **Voice:** `docs/voice.md` is the style guide every draft is checked against.

## TODO before / at launch

- ~~Register the domain~~ **Done 2026-07-22: registered `seandavis.net`** — note the final S:
  `seandavi` stays the username/handle; `seandavis` is the personal identity the site represents.
- ~~Wire the Worker-with-assets deploy~~ **Done 2026-07-24** (wrangler; see DEPLOY.md).
- ~~`cancerdatasci.org` apex 301~~ **Deployed 2026-08-18** (apex + www attached to this Worker,
  redirecting to `/projects`; verified 301 → `https://seandavis.net/projects/` 2026-10-02).
- ~~Retire `seandavi.github.io`~~ **Done 2026-10-13** ([seandavi.github.io#5](https://github.com/seandavi/seandavi.github.io/pull/5)):
  `master` is now one meta-refresh + canonical stub per URL in the old sitemap (posts → their
  `/blog/` URLs, talks → `talks.seandavis.net`, publications/projects → their pages, the rest →
  home) and a `404.html` that forwards `/files/*`. Not ported, by choice: `/docs/*` pages and the
  2017–2021 talk pages. The old RSS (`/index.xml`) can't be redirected on Pages. The Hugo build
  is in that repo's git history; the `source` branch is untouched.
- ~~Self-host a display serif~~ **Done 2026-10-03:** Source Serif 4 via `@fontsource-variable/source-serif-4`.
- **ORCID publications sync:** build-time fetch of `pub.orcid.org/v3.0/0000-0002-8991-6458/works`
  → generated publications page (keeps pubs current without hand-editing).
- ~~Consider moving the talks site~~ **Done 2026-07-22: talks live at `talks.seandavis.net`**
  (Cloudflare Pages; talk sources committed upstream).

Decision record and rationale: vault note `notes/seandavi-net-personal-hub.md`.
