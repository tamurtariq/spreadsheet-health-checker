// Only approved posts enter the content collection or sitemap.
export const publishedPosts = ['comparing-spreadsheet-versions', 'data-quality-checks', 'excel-formula-errors'];

// Preserve the public links already used by the tools, guides and project listings.
export function canonicalPath(path) {
  const base = path.replace(/\/+$/, '');
  return base.startsWith('/open-source/') ? base + '/' : base || '/';
}
