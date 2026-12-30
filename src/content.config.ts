import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';
import { publishedPosts } from './lib/publicPages.mjs';

const blog = defineCollection({
  loader: glob({ pattern: publishedPosts.map(slug => slug + '.md'), base: './src/content/blog' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    heroImage: z.string().optional(),
    tags: z.array(z.string()).default([]),
    author: z.string().default('Spreadsheet Health Checker Team'),
  }),
});

export const collections = { blog };
