const base = import.meta.env.BASE_URL

export const repo = 'https://github.com/GMOD/pantubemap'

export interface SiteLink {
  label: string
  href: string
}

export interface DocPage extends SiteLink {
  slug: string
  body: string
  source: string
  group: DocGroup
}

export const docGroups = ['Guide', 'Reference'] as const
type DocGroup = (typeof docGroups)[number]

export const demo: SiteLink = {
  label: 'Open the demo',
  href: `${base}/demo/`,
}

function doc(
  group: DocGroup,
  slug: string,
  label: string,
  body: string,
): DocPage {
  return {
    group,
    slug,
    label,
    body,
    source: `docs/${slug}.md`,
    href: `${base}/${slug}/`,
  }
}

export const docs = [
  doc(
    'Guide',
    'gallery',
    'Gallery',
    'The figures on the home page, each described',
  ),
  doc(
    'Guide',
    'data',
    'Loading your own data',
    'The three ways to load a graph',
  ),
  doc(
    'Guide',
    'views',
    'Visualization features',
    'Reading a tube map, facets, folding and genes',
  ),
  doc(
    'Guide',
    'amylase',
    'The amylase genes',
    'Haplotypes that differ by 94 kb steps, one at a time',
  ),
  doc(
    'Guide',
    'toxo-mt',
    'The Toxoplasma mitochondrial genome',
    'Decoding a genome broken into 21 sequence blocks',
  ),
  doc(
    'Reference',
    'urlparams',
    'URL parameters',
    'The view state a link holds',
  ),
  doc(
    'Reference',
    'schema',
    'Schema reference',
    'Every key of the view spec, a track and config.json',
  ),
  doc(
    'Reference',
    'headless-rendering',
    'Headless rendering',
    'Drawing a view from the command line',
  ),
  doc(
    'Reference',
    'differences-from-upstream',
    'Differences from upstream',
    'What the fork changes from sequenceTubeMap',
  ),
]
