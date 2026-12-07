// @vitest-environment node

import './config-client.js'
import { readdirSync, readFileSync } from 'fs'

import { config as app } from './config-global.mjs'
import config from './config.json' with { type: 'json' }
import { CONFIG_KEYS, DATA_SOURCE_KEYS, TRACK_KEYS } from './schemaKeys.ts'
import { urlParamsToViewSpec, urlParamsToViewTarget } from './urlViewTarget.ts'
import { readViewSpec, statedViewSpec, withLifted } from './util/viewSpec.ts'

import type { ViewTarget } from './Types.ts'

const HPRC_F8_WALKS =
  'https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38-f8.GRCh38.walks.gz'

const hostedWalkFiles = config.DATA_SOURCES.flatMap(source =>
  source.tracks.map(track => track.trackFile),
).filter(file => file?.startsWith('https://') && file.endsWith('.walks.gz'))

describe('the hosted HPRC walk file', () => {
  it('is the format 8 file in the example data sources', () => {
    expect(hostedWalkFiles).toContain(HPRC_F8_WALKS)
    expect(hostedWalkFiles.filter(file => !file?.includes('-f8.'))).toEqual([])
  })

  it('is the format 8 file in docs/data.md', () => {
    const doc = readFileSync('docs/data.md', 'utf-8')
    expect(doc).toContain(HPRC_F8_WALKS)
    expect(doc).not.toMatch(/hprc-v2\.1-mc-(grch38|chm13)\.\w+\.walks\.gz/)
  })
})

// docs/schema.md's tables come from schemaKeys.ts, which the types keep whole;
// this catches a key config.json states that no type has
describe('schemaKeys.ts', () => {
  const sourceKeys = new Set(config.DATA_SOURCES.flatMap(Object.keys))
  const trackKeys = new Set(
    config.DATA_SOURCES.flatMap(source => source.tracks.flatMap(Object.keys)),
  )

  it.each(Object.keys(config))('documents config.json key %s', key => {
    expect(Object.keys(CONFIG_KEYS)).toContain(key)
  })

  it.each([...sourceKeys])('documents data source key %s', key => {
    expect(Object.keys(DATA_SOURCE_KEYS)).toContain(key)
  })

  it.each([...trackKeys])('documents track key %s', key => {
    expect(Object.keys(TRACK_KEYS)).toContain(key)
  })
})

describe('an Examples entry', () => {
  it.each(
    config.DATA_SOURCES.flatMap(source =>
      'spec' in source ? [[source.name, source.spec] as const] : [],
    ),
  )('%s states a spec the reader takes', (_name, spec) => {
    expect(readViewSpec(spec)).toHaveProperty('spec')
  })
})

// The demo links in the docs, each as the view and spec it opens
const docLinks = readdirSync('docs')
  .filter(file => file.endsWith('.md'))
  .flatMap(file =>
    [
      ...readFileSync(`docs/${file}`, 'utf-8').matchAll(
        /(https:\/\/cmdcolin\.github\.io\/pantubemap\/demo\/\?[^"\s)]+)/g,
      ),
    ].map(([, query]) => ({
      view: urlParamsToViewTarget(query!),
      spec: urlParamsToViewSpec(query!),
    })),
  )

const sameView = (a: ViewTarget, b: ViewTarget) =>
  a.region === b.region &&
  JSON.stringify(a.tracks.map(t => t.trackFile)) ===
    JSON.stringify(b.tracks.map(t => t.trackFile)) &&
  JSON.stringify(a.haplotypes ?? []) === JSON.stringify(b.haplotypes ?? [])

// What a view opens beside its tracks, region and haplotypes
const opened = (
  view: ViewTarget,
  spec: ReturnType<typeof urlParamsToViewSpec>,
) => ({
  colors: view.tracks.map(track => track.encoding),
  genes: view.genes,
  nodes: view.nodes,
  context: view.context,
  spec:
    spec !== undefined && 'spec' in spec
      ? statedViewSpec(withLifted(spec.spec, []))
      : undefined,
})

// An entry opens as one of the links that show its view. A link that lifts
// walks shows the same view with some walks emphasised, so the lift is set
// aside.
describe('an Examples entry with a link in the docs', () => {
  const linked = app.DATA_SOURCES.flatMap(source => {
    const links = docLinks.flatMap(({ view, spec }) =>
      view !== null && sameView(view, source) ? [opened(view, spec)] : [],
    )
    return links.length === 0 ? [] : [[source.name, source, links] as const]
  })

  it('is each entry the Toxoplasma page links', () => {
    expect(linked.map(([name]) => name)).toEqual(
      app.DATA_SOURCES.flatMap(({ name }) =>
        name?.startsWith('Toxoplasma') === true ? [name] : [],
      ),
    )
  })

  it.each(linked)('%s opens as its link does', (name, source, links) => {
    expect(links).toContainEqual(
      opened(
        source,
        urlParamsToViewSpec(
          `https://x/?name=${encodeURIComponent(name ?? '')}`,
          app.DATA_SOURCES,
        ),
      ),
    )
  })
})
