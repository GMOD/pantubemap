// @vitest-environment node

// Golden gene lanes: each pass of each gene the CLI draws for the Toxoplasma
// mtDNA views and the chrM genes, with its label, row and extent, pinned in
// gene-lane-golden/. Every view must also keep each row's passes clear of
// each other. `pnpm vitest run -u scripts/gene-lane.golden.test.ts` rewrites
// the files after an intended change.

import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { JSDOM } from 'jsdom'

const run = promisify(execFile)

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const TOXO = 'exampleData/toxo-mt'
const LOG_WIDTH = JSON.stringify({
  transform: [],
  nodes: { encoding: { width: { scale: { type: 'log' } } } },
})
const CHAR_WIDTH = 12 * 0.62

const toxo = (
  circle: string,
  end: number,
  haplotypes: string[],
  genes: string,
) => [
  '--graph',
  `${TOXO}/toxo-mt.${circle}.walks.gz`,
  '--region',
  `${circle}:1-${end}`,
  '--haplotypes',
  haplotypes.join(','),
  '--genes',
  `${TOXO}/${genes}`,
  '--spec',
  LOG_WIDTH,
]

const VIEWS: Record<string, string[]> = {
  'coxIII-parts': toxo(
    'Circ2_Circ3',
    2241,
    ['Circ2', 'Circ3'],
    'toxo-mt-gene-parts.bed',
  ),
  'coxIII-annotations': toxo(
    'Circ2_Circ3',
    2241,
    ['Circ2', 'Circ3'],
    'toxo-mt-annotations.bed',
  ),
  coxI: toxo('Circ6', 1725, ['Circ4', 'Circ9'], 'toxo-mt-annotations.bed'),
  cob: toxo(
    'Circ7',
    1959,
    ['Circ1', 'Circ5', 'Circ10', 'Circ11'],
    'toxo-mt-annotations.bed',
  ),
  'Circ11-parts': toxo(
    'Circ11',
    2922,
    ['Circ1', 'Circ7'],
    'toxo-mt-gene-parts.bed',
  ),
  chrM: [
    '--graph',
    'exampleData/hprc-chrM.GRCh38.walks.gz',
    '--region',
    'GRCh38#chrM:560-1700',
    '--context',
    '0',
    '--genes',
    'exampleData/genes/chrM.gff3',
  ],
}

let outDir = ''

beforeAll(async () => {
  outDir = await mkdtemp(path.join(tmpdir(), 'gene-lane-'))
})

afterAll(async () => {
  await rm(outDir, { force: true, recursive: true })
})

async function render(name: string, args: string[]) {
  const out = path.join(outDir, `${name}.svg`)
  await run(
    process.execPath,
    [
      '--experimental-strip-types',
      path.join(REPO, 'scripts', 'tubemap-cli.ts'),
      ...args,
      '--out',
      out,
    ],
    { cwd: REPO },
  )
  return new JSDOM(await readFile(out, 'utf8'), {
    contentType: 'image/svg+xml',
  }).window.document
}

const num = (element: Element, name: string) =>
  Number(element.getAttribute(name))

const round = (x: number) => Math.round(x * 10) / 10

// What one pass draws: the x range of its lines, boxes and arrowhead, and of
// its names at the lane's estimate of their width
function passOf(gene: string, pass: Element) {
  const marks = [
    ...[...pass.querySelectorAll('line')].map(line => [
      num(line, 'x1'),
      num(line, 'x2'),
    ]),
    ...[...pass.querySelectorAll('rect')].map(rect => [
      num(rect, 'x'),
      num(rect, 'x') + num(rect, 'width'),
    ]),
    ...[...pass.querySelectorAll('path')].map(head =>
      [...(head.getAttribute('d') ?? '').matchAll(/[ML](-?[\d.]+)/g)].map(
        ([, x]) => Number(x),
      ),
    ),
  ].flat()
  const names = [...pass.querySelectorAll('text')]
  const label = names[0]?.textContent ?? ''
  const half = (label.length * CHAR_WIDTH) / 2
  const xs = [
    ...marks,
    ...names.flatMap(text => [num(text, 'x') - half, num(text, 'x') + half]),
  ]
  return {
    gene,
    label,
    y: num(pass.querySelector('line')!, 'y1'),
    x0: round(Math.min(...xs)),
    x1: round(Math.max(...xs)),
  }
}

function laneOf(svg: Document) {
  const passes = [...svg.querySelectorAll('.gene-lane .gene')].flatMap(g =>
    [...g.querySelectorAll('.gene-pass')].map(pass =>
      passOf(g.querySelector('title')?.textContent ?? '', pass),
    ),
  )
  const ys = [...new Set(passes.map(pass => pass.y))].toSorted((a, b) => a - b)
  return passes.map(({ y, ...pass }) => ({ ...pass, row: ys.indexOf(y) }))
}

describe('the gene lane', () => {
  it.concurrent.for(Object.entries(VIEWS))(
    'draws %s with each pass of each gene clear of the others in its row',
    { timeout: 60_000 },
    async ([name, args], { expect }) => {
      const lane = laneOf(await render(name, args))
      const meeting = lane.flatMap((a, i) =>
        lane
          .slice(i + 1)
          .filter(b => a.row === b.row && a.x0 < b.x1 && b.x0 < a.x1)
          .map(b => `${a.label} meets ${b.label}`),
      )
      expect(meeting).toEqual([])
      await expect(`${JSON.stringify(lane, null, 2)}\n`).toMatchFileSnapshot(
        path.join(REPO, 'scripts', 'gene-lane-golden', `${name}.json`),
      )
    },
  )
})
