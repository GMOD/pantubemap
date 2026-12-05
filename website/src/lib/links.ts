const base = import.meta.env.BASE_URL

export interface SiteLink {
  label: string
  href: string
}

export interface DocPage extends SiteLink {
  slug: string
  body: string
  source: string
}

export const demo: SiteLink = {
  label: 'Demo',
  href: `${base}/demo/`,
}

function doc(slug: string, label: string, body: string): DocPage {
  return {
    slug,
    label,
    body,
    source: `docs/${slug}.md`,
    href: `${base}/${slug}/`,
  }
}

export const docs = [
  doc('gallery', 'Gallery', 'The figures on the home page, each described'),
  doc('data', 'Loading your own data', 'The three ways to load a graph'),
  doc(
    'views',
    'Visualization features',
    'Reading a tube map, facets, folding and genes',
  ),
  doc('urlparams', 'URL parameters', 'The view state a link holds'),
  doc(
    'schema',
    'Schema reference',
    'Every key of the view spec, a track and config.json',
  ),
  doc(
    'headless-rendering',
    'Headless rendering',
    'Drawing a view from the command line',
  ),
  doc(
    'differences-from-upstream',
    'Differences from upstream',
    'What the fork changes from sequenceTubeMap',
  ),
]
