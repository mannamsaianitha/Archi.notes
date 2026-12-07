import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// One folder per course: src/content/courses/<course>/<lesson-slug>.md
// Chapter + order come from that course's outline.json (matched by slug).
const lessons = defineCollection({
  loader: glob({ pattern: '*/*.{md,mdx}', base: './src/content/courses' }),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    readTime: z.number().default(8),
    level: z.string().default('Beginner friendly'),
    tags: z.array(z.string()).default([]),
  }),
});

export const collections = { lessons };
