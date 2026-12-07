import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { rehypeHeadingIds, unified } from '@astrojs/markdown-remark'
import { defineConfig } from 'astro/config'

const BASE = '/pantubemap'
const LIVE = 'https://gmod.org/pantubemap/'
const REPO = 'https://github.com/GMOD/pantubemap'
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

// A link whose text is the doc's own filename, as in "(urlparams.md)", reads
// on the site as that doc's title
function docTitle(link, file) {
  const [only] = link.children
  const target = link.url.replace(/[?#].*$/, '')
  const abs = file && path.resolve(path.dirname(file), target)
  const title =
    link.children.length === 1 &&
    (only.type === 'text' || only.type === 'inlineCode') &&
    only.value === path.basename(target) &&
    abs &&
    path.relative(repoRoot, abs).startsWith('docs/') &&
    fs.existsSync(abs)
      ? /^#\s+(.+)$/m.exec(fs.readFileSync(abs, 'utf8'))?.[1]
      : undefined
  return title ? [{ type: 'text', value: title }] : link.children
}

// A remark plugin, not a rehype one, because Astro turns a relative markdown
// image into an import of the file and emits a second, optimized copy of it.
function rewriteMarkdownUrls() {
  return (tree, file) => {
    const visit = node => {
      if (node.type === 'link') {
        node.children = docTitle(node, file.path)
      }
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

const mdNode = (type, hName, className, children, props = {}) => ({
  type,
  data: { hName, hProperties: { className: [className], ...props } },
  children,
})

// A card is itself a link, and a link inside a link ends the outer one, so a
// link in a card's text keeps only its text
function unlinked(nodes) {
  return nodes.flatMap(node =>
    node.type === 'link'
      ? unlinked(node.children)
      : node.children
        ? [{ ...node, children: unlinked(node.children) }]
        : [node],
  )
}

// A list whose every item is "[link](url): what it is" becomes a grid of cards
function linkListCards(list) {
  const items = list.children.map(item => {
    const [first] = item.children
    const [link, ...rest] = first?.type === 'paragraph' ? first.children : []
    const [lead] = rest
    return link?.type === 'link' &&
      lead?.type === 'text' &&
      /^:\s/.test(lead.value)
      ? {
          link,
          rest: [
            { ...lead, value: lead.value.replace(/^:\s+/, '') },
            ...rest.slice(1),
          ],
        }
      : undefined
  })
  return items.every(Boolean)
    ? mdNode(
        'cards',
        'div',
        'cards',
        items.map(({ link, rest }) =>
          mdNode(
            'card',
            'a',
            'card',
            [
              mdNode('cardTitle', 'span', 'card-title', link.children),
              mdNode('cardBody', 'span', 'card-body', unlinked(rest)),
            ],
            { href: link.url },
          ),
        ),
      )
    : list
}

const isLoneImage = node =>
  node?.type === 'paragraph' &&
  node.children.length === 1 &&
  node.children[0].type === 'image'

// The home page is the README: the page's own header replaces its title and
// demo link, its screenshots link to the demo with the paragraph under each as
// caption, the first beside the hero, and its lists of links read as cards
function readmeHome() {
  return (tree, file) => {
    if (path.relative(repoRoot, file.path ?? '') === 'README.md') {
      const demoUrl = `${BASE}/demo/`
      const isDemoLinks = n =>
        n.type === 'paragraph' &&
        n.children[0]?.type === 'strong' &&
        n.children[0].children[0]?.url === demoUrl
      const kept = tree.children.filter(
        n => !(n.type === 'heading' && n.depth === 1) && !isDemoLinks(n),
      )
      const lead = kept.findIndex(isLoneImage)
      tree.children = kept.flatMap((n, i) =>
        isLoneImage(n)
          ? [
              mdNode(
                'figure',
                'figure',
                'hero-figure',
                [
                  { type: 'link', url: demoUrl, children: n.children },
                  mdNode(
                    'figcaption',
                    'figcaption',
                    'hero-caption',
                    kept[i + 1]?.children ?? [],
                  ),
                ],
                i === lead ? { className: ['hero-figure', 'lead-figure'] } : {},
              ),
            ]
          : isLoneImage(kept[i - 1])
            ? []
            : [n.type === 'list' ? linkListCards(n) : n],
      )
    }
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
  site: 'https://gmod.org',
  base: BASE,
  trailingSlash: 'ignore',
  // The default minifier drops whitespace-only text between inline elements
  compressHTML: false,
  markdown: {
    processor: unified({
      remarkPlugins: [rewriteMarkdownUrls, readmeHome],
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
