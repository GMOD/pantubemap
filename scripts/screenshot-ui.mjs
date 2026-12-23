#!/usr/bin/env node
// Recapture every screenshot of the app that the README and docs embed, with
// Puppeteer driving the system Chrome.
//
// A shot is the whole page, app bar to the bottom of the tube map, so the
// figure shows the app as a reader will see it. The map's panel is shrunk to
// fit what it draws rather than its usual 75% of the window. A shot that
// names `detail` is only that element, for views.md's small figures of what a
// tube map is.
//
// Usage:
//
//   pnpm screenshots               # writes into docs/images/
//   pnpm screenshots fold-variants # only the shots named so
//
// The script starts `pnpm start`, frontend and backend, on free ports and stops
// it at the end; set APP_PORT to use one already running there instead, and
// HPRC_WALKS to read the HPRC walk file from another URL of the same name. The
// backend gives the Examples menu its server group and draws the tabix shots
// from exampleData/tabix/, which needs `tabix` on the PATH. pngquant shrinks
// the PNGs. Override the browser with PUPPETEER_EXECUTABLE_PATH.
import { execFileSync, spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { launch } from 'puppeteer'

const OUT = 'docs/images'
const SCALE = 2
const WIDTH = 1400

const V21 = encodeURIComponent('HPRC v2.1 whole genome (gbz-base, URL-hosted)')
const KIV2 = 'GRCh38%23chr6:160620000-160620500'
const MHC10KB = 'GRCh38%23chr6:31500000-31510000'
const V21_WALKS = `?tracks=graph:${encodeURIComponent(
  process.env.HPRC_WALKS ??
    'https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38-f8.GRCh38.walks.gz',
)}&colors=greys/plainColors`
const REFSEQ = `&genes=${encodeURIComponent(
  'https://jbrowse.org/demos/haplotubemap/grch38-refseq-genes.bed.gz',
)}`
const GSTM = 'GRCh38%23chr1:109670000-109715000'
const C4B = 'GRCh38%23chr6:32012000-32032000'
const CHR1_DELETION = 'GRCh38%23chr1:72298000-72349000'
const CHR16_INVERSION = 'GRCh38%23chr16:75204000-75225000'
const CHRM = `?tracks=graph:exampleData/hprc-chrM.GRCh38.walks.gz,read:exampleData/hprc-chrM-3samples.sorted.gam&region=GRCh38%23chrM:145-195&context=0`

const drawn = `document.querySelector('#svg g')?.childElementCount > 0 && !document.querySelector('#loaderContainer')`
const foldLabelled = `document.querySelector('.fold-branch-label')`
const geneLabelled = `${foldLabelled} && ${text('Genes on ')}`
const pathsButton = `[...document.querySelectorAll('button[aria-expanded]')].find(b => b.textContent.includes('Paths in this graph'))`

const GALLERY_WIDTH = 1200
function gallery(out, query, until = drawn, width = GALLERY_WIDTH, height) {
  return {
    out,
    query,
    width,
    height,
    until: `${until} && ${pathsButton} !== undefined`,
  }
}

// A gallery view of the HPRC graph: the haplotypes named, one tube each, or
// with none named every haplotype, those that share a route in one tube
function hprcGallery(name, region, haplotypes, width, folded = FOLDED) {
  const picked = haplotypes.length
    ? `&haplotypes=${haplotypes.map(encodeURIComponent).join(',')}`
    : ''
  return gallery(
    `gallery-${name}.png`,
    `${V21_WALKS}&region=GRCh38%23${region}${picked}${folded}${REFSEQ}`,
    geneLabelled,
    width,
  )
}

const AMYLASE = 'chr1:103560000-103760000'

// One haplotype through the amylase genes, for docs/amylase.md
function amylase(haplotype) {
  return {
    ...hprcGallery('', AMYLASE, [haplotype]),
    out: `amylase/${haplotype.replace('#', '-')}.png`,
  }
}

const TABIX_INDEX = [
  { trackFile: 'exampleData/tabix/hprc-chrM.pos.bed.gz', trackType: 'graph' },
  { trackFile: 'exampleData/tabix/hprc-chrM.nodes.tsv.gz', trackType: 'node' },
  {
    trackFile: 'exampleData/tabix/hprc-chrM.haps.gaf.gz',
    trackType: 'haplotype',
  },
]
const TABIX_READS = {
  trackFile: 'exampleData/tabix/hprc-chrM-3samples.gaf.gz',
  trackType: 'read',
}

function tabix(tracks) {
  return `?dataType=mounted&region=GRCh38%230%23chrM:100-200&tracksJson=${encodeURIComponent(
    JSON.stringify(tracks),
  )}`
}

// A view spec as a link states it
function spec(stated) {
  return `&spec=${encodeURIComponent(JSON.stringify(stated))}`
}

const MERGE = { type: 'merge' }
const UNSTRAND = { type: 'unstrand' }
const LOG_NODES = { encoding: { width: { scale: { type: 'log' } } } }
const BASE_NODES = { encoding: { width: { scale: { type: 'identity' } } } }
const FOLDED = spec({
  transform: [{ type: 'fold', threshold: 1000 }, MERGE],
  nodes: BASE_NODES,
})
const FOLDED_10KB = spec({
  transform: [{ type: 'fold', threshold: 10000 }, MERGE],
  nodes: BASE_NODES,
})

const GSTM_GENES = `${V21_WALKS}&region=${GSTM}${FOLDED}${REFSEQ}`

function concept(name) {
  return `?tracks=graph:exampleData/concepts/${name}.A.walks.gz&colors=%23555555/plainColors&region=A%231%23chr1:0-30${spec({ nodes: BASE_NODES })}`
}

const TUBES_BANDED_LOG = spec({
  transform: [MERGE],
  nodes: LOG_NODES,
  tubes: { stat: 'band' },
})

const BLOCK_LABELS = { nodes: { field: 'label' } }
const TOXO_VIEW = spec({
  transform: [],
  nodes: LOG_NODES,
  labels: BLOCK_LABELS,
})
const TOXO_FACETED = spec({
  transform: [],
  nodes: LOG_NODES,
  labels: BLOCK_LABELS,
  reads: { stat: 'band' },
  facet: { field: 'read_group' },
})
// One view of the Toxoplasma mtDNA demo, over the circle `reference`
function toxo(
  out,
  reference,
  region,
  {
    haplotypes,
    reads = false,
    context,
    walks,
    facet,
    width = 1600,
    height,
  } = {},
) {
  const dir = 'exampleData/toxo-mt-paper'
  const tracks = `graph:${dir}/toxo-mt-paper.${reference}.walks.gz${reads ? `,read:${dir}/toxo-mt-paper.sorted.gam` : ''}`
  const picked = haplotypes ? `&haplotypes=${haplotypes.join(',')}` : ''
  const cut = context === undefined ? '' : `&context=${context}`
  return gallery(
    `toxo-mt/${out}.png`,
    `?tracks=${tracks}&colors=%23000000/plainColors&region=${reference}:${region}${picked}${cut}&genes=${dir}/toxo-mt-paper-annotations.bed&nodes=${dir}/node-labels.tsv${
      reads
        ? TOXO_FACETED
        : walks
          ? spec({
              transform: [],
              nodes: LOG_NODES,
              labels: BLOCK_LABELS,
              walks: walks.map(name => ({ name })),
              ...(facet ? { facet: { field: 'walk' } } : {}),
            })
          : TOXO_VIEW
    }`,
    `${drawn} && ${text('Genes on ')}`,
    width,
    height,
  )
}

const allShots = [
  hprcGallery('ugt2b17', 'chr4:68440000-68640000', [], undefined, FOLDED_10KB),
  amylase('HG00099#2'),
  amylase('HG002#2'),
  amylase('HG02258#1'),
  amylase('CHM13#0'),
  hprcGallery('amy1', AMYLASE, ['HG00099#2', 'HG002#2', 'HG02258#1']),
  hprcGallery('rhd', 'chr1:25260000-25345000', ['CHM13#0', 'HG00099#1']),
  hprcGallery('c4', 'chr6:31970000-32050000', [
    'HG01081#1',
    'HG00146#2',
    'HG00133#1',
  ]),
  hprcGallery('opsin', 'chrX:154140000-154300000', [
    'CHM13#0',
    'HG00133#2',
    'HG03195#2',
  ]),
  hprcGallery('flna', 'chrX:154320000-154420000', [], undefined, FOLDED_10KB),
  hprcGallery('cyp2d6', 'chr22:42120000-42160000', [
    'HG00099#1',
    'HG00320#2',
    'HG00597#1',
  ]),
  toxo('all-circles', 'circle7', '1-1959', { width: 2400 }),
  toxo('cob', 'circle7', '1-1959', {
    haplotypes: ['circle8', 'circle5', 'circle4'],
  }),
  toxo('cob-lifted', 'circle7', '1-1959', {
    walks: ['circle7', 'circle8'],
    width: 2400,
  }),
  toxo('circles-lifted', 'circle7', '1-1959', {
    walks: ['circle7', 'circle8', 'circle3', 'circle9'],
    facet: true,
    width: 2400,
  }),
  toxo('coxI', 'circle3', '1-1725', { haplotypes: ['circle6'], width: 2000 }),
  toxo('coxIII', 'circle9', '868-1602', {
    haplotypes: ['circle2', 'circle1'],
    context: 0,
  }),
  toxo('reads-by-gene', 'circle7', '1-1959', {
    haplotypes: ['circle5', 'circle4'],
    reads: true,
    // the map is drawn to fit the window, and eight panels need a tall one
    width: 1800,
    height: 3300,
  }),
  { out: 'example1.png', query: concept('same'), detail: '#svg' },
  { out: 'example2.png', query: concept('bubble'), detail: '#svg' },
  { out: 'example3.png', query: concept('inversion'), detail: '#svg' },
  {
    out: 'facets-by-sample-app.png',
    query: `${CHRM}${spec({
      transform: [MERGE, UNSTRAND],
      nodes: BASE_NODES,
      tubes: { stat: 'band' },
      facet: { field: 'sample_name' },
    })}`,
    width: 1600,
  },
  {
    out: 'fold-chr1-before.png',
    query: `${V21_WALKS}&region=${CHR1_DELETION}${spec({
      transform: [MERGE],
      nodes: LOG_NODES,
      tubes: { stat: 'band' },
    })}`,
  },
  {
    out: 'fold-variants-chr1.png',
    query: `${V21_WALKS}&region=${CHR1_DELETION}${FOLDED}`,
    until: foldLabelled,
  },
  {
    out: 'fold-variants-chr16.png',
    query: `${V21_WALKS}&region=${CHR16_INVERSION}${FOLDED}`,
    until: foldLabelled,
  },
  {
    out: 'abridged-walks.png',
    query: `${V21_WALKS}&region=GRCh38%23chr6:160614798-160647758${FOLDED}`,
    until: `${foldLabelled} && document.querySelector('[data-testid="hollowCount"]')`,
  },
  {
    out: 'genes-lane.png',
    query: GSTM_GENES,
    until: geneLabelled,
  },
  {
    out: 'genes-lane-without.png',
    query: `${V21_WALKS}&region=${GSTM}${FOLDED}`,
    until: foldLabelled,
  },
  {
    out: 'genes-exons.png',
    query: `${V21_WALKS}&region=${C4B}&haplotypes=${encodeURIComponent('HG00133#1')}${FOLDED}${REFSEQ}`,
    until: geneLabelled,
  },
  {
    out: 'genes-file-dialog.png',
    query: GSTM_GENES,
    until: geneLabelled,
    then: [
      `document.querySelector('[data-testid="fileMenuButton"]').click()`,
      `document.querySelector('[data-testid="geneFile"]').click()`,
    ],
  },
  {
    out: 'hprc-v2.1-gstm1-deletion-start.png',
    query: `?name=${V21}&region=GRCh38%23chr1:109683700-109684100${TUBES_BANDED_LOG}`,
  },
  {
    out: 'hprc-v2.1-gstm1-deletion-end.png',
    query: `?name=${V21}&region=GRCh38%23chr1:109702200-109702600${TUBES_BANDED_LOG}`,
  },
  {
    // 73,282 node visits, so the app refuses the window rather than freezing
    out: 'graph-render-cap.png',
    query: `?name=${V21}&region=${MHC10KB}`,
    until: text('node visits across'),
  },
  {
    // 292 indexed paths under 219 names, so only the offset tells rows apart
    out: 'paths-panel-fragments.png',
    query: `?name=${V21}&region=${KIV2}`,
    until: `${drawn} && ${text('from ')}`,
    prep: [`${pathsButton}.click()`],
  },
  {
    out: 'tabix-index.png',
    query: tabix(TABIX_INDEX),
    local: false,
  },
  {
    out: 'tabix-index-tracks.png',
    query: tabix([...TABIX_INDEX, TABIX_READS]),
    local: false,
    then: [
      `document.querySelector('[data-testid="fileMenuButton"]').click()`,
      `document.querySelector('[data-testid="manageTracks"]').click()`,
    ],
  },
  {
    out: 'tabix-index-reads-color.png',
    query: tabix([
      ...TABIX_INDEX,
      {
        ...TABIX_READS,
        encoding: {
          color: {
            field: 'strand',
            scale: { domain: ['+', '-'], range: ['#9c27b0', '#9c27b0'] },
          },
        },
      },
    ]),
    local: false,
  },
  {
    // Needs the backend up, or the server group is filtered out of the menu
    out: 'examples-menu-grouped.png',
    query: `?name=${V21}&region=${KIV2}`,
    local: false,
    then: [
      `document.querySelector('[data-testid="examplesMenuButton"]').click()`,
    ],
  },
]

const only = process.argv.slice(2)
const shots = allShots.filter(
  shot => only.length === 0 || only.some(name => shot.out.includes(name)),
)

// An element whose own text contains this, ignoring the elements that only
// contain it through a child
function text(needle) {
  return `[...document.querySelectorAll('*')].some(
    el => el.children.length === 0 && el.textContent.includes(${JSON.stringify(needle)}))`
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

async function freePort() {
  const server = createServer()
  await new Promise(resolve => server.listen(0, resolve))
  const { port } = server.address()
  await new Promise(resolve => server.close(resolve))
  return port
}

async function startApp() {
  const port = await freePort()
  const app = spawn('pnpm', ['start', '--port', `${port}`, '--strictPort'], {
    env: { ...process.env, SERVER_PORT: `${await freePort()}` },
    stdio: 'ignore',
    detached: true,
  })
  app.unref()
  const group = app.pid
  if (group === undefined) {
    throw new Error('could not start pnpm start')
  }
  process.on('exit', () => {
    process.kill(-group)
  })
  const url = `http://localhost:${port}`
  const deadline = Date.now() + 60000
  while (
    !(await fetch(url)
      .then(res => res.ok)
      .catch(() => false))
  ) {
    if (Date.now() > deadline) {
      throw new Error(`the app did not come up at ${url}`)
    }
    await sleep(250)
  }
  return url
}

const APP = process.env.APP_PORT
  ? `http://localhost:${process.env.APP_PORT}`
  : await startApp()

const executablePath = process.env.PUPPETEER_EXECUTABLE_PATH
const browser = await launch(
  executablePath ? { executablePath } : { channel: 'chrome' },
)
const page = await browser.newPage()

for (const {
  out,
  query,
  until = drawn,
  then = [],
  prep = [],
  width: viewportWidth = WIDTH,
  height: viewportHeight = 1000,
  detail,
  local = true,
} of shots) {
  await page.setViewport({
    width: viewportWidth,
    height: viewportHeight,
    deviceScaleFactor: SCALE,
  })
  // `#local` keeps config-client from pointing the app at the express backend
  // in dev (see DEVELOPING.md); only the Examples menu shot wants it there
  await page.goto(`${APP}/${query}${local ? '#local' : ''}`, {
    waitUntil: 'domcontentloaded',
    timeout: 180000,
  })
  // The HPRC shots wait on hosted files over range requests
  await page.waitForFunction(until, { timeout: 180000, polling: 250 })
  await sleep(1500)
  for (const action of prep) {
    await page.evaluate(action)
    await sleep(800)
  }

  const clip = await page.evaluate(detailSelector => {
    const svg = document.querySelector('#svg')
    const panel = document.querySelector('#tubeMapSVG')
    if (svg && panel) {
      const top = svg.getBoundingClientRect().top
      const drawing = [
        ...svg.children,
        ...panel.querySelectorAll(':scope > :not(:has(#svg))'),
        document.querySelector('#tubeMapLegend'),
      ].filter(el => el !== null)
      const bottom = Math.max(
        ...drawing.map(el => el.getBoundingClientRect().bottom),
      )
      svg.style.height = `${Math.ceil(bottom - top + 24)}px`
    }
    if (detailSelector) {
      const frame = document.querySelector(detailSelector)
      const { x, y, width, height } = frame
        .querySelector('g')
        .getBoundingClientRect()
      const top = Math.max(y - 16, frame.getBoundingClientRect().y + 1)
      return {
        x: x - 16,
        y: top,
        width: width + 32,
        height: y + height + 16 - top,
      }
    }
    const end = document.querySelector('#tubeMapContainer') ?? document.body
    const { y, height } = end.getBoundingClientRect()
    return { x: 0, y: 0, width: window.innerWidth, height: y + height + 20 }
  }, detail)

  for (const action of then) {
    await page.evaluate(action)
    await sleep(800)
  }
  const menu = then.length
    ? await page.evaluate(() => {
        const paper = document.querySelector(
          '.MuiMenu-paper, .MuiPopover-paper, .MuiDialog-paper',
        )
        return paper ? paper.getBoundingClientRect().bottom + 20 : 0
      })
    : 0

  const file = `${OUT}/${out}`
  await page.screenshot({
    path: file,
    clip: { ...clip, height: Math.max(clip.height, menu) },
    captureBeyondViewport: true,
  })
  execFileSync('pngquant', [
    '--force',
    '--strip',
    '--quality',
    '80-98',
    '--output',
    file,
    file,
  ])
  await page.evaluate(() => {
    localStorage.clear()
  })
  console.error(file)
}

await browser.close()
