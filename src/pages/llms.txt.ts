import type { APIRoute } from 'astro';
import { projects } from '../lib/projects';
import { publishedPosts } from '../lib/publicPages.mjs';
import { getCollection } from 'astro:content';

export const prerender = true;

export const GET: APIRoute = async ({ site }) => {
  const base = site!.origin;
  const guides = (await getCollection('blog'))
    .filter(post => publishedPosts.includes(post.id) && post.data.pubDate <= new Date())
    .sort((a, b) => a.id.localeCompare(b.id));
  const sections = [
    '# FOVIQ Tools',
    '> Browser-based spreadsheet utilities and open-source developer tools. The developer tools run locally on the user’s machine.',
    '## Spreadsheet utilities',
    [
      `- [Spreadsheet Health Checker](${base}/spreadsheet-health-checker): Scan a spreadsheet for formula, data and structural issues.`,
      `- [Spreadsheet Diff Checker](${base}/diff): Compare spreadsheet versions cell by cell.`,
      `- [Lead CSV Cleaner](${base}/lead-csv-cleaner): Clean and deduplicate contact lists before import.`,
    ].join('\n'),
    '## Open-source developer tools',
    projects.map(p => `- [${p.name}](${base}/open-source/${p.slug}/): ${p.summary}`).join('\n'),
    '## Guides',
    guides.map(post => `- [${post.data.title}](${base}/blog/${post.id}): ${post.data.description}`).join('\n'),
    '## Optional',
    '- [PageRoost MCP](https://github.com/tamurtariq/pageroost-mcp): Standalone MIT adapter for Claude Code on Linux or WSL2. Editing and patch export require a PageRoost source build with M32 support.',
    '- [PageRoost workspace imports](https://github.com/tamurtariq/pageroost/blob/main/docs/m34.md) compares two project sizes in source builds.',
    '- [PageRoost concurrent returns](https://github.com/tamurtariq/pageroost/blob/main/docs/m35.md) compares four Python sessions using the direct API and MCP on WSL2.',
    '- [PageRoost MCP routing](https://github.com/tamurtariq/pageroost/blob/main/docs/m36.md) measures parked session requests, concurrent restores and process sharing within one trusted project.',
    '- [PageRoost Python read-ahead](https://github.com/tamurtariq/pageroost/blob/main/docs/m37.md) compares resume latency, first-test timing and major page faults on two WSL2 boots.',
    ...projects.filter(p => p.slug === 'pageroost').map(p =>
      `- [PageRoost ${p.version} developer preview](https://github.com/tamurtariq/pageroost/releases/tag/${p.version}): Ubuntu x86-64 installation, release checksums and KVM test results.`),
    projects.map(p => `- [${p.name} source](https://github.com/tamurtariq/${p.slug}): ${p.language} project on GitHub.`).join('\n'),
  ];
  return new Response(sections.join('\n\n') + '\n', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
