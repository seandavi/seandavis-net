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

async function repoNames() {
  const names = new Set();
  for (const file of await readdir(projectsDir)) {
    if (!file.endsWith('.yaml')) continue;
    const text = await readFile(join(projectsDir, file), 'utf8');
    const m = text.match(/^repos:\s*\[(.*)\]\s*$/m);
    if (!m) continue;
    for (const name of m[1].split(',')) names.add(name.trim());
  }
  return [...names].sort((a, b) => a.localeCompare(b));
}

const repos = {};
for (const repo of await repoNames()) {
  const { stdout } = await run('gh', ['api', `repos/${repo}`, '-q', '[.full_name, .stargazers_count, .archived] | @json']);
  const [fullName, stars, archived] = JSON.parse(stdout);
  if (fullName.toLowerCase() !== repo.toLowerCase()) {
    throw new Error(`${repo} now resolves to ${fullName}; update the project YAML`);
  }
  repos[repo] = { stars, ...(archived ? { archived: true } : {}) };
  console.log(`${repo}: ${stars} stars${archived ? ' (archived)' : ''}`);
}

const fetched = new Date().toISOString().slice(0, 10);
await writeFile(outFile, JSON.stringify({ fetched, repos }, null, 2) + '\n');
console.log(`Wrote ${outFile}`);
