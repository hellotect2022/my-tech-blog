#!/usr/bin/env node
/**
 * sync-from-vault.mjs
 *
 * Copies markdown files from an Obsidian vault into src/content/blog/,
 * filtering by frontmatter `published: true`.
 *
 * - Converts Obsidian [[wikilinks]] to standard markdown [text](/blog/slug) links
 *   (only for pages that are also published; others are rendered as inert text)
 * - Copies referenced local images into public/assets/ and rewrites paths
 * - Cleans deleted files (removes previously synced pages no longer marked published)
 *
 * Config: edit VAULT_PATH + SOURCE_DIRS below, or set env VAULT_PATH.
 */
import { readdir, readFile, writeFile, mkdir, rm, stat, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, relative, resolve, extname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import matter from 'gray-matter';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');

// ── Config ────────────────────────────────────────────────────────────────────

/** Obsidian vault root. Override via env `VAULT_PATH`. */
const VAULT_PATH = process.env.VAULT_PATH || 'h:/내 드라이브/obsidian';

/** Vault-relative directories to scan for markdown files. */
const SOURCE_DIRS = [
  'tech/wiki',
  'projects/suda-chat/wiki',
  'projects/simulation/wiki',
];

/** Where synced .md files land (relative to repo root). */
const CONTENT_DEST = 'src/content/blog/synced';

/** Where copied images land (public/, so served at /assets/…). */
const ASSETS_DEST = 'public/assets/synced';

/**
 * Assets URL prefix (must reflect Astro `base`). Read from env or default.
 * User-page repo (`<username>.github.io`) uses `/`. Project pages use `/<repo>`.
 * Trailing slash is trimmed so path composition `${BASE}/blog/x` stays clean.
 */
const BASE = (process.env.BASE_URL || '/').replace(/\/+$/, '');

// ── Utilities ─────────────────────────────────────────────────────────────────

/** Walk a directory recursively, yielding absolute file paths. */
async function* walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else yield full;
  }
}

function slugify(input) {
  return input
    .toLowerCase()
    .trim()
    .replace(/\.md$/, '')
    .replace(/[^\p{L}\p{N}\s\-_]/gu, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-');
}

/** Build slug from file's basename (matches Astro's default). */
function slugFromFile(filePath) {
  return slugify(basename(filePath, '.md'));
}

/**
 * Resolve public-facing tags for a page.
 *
 * Order of preference:
 *   1. `blogTags: [github-pages, astro]`  ← explicit override (recommended for KB pages)
 *   2. `tags: [도구/github-pages, 분야/frontend]`  ← auto-strip the last hierarchy segment
 *
 * Rationale: vault tags are often hierarchical (`도구/…`, `분야/…`, `주제/…`) for
 * personal knowledge organization, but blog readers want flat, clean tags.
 * `blogTags` lets a page opt into a curated set; otherwise we take the last
 * segment (`도구/github-pages` → `github-pages`).
 */
function deriveBlogTags(fm) {
  if (Array.isArray(fm.blogTags) && fm.blogTags.length > 0) {
    return fm.blogTags.map(String);
  }
  const src = Array.isArray(fm.tags) ? fm.tags : [];
  const flat = src.map(t => {
    const parts = String(t).split('/');
    return parts[parts.length - 1].trim();
  }).filter(Boolean);
  // dedupe preserving order
  return [...new Set(flat)];
}

// ── Pass 1: discover published files ──────────────────────────────────────────

/**
 * @returns {Promise<Array<{ absPath: string, slug: string, data: object, content: string, vaultRel: string }>>}
 */
async function discoverPublished() {
  const results = [];
  for (const dir of SOURCE_DIRS) {
    const abs = join(VAULT_PATH, dir);
    if (!existsSync(abs)) {
      console.warn(`⚠ source dir missing, skipping: ${abs}`);
      continue;
    }
    for await (const file of walk(abs)) {
      if (extname(file) !== '.md') continue;
      const raw = await readFile(file, 'utf8');
      const parsed = matter(raw);
      if (parsed.data?.published !== true) continue;
      const vaultRel = relative(VAULT_PATH, file).replace(/\\/g, '/');
      results.push({
        absPath: file,
        slug: parsed.data.slug || slugFromFile(file),
        data: parsed.data,
        content: parsed.content,
        vaultRel,
      });
    }
  }
  return results;
}

// ── Wikilink conversion ───────────────────────────────────────────────────────

/**
 * Convert [[Page Name]] or [[Page Name|display]] to markdown links,
 * only when target is also in `publishedSlugs`. Otherwise, render as plain text.
 */
function convertWikilinks(content, publishedSlugs) {
  return content.replace(/\[\[([^\]]+)\]\]/g, (_, inner) => {
    const [target, display] = inner.split('|').map(s => s.trim());
    // Strip any relative path segments like ../../projects/... — take last segment
    const targetName = target.split('/').pop().replace(/#.*$/, '');
    const slug = slugify(targetName);
    const label = display || target.replace(/#/, ' §');
    if (publishedSlugs.has(slug)) {
      return `[${label}](${BASE}/blog/${slug})`;
    }
    return label; // inert
  });
}

// ── Image handling ────────────────────────────────────────────────────────────

/** Find image references in markdown and return unique local paths. */
function findImages(content) {
  const paths = new Set();
  const patterns = [
    /!\[[^\]]*\]\(([^)"\s]+)(?:\s+"[^"]*")?\)/g, // ![alt](path)
    /!\[\[([^\]|]+?)(?:\|[^\]]*)?\]\]/g,          // ![[path]]
  ];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(content)) !== null) {
      const p = m[1].trim();
      if (!p) continue;
      if (/^https?:\/\//i.test(p) || p.startsWith('data:')) continue;
      paths.add(p);
    }
  }
  return paths;
}

