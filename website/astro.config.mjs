import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { rehypeHeadingIds, unified } from '@astrojs/markdown-remark'
import { defineConfig } from 'astro/config'

const BASE = '/haplotubemap'
const LIVE = 'https://cmdcolin.github.io/haplotubemap/'
const REPO = 'https://github.com/cmdcolin/haplotubemap'
const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
)

// docs/images and docs/tubemap-cli-samples are synced into public/ by
// scripts/sync-assets.mjs, under the same names
const servedDirs = ['docs/images/', 'docs/tubemap-cli-samples/']

// The docs are written to read on GitHub: links between them are relative .md
// paths, figures are relative image paths and demo links are the live URL.
// Each becomes its route on this site, and any other repo path its GitHub page.
function siteUrl(url, file) {
  const match = /^([^?#]*)(.*)$/.exec(url)
  const [, target, suffix] = match ?? ['', url, '']
  if (url.startsWith(LIVE)) {
    return `${BASE}/${url.slice(LIVE.length)}`
  } else if (/^([a-z]+:|\/|#)/i.test(url) || !file || target === '') {
    return url
  } else {
    const rel = path
      .relative(repoRoot, path.resolve(path.dirname(file), target))
      .split(path.sep)
      .join('/')
    const doc = /^docs\/([^/]+)\.md$/.exec(rel)
    const served = servedDirs.find(dir => rel.startsWith(dir))
    const isDir = fs
      .statSync(path.join(repoRoot, rel), { throwIfNoEntry: false })
      ?.isDirectory()
    return rel === 'README.md'
      ? `${BASE}/${suffix}`
      : rel.startsWith('public/')
        ? `${BASE}/demo/${rel.slice('public/'.length)}${suffix}`
        : doc
          ? `${BASE}/${doc[1]}/${suffix}`
          : served && !isDir
            ? `${BASE}/${rel.slice('docs/'.length)}${suffix}`
            : `${REPO}/${isDir ? 'tree' : 'blob'}/main/${rel}${suffix}`
  }
}

// A remark plugin, not a rehype one, because Astro turns a relative markdown
// image into an import of the file and emits a second, optimized copy of it.
function rewriteMarkdownUrls() {
  return (tree, file) => {
    const visit = node => {
      if (
        node.type === 'image' ||
        node.type === 'link' ||
        node.type === 'definition'
      ) {
        node.url = siteUrl(node.url, file.path)
      } else if (node.type === 'html') {
        node.value = node.value.replace(
          /\b(href|src)="([^"]*)"/g,
          (_, key, url) => `${key}="${siteUrl(url, file.path)}"`,
        )
      }
      for (const child of node.children ?? []) {
        visit(child)
      }
    }
    visit(tree)
  }
}

// A hover-reveal '#' link on every h2–h4, drawn by CSS so the heading text the
// page contents list stays clean
function headingAnchors() {
  return tree => {
    const visit = node => {
      if (node.type === 'element' && /^h[2-4]$/.test(node.tagName)) {
        node.children.push({
          type: 'element',
          tagName: 'a',
          properties: {
            href: `#${node.properties.id}`,
            className: ['heading-anchor'],
            'aria-hidden': 'true',
            tabindex: '-1',
          },
          children: [],
        })
      }
      for (const child of node.children ?? []) {
        visit(child)
      }
    }
    visit(tree)
  }
}

export default defineConfig({
  site: 'https://cmdcolin.github.io',
  base: BASE,
  trailingSlash: 'ignore',
  // The default minifier drops whitespace-only text between inline elements
  compressHTML: false,
  markdown: {
    processor: unified({
      remarkPlugins: [rewriteMarkdownUrls],
      rehypePlugins: [rehypeHeadingIds, headingAnchors],
    }),
  },
  vite: {
    server: {
      fs: {
        allow: ['..'],
      },
    },
  },
})
