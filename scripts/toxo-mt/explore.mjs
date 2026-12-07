#!/usr/bin/env node
// Screenshots of the Toxoplasma mtDNA demo data in the app, one per way of
// drawing it, to compare the spec's options side by side.
//
// Usage: APP_PORT=5191 node scripts/toxo-mt/explore.mjs [out dir]
// APP_PORT names an app already running, such as
// `npx vite --mode browser-only --port 5191`. Writes NAME.png and index.json,
// which lists each shot's name, link and what it varies.
import { mkdirSync, writeFileSync } from 'node:fs'
import { launch } from 'puppeteer'

const app = `http://localhost:${process.env.APP_PORT ?? 5191}`
const out = process.argv[2] ?? 'tmp/toxo-mt-explore/app'
const T = 'exampleData/toxo-mt'
const P = 'exampleData/toxo-mt-paper'
const COB = `region=Circ7:1-1959&genes=${T}/toxo-mt-annotations.bed`
const COB_GRAPH = `graph:${T}/toxo-mt.Circ7.walks.gz`
const READS = `read:${T}/toxo-mt.sorted.gam`
const THREE = '&haplotypes=Circ5,Circ10'
const BLACK = '&colors=%23000000/plainColors'
const LOG = { encoding: { width: { scale: { type: 'log' } } } }
const IDENTITY = { encoding: { width: { scale: { type: 'identity' } } } }

function spec(stated) {
  return `&spec=${encodeURIComponent(JSON.stringify(stated))}`
}

function view(tracks, rest, stated) {
  return `?tracks=${tracks}${BLACK}&${rest}${spec(stated)}`
}

const shots = [
  {
    name: 'widths-log',
    varies: 'node width: log of length, no merge (the docs view)',
    query: view(COB_GRAPH, COB + THREE, { transform: [], nodes: LOG }),
  },
  {
    name: 'widths-identity',
    varies: 'node width: a base per pixel',
    query: view(COB_GRAPH, COB + THREE, { transform: [], nodes: IDENTITY }),
  },
  {
    name: 'merged',
    varies: 'merge: chains of nodes with no branch joined',
    query: view(COB_GRAPH, COB + THREE, {
      transform: [{ type: 'merge' }],
      nodes: LOG,
    }),
  },
  {
    name: 'outlines',
    varies: 'node opacity 0: outlines alone',
    query: view(COB_GRAPH, COB + THREE, {
      transform: [],
      nodes: { ...LOG, encoding: { ...LOG.encoding, opacity: { value: 0 } } },
    }),
  },
  {
    name: 'node-ids',
    varies: 'node labels: ids in place of bases',
    query: view(COB_GRAPH, COB + THREE, {
      transform: [],
      nodes: LOG,
      labels: { nodes: { field: 'id' } },
    }),
  },
  {
    name: 'all-circles',
    varies: 'every circle beside the reference, one tube each',
    query: view(COB_GRAPH, COB, { transform: [], nodes: LOG }),
  },
  {
    name: 'all-circles-banded',
    varies: 'every circle, banded: one band per edge, shaded by share',
    query: view(COB_GRAPH, COB, {
      transform: [],
      nodes: LOG,
      tubes: { stat: 'band' },
    }),
  },
  {
    name: 'reads-strand',
    varies: 'reads, one tube each, coloured by strand',
    query: view(`${COB_GRAPH},${READS}`, COB + THREE, {
      transform: [],
      nodes: LOG,
    }),
  },
  {
    name: 'reads-unstranded-banded',
    varies: 'reads banded per edge, strands together',
    query: view(`${COB_GRAPH},${READS}`, COB + THREE, {
      transform: [{ type: 'unstrand' }],
      nodes: LOG,
      reads: { stat: 'band' },
    }),
  },
  {
    name: 'reads-by-gene',
    varies: 'reads faceted by the whole genes they hold',
    query: view(`${COB_GRAPH},${READS}`, COB + THREE, {
      transform: [],
      nodes: LOG,
      facet: { field: 'read_group' },
    }),
  },
  {
    name: 'reads-by-gene-banded',
    varies: 'reads faceted by gene, banded per edge',
    query: view(`${COB_GRAPH},${READS}`, COB + THREE, {
      transform: [{ type: 'unstrand' }],
      nodes: LOG,
      reads: { stat: 'band' },
      facet: { field: 'read_group' },
    }),
  },
  {
    name: 'reads-by-gene-merged',
    varies: 'reads faceted by gene over merged nodes',
    query: view(`${COB_GRAPH},${READS}`, COB + THREE, {
      transform: [{ type: 'merge' }],
      nodes: LOG,
      facet: { field: 'read_group' },
    }),
  },
  {
    name: 'coxIII-join',
    varies: 'coxIII on Circ2_Circ3 beside Circ2 and Circ3',
    query: view(
      `graph:${T}/toxo-mt.Circ2_Circ3.walks.gz`,
      `region=Circ2_Circ3:1-2241&genes=${T}/toxo-mt-annotations.bed&haplotypes=Circ2,Circ3`,
      { transform: [], nodes: LOG },
    ),
  },
  {
    name: 'coxIII-genes-only',
    varies: 'coxIII view with the gene file alone, no block lane',
    query: view(
      `graph:${T}/toxo-mt.Circ2_Circ3.walks.gz`,
      `region=Circ2_Circ3:1-2241&genes=${T}/toxo-mt-genes.bed&haplotypes=Circ2,Circ3`,
      { transform: [], nodes: LOG },
    ),
  },
  {
    name: 'paper-me49-banded',
    varies: 'rebuilt graph: every ME49 read banded over a coxIII read',
    query: view(
      `graph:${P}/toxo-mt-paper.ME49_1e0c286d.walks.gz`,
      `region=ME49_1e0c286d:1-1393&genes=${P}/toxo-mt-paper-genes.bed`,
      { transform: [], nodes: LOG, tubes: { stat: 'band' } },
    ),
  },
  {
    name: 'paper-reads-by-gene',
    varies: 'rebuilt graph: SRR32985080 reads faceted by gene',
    query: view(
      `graph:${P}/toxo-mt-paper.ME49_1e0c286d.walks.gz,read:${P}/toxo-mt-paper.sorted.gam`,
      `region=ME49_1e0c286d:1-1393&genes=${P}/toxo-mt-paper-annotations.bed&haplotypes=ME49_1e0c286d`,
      { transform: [], nodes: LOG, facet: { field: 'read_group' } },
    ),
  },
]

const drawn = `document.querySelector('#svg g')?.childElementCount > 0 && !document.querySelector('#loaderContainer')`
mkdirSync(out, { recursive: true })
const browser = await launch({ args: ['--no-sandbox'] })
const index = []
for (const shot of shots) {
  const page = await browser.newPage()
  await page.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1 })
  await page.goto(`${app}/${shot.query}`)
  await page.waitForFunction(drawn, { timeout: 60000 })
  await new Promise(resolve => setTimeout(resolve, 2000))
  await page.screenshot({ path: `${out}/${shot.name}.png`, fullPage: true })
  await page.close()
  index.push({ ...shot, link: shot.query })
  console.warn(`${out}/${shot.name}.png`)
}
await browser.close()
writeFileSync(`${out}/index.json`, JSON.stringify(index, null, 2))