/** Resolve an image path against the current .md file's directory + vault root. */
function resolveImageCandidates(imgPath, mdAbsPath) {
  const candidates = [
    resolve(dirname(mdAbsPath), imgPath),
    resolve(VAULT_PATH, imgPath),
    resolve(VAULT_PATH, 'tech/assets', imgPath),
    resolve(VAULT_PATH, 'research/assets', imgPath),
  ];
  return candidates;
}

async function copyImage(imgPath, mdAbsPath, destRoot) {
  for (const cand of resolveImageCandidates(imgPath, mdAbsPath)) {
    if (existsSync(cand)) {
      const base = basename(cand);
      const dest = join(destRoot, base);
      await mkdir(dirname(dest), { recursive: true });
      await copyFile(cand, dest);
      return base;
    }
  }
  return null;
}

// ── Content rewriter ──────────────────────────────────────────────────────────

async function rewriteContent(content, mdAbsPath, publishedSlugs) {
  // 1) images: copy + rewrite paths
  const imgs = findImages(content);
  const imgMap = new Map();
  for (const p of imgs) {
    const copied = await copyImage(p, mdAbsPath, join(REPO_ROOT, ASSETS_DEST));
    if (copied) imgMap.set(p, `${BASE}/assets/synced/${copied}`);
  }

  let out = content;

  // ![[image.png]] → ![](url)
  out = out.replace(/!\[\[([^\]|]+?)(?:\|([^\]]*))?\]\]/g, (_full, path, alt = '') => {
    const url = imgMap.get(path.trim());
    if (!url) return ''; // drop unresolved image ref
    return `![${alt}](${url})`;
  });

  // ![alt](path) — rewrite path
  out = out.replace(/(!\[[^\]]*\]\()([^)"\s]+)(?:(\s+"[^"]*")?\))/g, (_m, prefix, path, title = '') => {
    const url = imgMap.get(path.trim()) || path;
    return `${prefix}${url}${title})`;
  });

  // 2) wikilinks
  out = convertWikilinks(out, publishedSlugs);

  return out;
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  console.log(`✎ Vault:    ${VAULT_PATH}`);
  console.log(`✎ Content:  ${CONTENT_DEST}`);
  console.log(`✎ Assets:   ${ASSETS_DEST}`);
  console.log('');

  if (!existsSync(VAULT_PATH)) {
    console.log(`⚠ Vault not found at ${VAULT_PATH} — skipping sync (this is OK in CI without vault access).`);
    return;
  }

  const items = await discoverPublished();
  console.log(`✎ Found ${items.length} published pages.`);

  const publishedSlugs = new Set(items.map(i => i.slug));

  // Clean previously synced files (only ones we now don't have)
  const contentDir = join(REPO_ROOT, CONTENT_DEST);
  await mkdir(contentDir, { recursive: true });
  const existing = (await readdir(contentDir)).filter(f => f.endsWith('.md'));
  const wanted = new Set(items.map(i => `${i.slug}.md`));
  let removed = 0;
  for (const f of existing) {
    if (!wanted.has(f)) {
      await rm(join(contentDir, f));
      removed++;
    }
  }
  if (removed) console.log(`✎ Removed ${removed} stale synced file(s).`);

  // Write current
  let written = 0;
  for (const item of items) {
    const dest = join(contentDir, `${item.slug}.md`);
    const body = await rewriteContent(item.content, item.absPath, publishedSlugs);

    // synthesize frontmatter suitable for Astro schema
    const fm = {
      title: item.data.title || item.slug,
      description: item.data.description,
      pubDate: item.data.pubDate || item.data.created || new Date().toISOString().slice(0, 10),
      updatedDate: item.data.updatedDate || item.data.updated,
      tags: deriveBlogTags(item.data),
      draft: item.data.draft === true,
      published: true,
      sourcePath: item.vaultRel,
    };
    // remove undefined
    for (const k of Object.keys(fm)) if (fm[k] === undefined) delete fm[k];

    const output = matter.stringify(body, fm);
    await writeFile(dest, output, 'utf8');
    written++;
    console.log(`  + ${item.slug}.md  ←  ${item.vaultRel}`);
  }

  console.log('');
  console.log(`✓ Synced ${written} page(s).`);
}

main().catch(err => {
  console.error('✗ Sync failed:', err);
  process.exit(1);
});
