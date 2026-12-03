// @vitest-environment node

import { execFile } from 'node:child_process'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const run = promisify(execFile)

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const SAMPLES = path.join(REPO, 'docs', 'tubemap-cli-samples')

const LOG_WIDTH = JSON.stringify({
  transform: [{ type: 'merge' }],
  nodes: { encoding: { width: { scale: { type: 'log' } } } },
})

// The renders scripts/make-cli-samples.sh makes, by output name.
const BRCA1 = [
  '--graph',
  'exampleData/internal/snp1kg-BRCA1.17.walks.gz',
  '--reads',
  'exampleData/internal/NA12878-BRCA1.sorted.gam',
  '--context',
  '100',
]

const SAMPLE_ARGS: Record<string, string[]> = {
  'snp1kg-BRCA1': [...BRCA1, '--region', '17:1-100', '--legend'],
  'snp1kg-BRCA1-wide': [...BRCA1, '--region', '17:1-1000'],
  'snp1kg-BRCA1-compressed': [
    ...BRCA1,
    '--region',
    '17:1-1000',
    '--spec',
    LOG_WIDTH,
  ],
  cactus: [
    '--graph',
    'exampleData/cactus.ref.walks.gz',
    '--reads',
    'exampleData/cactus-NA12879.sorted.gam',
    '--region',
    'ref:1-100',
    '--context',
    '100',
    '--legend',
  ],
  backward: [
    '--graph',
    'exampleData/backward.fwd.walks.gz',
    '--region',
    'fwd:1-100',
    '--legend',
  ],
}

let outDir = ''

beforeAll(async () => {
  outDir = await mkdtemp(path.join(tmpdir(), 'tubemap-cli-'))
})

afterAll(async () => {
  await rm(outDir, { force: true, recursive: true })
})

async function render(name: string, args: string[], cwd = REPO) {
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
    { cwd },
  )
  return readFile(out, 'utf8')
}

