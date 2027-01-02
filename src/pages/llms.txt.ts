import type { APIRoute } from 'astro';
import { utilities } from '../lib/catalog';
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
    utilities.map(t => `- [${t.name}](${base}${t.path}): ${t.description}`).join('\n'),
    '## Open-source developer tools',
    projects.map(p => `- [${p.name}](${base}/open-source/${p.slug}/): ${p.summary}`).join('\n'),
    '## Guides',
    `- [CSV examples and expected results](${base}/csv-examples): Eleven reproducible tests for templates, picklist options, foreign keys, ID remapping, updates, rollback plans, import checks, joins, mapping, duplicate merging and list subtraction.`,
    `- [Guide feed](${base}/feed.xml): RSS updates.`,
    '- [FOVIQ Tools source](https://github.com/tamurtariq/spreadsheet-health-checker): Source, tests and local setup.',
    guides.map(post => `- [${post.data.title}](${base}/blog/${post.id}): ${post.data.description}`).join('\n'),
    '## Optional',
    `- [Tool catalog](${base}/tools.jsonl): One public tool per JSON line.`,
    '- [PageRoost on WSL2](https://tools.foviq.com/open-source/pageroost/wsl2/) covers Ubuntu host checks, KVM, systemd and troubleshooting transient unit reuse.',
    '- [Claude Code with PageRoost](https://github.com/tamurtariq/pageroost/blob/main/docs/wiki/Claude-Code-and-MCP.md) demonstrates checkpoint, reconnect and patch export.',
    '- [PageRoost developer handbook](https://github.com/tamurtariq/pageroost/blob/main/docs/README.md) covers agent sessions, runtime profiles and recovery.',
    '- [PageRoost first build](https://github.com/tamurtariq/pageroost/blob/v0.2.0/docs/install.md#first-build) walks through the bundled vector test on Ubuntu with KVM.',
    '- [PageRoost MCP](https://github.com/tamurtariq/pageroost-mcp): Standalone MIT adapter for Claude Code on Linux or WSL2. PageRoost v0.2.0 includes workspace editing and patch or artifact export.',
    '- [PageRoost workspace imports](https://github.com/tamurtariq/pageroost/blob/main/docs/m34.md) compares two project sizes in source builds.',
    '- [PageRoost concurrent returns](https://github.com/tamurtariq/pageroost/blob/main/docs/m35.md) compares four Python sessions using the direct API and MCP on WSL2.',
    '- [PageRoost MCP routing](https://github.com/tamurtariq/pageroost/blob/main/docs/m36.md) measures parked session requests, concurrent restores and process sharing within one trusted project.',
    '- [PageRoost Python read-ahead](https://github.com/tamurtariq/pageroost/blob/main/docs/m37.md) compares resume latency, first-test timing and major page faults on two WSL2 boots.',
    '- [PageRoost adaptive prefetch](https://github.com/tamurtariq/pageroost/blob/main/docs/m38.md) reduced host major faults and observed resume p99 on WSL2. First-test p99 remained near 3.8 seconds.',
    '- [PageRoost guest CPU and page faults](https://github.com/tamurtariq/pageroost/blob/main/docs/m39.md) reports Python first-test timings on two WSL2 boots. The effect of CPU placement remains inconclusive.',
    '- [Mixed workload study](https://github.com/tamurtariq/pageroost/blob/main/docs/m40.md) compares CPU placement across four WSL2 boots.',
    '- [PageRoost defaults](https://github.com/tamurtariq/pageroost/blob/main/docs/m41.md) explains warm sessions, optional checkpointing and why CPU placement is off.',
    ...projects.filter(p => p.slug === 'pageroost').map(p =>
      `- [PageRoost ${p.version} developer preview](https://github.com/tamurtariq/pageroost/releases/tag/${p.version}): Ubuntu x86-64 installation, release checksums and KVM test results.`),
    projects.map(p => `- [${p.name} source](https://github.com/tamurtariq/${p.slug}): ${p.language} project on GitHub.`).join('\n'),
  ];
  return new Response(sections.join('\n\n') + '\n', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
