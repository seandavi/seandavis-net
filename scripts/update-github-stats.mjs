#!/usr/bin/env node
// Refresh src/data/github-stats.json from the GitHub API.
//
//   npm run update:github-stats
//
// Every repository named in a project YAML's `repos:` list gets its current
// star count. The build only reads the JSON this writes; it never fetches, so
// the numbers change only when this is run and the result committed.
//
// Uses `gh api`, so it needs the GitHub CLI logged in (the public endpoint
// rate-limits anonymous callers to 60 requests an hour).
import { execFile } from 'node:child_process';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = new URL('..', import.meta.url).pathname;
const projectsDir = join(root, 'src/content/projects');
const outFile = join(root, 'src/data/github-stats.json');

// Project files keep `repos` as a one-line flow list (`repos: [owner/name, …]`).
// Anything else under a `repos:` key is rejected here, loudly, so a repo can't
// silently drop out of the stats.
async function repoNames() {
  const names = new Set();
  for (const file of await readdir(projectsDir)) {
    if (!file.endsWith('.yaml')) continue;
    const text = await readFile(join(projectsDir, file), 'utf8');
    const line = text.split('\n').find((l) => /^repos\s*:/.test(l));
    if (line === undefined) continue;
    const m = line.match(/^repos\s*:\s*\[(.*)\]\s*(#.*)?$/);
    if (!m) throw new Error(`${file}: write repos as a one-line list, repos: [owner/name, …]`);
    for (const raw of m[1].split(',')) {
      const name = raw.trim().replace(/^(['"])(.*)\1$/, '$2');
      if (name === '') continue;
      if (!/^[\w.-]+\/[\w.-]+$/.test(name)) throw new Error(`${file}: bad repo "${name}"`);
      names.add(name);
    }
  }
  return [...names].sort((a, b) => a.localeCompare(b));
}

const repos = {};
for (const repo of await repoNames()) {
  const { stdout } = await run('gh', ['api', `repos/${repo}`, '-q', '[.full_name, .stargazers_count, .archived, .private] | @json']);
  const [fullName, stars, archived, isPrivate] = JSON.parse(stdout);
  if (fullName.toLowerCase() !== repo.toLowerCase()) {
    throw new Error(`${repo} now resolves to ${fullName}; update the project YAML`);
  }
  // `gh` is authenticated, so it can see private repos. The directory is public.
  if (isPrivate) throw new Error(`${repo} is private; a listed project can't point at it`);
  repos[repo] = { stars, ...(archived ? { archived: true } : {}) };
  console.log(`${repo}: ${stars} stars${archived ? ' (archived)' : ''}`);
}

const fetched = new Date().toISOString().slice(0, 10);
await writeFile(outFile, JSON.stringify({ fetched, repos }, null, 2) + '\n');
console.log(`Wrote ${outFile}`);