describe('tubemap-cli', () => {
  it('has a case for every checked-in sample', async () => {
    const samples = (await readdir(SAMPLES))
      .filter(name => name.endsWith('.svg'))
      .map(name => name.replace(/\.svg$/, ''))
    expect(samples.toSorted()).toEqual(Object.keys(SAMPLE_ARGS).toSorted())
  })

  it.concurrent.each(Object.entries(SAMPLE_ARGS))(
    'reproduces %s',
    async (name, args) => {
      const [rendered, sample] = await Promise.all([
        render(name, args),
        readFile(path.join(SAMPLES, `${name}.svg`), 'utf8'),
      ])
      // toBe would print two 60 KB strings on a mismatch.
      expect(
        rendered === sample,
        `${name}.svg changed; if that is intended, rerun scripts/make-cli-samples.sh`,
      ).toBe(true)
    },
    60_000,
  )

  it.concurrent('draws --graph and --reads, relative to the working directory, as a link to the same files draws them', async () => {
    const graph = 'exampleData/internal/snp1kg-BRCA1.17.walks.gz'
    const reads = 'exampleData/internal/NA12878-BRCA1.sorted.gam'
    const fromOutDir = (file: string) =>
      path.relative(outDir, path.join(REPO, file))
    const [flags, link] = await Promise.all([
      render(
        'graph-flags',
        [
          '--graph',
          fromOutDir(graph),
          '--reads',
          fromOutDir(reads),
          '--region',
          '17:1-100',
          '--legend',
        ],
        outDir,
      ),
      render('graph-link', [
        '--url',
        `?region=17:1-100&tracks=graph:${graph},read:${reads}`,
        '--legend',
      ]),
    ])
    expect(flags === link).toBe(true)
  }, 60_000)

  it.concurrent('cuts a walk file with --context bp past the region, as a link with context= does, and with 1000 without it', async () => {
    const graph = 'exampleData/hprc-chrM.GRCh38.walks.gz'
    const link = `?region=GRCh38%23chrM:2000-2100&tracks=graph:${graph}`
    const flags = ['--graph', graph, '--region', 'GRCh38#chrM:2000-2100']
    const [bare, narrow, linked, overridden, preset] = await Promise.all([
      render('context-default', flags),
      render('context-flag', [...flags, '--context', '100']),
      render('context-link', ['--url', `${link}&context=100`]),
      render('context-over', [
        '--url',
        `${link}&context=0`,
        '--context',
        '100',
      ]),
      render('context-preset', [...flags, '--context', '1000']),
    ])
    const nodes = (svg: string) => svg.match(/data-node=/g)?.length ?? 0
    expect(nodes(narrow)).toBeGreaterThan(0)
    expect(nodes(narrow)).toBeLessThan(nodes(bare))
    expect(linked === narrow).toBe(true)
    expect(overridden === narrow).toBe(true)
    expect(preset === bare).toBe(true)
  }, 60_000)

  it.concurrent('folds variants under a fold step, drawing no reads and saying so', async () => {
    const out = path.join(outDir, 'folded.svg')
    const { stderr } = await run(
      process.execPath,
      [
        '--experimental-strip-types',
        path.join(REPO, 'scripts', 'tubemap-cli.ts'),
        '--graph',
        'exampleData/internal/snp1kg-BRCA1.17.walks.gz',
        '--reads',
        'exampleData/internal/NA12878-BRCA1.sorted.gam',
        '--region',
        '17:1-1000',
        '--spec',
        '{"transform":[{"type":"fold","threshold":50},{"type":"merge"}]}',
        '--out',
        out,
      ],
      { cwd: REPO },
    )
    const svg = await readFile(out, 'utf8')

    expect(stderr).toContain('folded 102 nodes to 1, keeping 0 variant(s)')
    expect(stderr).toContain('1,401 read(s) are not drawn')
    expect(svg.match(/data-node=/g)).toHaveLength(1)
  }, 60_000)

  it.concurrent("draws a spec from --spec-file as from a link's spec=", async () => {
    const file = path.join(outDir, 'log.json')
    await writeFile(file, LOG_WIDTH)
    const tracks =
      'tracks=graph:exampleData/backward.fwd.walks.gz&region=fwd:1-100'
    const [fromFile, linked, unstated] = await Promise.all([
      render('spec-file', ['--url', `?${tracks}`, '--spec-file', file]),
      render('spec-link', [
        '--url',
        `?${tracks}&spec=${encodeURIComponent(LOG_WIDTH)}`,
      ]),
      render('spec-unstated', ['--url', `?${tracks}`]),
    ])
    expect(fromFile === linked).toBe(true)
    expect(fromFile === unstated).toBe(false)
  }, 60_000)

  it.concurrent('refuses a spec that does not read, naming each problem, and draws nothing', async () => {
    const out = path.join(outDir, 'refused.svg')
    const failure = await run(
      process.execPath,
      [
        '--experimental-strip-types',
        path.join(REPO, 'scripts', 'tubemap-cli.ts'),
        '--graph',
        'exampleData/backward.fwd.walks.gz',
        '--region',
        'fwd:1-100',
        '--spec',
        '{"haplotypes":{"stat":"band"},"reads":{"stat":"coarsen"}}',
        '--out',
        out,
      ],
      { cwd: REPO },
    ).catch((error: unknown) => error)

    expect(failure).toMatchObject({ code: 1 })
    expect(failure).toHaveProperty(
      'stderr',
      expect.stringContaining(
        '--spec is not a view spec:\n  haplotypes is no key of the spec, which takes transform, nodes, labels, tubes, reads, facet, encoding\n  reads.stat is "coarsen", where it takes one of "identity", "band"',
      ),
    )
    await expect(readFile(out, 'utf8')).rejects.toThrow('ENOENT')
  }, 60_000)

  it.concurrent('names haplotypes from --haplotype-index', async () => {
    const graph = [
      '--graph',
      'exampleData/hprc-chrM.gbz.db',
      '--region',
      'GRCh38#chrM:1-200',
    ]
    const [indexed, unindexed] = await Promise.all([
      render('chrM-indexed', [
        ...graph,
        '--haplotype-index',
        'exampleData/hprc-chrM.haplotype-index.db',
      ]),
      render('chrM-unindexed', graph),
    ])
    expect(indexed).toContain('HG00438')
    expect(unindexed).not.toContain('HG00438')
  }, 60_000)
})
