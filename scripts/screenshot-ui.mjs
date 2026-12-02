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
// it at the end; set APP_PORT to use one already running there instead. The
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
  'https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38-f8.GRCh38.walks.gz',
)}&colors=greys/plainColors`
const CHR1_DELETION = 'GRCh38%23chr1:72298000-72349000'
const CFHR_DELETION = 'GRCh38%23chr1:196745000-196850000'
const FLNA_INVERSION = 'GRCh38%23chrX:154320000-154420000'
const C4 = 'GRCh38%23chr6:31980000-32050000'
const CHR16_INVERSION = 'GRCh38%23chr16:75204000-75225000'
const CHRM = `?tracks=graph:exampleData/hprc-chrM.GRCh38.walks.gz,read:exampleData/hprc-chrM-3samples.sorted.gam&region=GRCh38%23chrM:245-255&context=100`

const drawn = `document.querySelector('#svg g')?.childElementCount > 0 && !document.querySelector('#loaderContainer')`
const foldLabelled = `document.querySelector('.fold-branch-label')`
const clickViewMenu = `document.querySelector('[data-testid="viewMenuButton"]').click()`
const closePaths = `[...document.querySelectorAll('button[aria-expanded="true"]')].find(b => b.textContent.includes('Paths in this graph'))?.click()`
const hideLegend = `document.querySelector('[aria-label="Hide legend"]')?.click()`

// The README gallery shows one figure per row at full width, so its shots are
// narrower than the docs' and fold the paths panel and legend away to give the
// map the frame; the captions say what the colors are
const GALLERY_WIDTH = 1200
function gallery(out, query, more = {}) {
  return {
    out,
    query,
    width: GALLERY_WIDTH,
    prep: [closePaths, hideLegend],
    ...more,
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

function concept(name) {
  return `?tracks=graph:exampleData/concepts/${name}.A.walks.gz&colors=%23555555/plainColors&region=A%231%23chr1:0-30&vis=-removeRedundantNodes`
}

const allShots = [
  gallery(
    'gallery-cfhr.png',
    `${V21_WALKS}&region=${CFHR_DELETION}&fold=1000`,
    { until: foldLabelled },
  ),
  gallery(
    'gallery-flna.png',
    `${V21_WALKS}&region=${FLNA_INVERSION}&fold=1000`,
    { until: foldLabelled },
  ),
  gallery('gallery-c4.png', `${V21_WALKS}&region=${C4}&fold=1000`, {
    until: foldLabelled,
  }),
  gallery(
    'gallery-facets.png',
    `${CHRM}&vis=coarsenedHaplotypeView,coarsenedReadView,ignoreStrand&facet=sample_name`,
  ),
  gallery(
    'gallery-chr5-reads.png',
    `?tracks=graph:exampleData/visualization_examples/chr5_73149742_73150242.giraffe.chr5.walks.gz,read:exampleData/visualization_examples/normal.chr5_73149742_73150242.sorted.gam&region=chr5:1-500&vis=compressedView,coarsenedHaplotypeView`,
  ),
  gallery(
    'gallery-chrm-banded.png',
    `?tracks=graph:exampleData/hprc-chrM.GRCh38.walks.gz&region=GRCh38%23chrM:245-255&context=100&vis=coarsenedHaplotypeView`,
  ),
  { out: 'example1.png', query: concept('same'), detail: '#svg' },
  { out: 'example2.png', query: concept('bubble'), detail: '#svg' },
  { out: 'example3.png', query: concept('inversion'), detail: '#svg' },
  {
    out: 'facets-by-sample-app.png',
    query: `${CHRM}&vis=coarsenedHaplotypeView,ignoreStrand&facet=sample_name`,
  },
  {
    out: 'fold-chr1-before.png',
    query: `${V21_WALKS}&region=${CHR1_DELETION}&vis=coarsenedHaplotypeView,compressedView`,
  },
  {
    out: 'fold-chr16-before.png',
    query: `${V21_WALKS}&region=${CHR16_INVERSION}&vis=coarsenedHaplotypeView,compressedView`,
  },
  {
    out: 'fold-variants-chr1.png',
    query: `${V21_WALKS}&region=${CHR1_DELETION}&fold=1000`,
    until: foldLabelled,
  },
  {
    out: 'fold-variants-chr16.png',
    query: `${V21_WALKS}&region=${CHR16_INVERSION}&fold=1000`,
    until: foldLabelled,
  },
  {
    out: 'fold-variants-menu.png',
    query: `${V21_WALKS}&region=${CHR16_INVERSION}&fold=1000`,
    until: foldLabelled,
    then: [clickViewMenu],
  },
  {
    out: 'hprc-v2.1-gstm1-deletion-start.png',
    query: `?name=${V21}&region=GRCh38%23chr1:109683700-109684100&vis=coarsenedReadView,compressedView`,
  },
  {
    out: 'hprc-v2.1-gstm1-deletion-end.png',
    query: `?name=${V21}&region=GRCh38%23chr1:109702200-109702600&vis=coarsenedReadView,compressedView`,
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
        trackColorSettings: { mainPalette: '#9c27b0', auxPalette: '#9c27b0' },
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
  detail,
  local = true,
} of shots) {
  await page.setViewport({
    width: viewportWidth,
    height: 1000,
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
        ...panel.querySelectorAll(':scope > :not(#svg)'),
      ]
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
  console.error(file)
}

await browser.close()
