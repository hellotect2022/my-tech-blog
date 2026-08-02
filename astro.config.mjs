// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';

import rehypeSlug from 'rehype-slug';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import rehypeExternalLinks from 'rehype-external-links';
import remarkWikiLink from 'remark-wiki-link';

const SITE = 'https://hellotect2022.github.io';
const BASE = '/my-tech-blog';

export default defineConfig({
  site: SITE,
  base: BASE,
  trailingSlash: 'ignore',

  integrations: [mdx(), sitemap()],

  markdown: {
    shikiConfig: {
      themes: {
        light: 'catppuccin-latte',
        dark: 'poimandres',
      },
      wrap: true,
    },
    remarkPlugins: [
      [
        remarkWikiLink,
        {
          pageResolver: (name) => [name.replace(/\s+/g, '-').toLowerCase()],
          hrefTemplate: (permalink) => `${BASE}/blog/${permalink}`,
          aliasDivider: '|',
        },
      ],
    ],
    rehypePlugins: [
      rehypeSlug,
      [
        rehypeAutolinkHeadings,
        {
          behavior: 'append',
          properties: { className: ['anchor-link'], ariaLabel: 'Anchor' },
          content: {
            type: 'element',
            tagName: 'span',
            properties: { className: ['anchor-icon'] },
            children: [{ type: 'text', value: '#' }],
          },
        },
      ],
      [
        rehypeExternalLinks,
        { target: '_blank', rel: ['nofollow', 'noopener', 'noreferrer'] },
      ],
    ],
  },

  vite: {
    ssr: { noExternal: ['@fontsource-variable/*'] },
  },
});
