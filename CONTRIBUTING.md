# Contributing to FOVIQ Tools

Start with [local setup](README.md#run-locally). Read [AGENTS.md](AGENTS.md) for the Astro workflow. The code and associated documentation are MIT licensed.

## A good first change

1. Pick a reproducible CSV edge case. Use fictional names, reserved example.com addresses and made-up identifiers.
2. Add a small regression test in tests and import the file from tests/report.test.ts. Keep the expected result independent of the implementation.
3. Keep spreadsheet contents in the browser. Document any row exclusions, ambiguous keys, formula protection, supported encodings and size limits. Verify failures clear stale exports.
4. Run `npm test` and `npm run build`. Check example and custom inputs on a narrow and a wide screen. Verify keyboard controls, download contents and dark theme.
5. Open a pull request with the problem, expected behavior, test evidence and limitations. Never attach customer files, account information or credentials.

## Guides and indexing

Use the existing page for a question it already answers. Add a worked example to a guide when it helps explain a different decision. For new guides, register the slug and related tool in src/lib/publicPages.mjs and add the Markdown file to src/content/blog. Verify the canonical link, RSS entry and generated sitemap. Use real publication dates. Run `node scripts/share-cards.mjs` only when updating preview artwork.

## Working with Cloudflare

Browser tools require no account. Local Workers storage is separate from hosted data. For account testing use disposable local data. For your own deployment, replace the Worker name, D1 database, KV IDs, preview binding, rate limit namespace, mail settings and site URLs with yours. Configure secrets through your own provider. Replace the public IndexNow verification file and Google verification token. Never deploy a fork to the production project.

Report suspected security issues using [SECURITY.md](SECURITY.md).
