import { defineCollection, z } from 'astro:content';

const blog = defineCollection({
  type: 'content',
  schema: z.object({
    title: z.string(),
    description: z.string().optional(),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    tags: z.array(z.string()).default([]),
    heroImage: z.string().optional(),
    draft: z.boolean().default(false),
    // vault-side flag; sync script only copies files with published: true
    published: z.boolean().default(true),
    // synthesized during sync
    sourcePath: z.string().optional(),
  }),
});

export const collections = { blog };
