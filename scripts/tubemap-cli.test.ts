// @vitest-environment node

import { execFile } from 'node:child_process'
import { createServer } from 'node:http'
import {
  copyFile,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from 'node:fs/promises'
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
        '--spec is not a view spec:\n  haplotypes is no key of the spec, which takes transform, nodes, labels, tubes, walks, reads, facet, encoding\n  reads.stat is "coarsen", where it takes one of "identity", "band"',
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

  describe('--unabridged', () => {
    const ABRIDGED = [
      '--graph',
      'exampleData/ecoli_pggb_abridged.K12.walks.gz',
      '--region',
      'K12#1#chr:1004500-1004961',
    ]
    const attempt = (name: string, args: string[]) =>
      run(
        process.execPath,
        [
          '--experimental-strip-types',
          path.join(REPO, 'scripts', 'tubemap-cli.ts'),
          ...ABRIDGED,
          ...args,
          '--out',
          path.join(outDir, `${name}.svg`),
        ],
        { cwd: REPO },
      ).catch((error: unknown) => error)

    it.concurrent('notes the haplotypes drawn as length only where it reads none, and draws those it names alone in full', async () => {
      const [none, only] = await Promise.all([
        attempt('unabridged-none', ['--unabridged', 'none']),
        attempt('unabridged-only', ['--unabridged', 'only:IAI39']),
      ])
      expect(none).toHaveProperty(
        'stderr',
        expect.stringContaining(
          'note: 2 of 4 haplotypes are drawn as length only (IAI39#1 and 1 other). --unabridged IAI39#1 reads the ones you name.',
        ),
      )
      expect(only).toHaveProperty(
        'stderr',
        expect.stringContaining(
          'note: 1 of 4 haplotypes is drawn as length only (Sakai#1). --unabridged Sakai#1 reads the ones you name.',
        ),
      )
    }, 60_000)

    it.concurrent('refuses a name that no haplotype in the region has, and draws nothing', async () => {
      const failure = await attempt('unabridged-unmatched', [
        '--unabridged',
        'IAI93',
      ])
      expect(failure).toMatchObject({ code: 1 })
      expect(failure).toHaveProperty(
        'stderr',
        expect.stringContaining(
          'No haplotype over K12#1#chr:1004500-1004961 matches "IAI93" in unabridged: name each by sample (',
        ),
      )
      await expect(
        readFile(path.join(outDir, 'unabridged-unmatched.svg'), 'utf8'),
      ).rejects.toThrow('ENOENT')
    }, 60_000)
  })

  describe('--colors', () => {
    const flags = [
      '--graph',
      'exampleData/hprc-chrM.GRCh38.walks.gz',
      '--region',
      'GRCh38#chrM:560-700',
      '--context',
      '0',
    ]
    const link = `?region=${encodeURIComponent('GRCh38#chrM:560-700')}&context=0&tracks=graph:exampleData/hprc-chrM.GRCh38.walks.gz`

    it.concurrent("draws in the palettes a link's colors= names, and over a link's colors=", async () => {
      const [flag, linked, overridden, bare] = await Promise.all([
        render('colors-flag', [...flags, '--colors', 'greys/plainColors']),
        render('colors-link', ['--url', `${link}&colors=greys/plainColors`]),
        render('colors-over', [
          '--url',
          `${link}&colors=reds/blues`,
          '--colors',
          'greys/plainColors',
        ]),
        render('colors-none', flags),
      ])
      expect(flag === linked).toBe(true)
      expect(overridden === linked).toBe(true)
      expect(flag === bare).toBe(false)
    }, 60_000)

    it.concurrent('refuses palettes it does not know', async () => {
      const failure = await run(
        process.execPath,
        [
          '--experimental-strip-types',
          path.join(REPO, 'scripts', 'tubemap-cli.ts'),
          ...flags,
          '--colors',
          'grays/plainColors',
          '--out',
          path.join(outDir, 'colors-refused.svg'),
        ],
        { cwd: REPO },
      ).catch((error: unknown) => error)
      expect(failure).toMatchObject({ code: 1 })
      expect(failure).toHaveProperty(
        'stderr',
        expect.stringContaining(
          '--colors grays/plainColors does not name the palettes of a file drawn',
        ),
      )
    }, 60_000)
  })

  describe('--nodes', () => {
    const TOXO = 'exampleData/toxo-mt-paper/toxo-mt-paper.circle7.walks.gz'
    const NAMES = 'exampleData/toxo-mt-paper/node-labels.tsv'
    const BY_LABEL = JSON.stringify({
      transform: [],
      labels: { nodes: { field: 'label' } },
    })
    const flags = ['--graph', TOXO, '--region', 'circle7:1-1959']
    const labels = (svg: string) =>
      [
        ...svg.matchAll(
          /class="node-label-group"[^>]*>(?:<rect[^>]*\/>)?<text[^>]*>([^<]*)</g,
        ),
      ].map(([, label]) => label)

    it.concurrent("labels each node with its block from a node table, as a link's nodes= does", async () => {
      const [flag, linked] = await Promise.all([
        render('nodes-flag', [...flags, '--nodes', NAMES, '--spec', BY_LABEL]),
        render('nodes-link', [
          '--url',
          `?tracks=graph:${TOXO}&region=circle7:1-1959&nodes=${NAMES}&spec=${encodeURIComponent(BY_LABEL)}`,
        ]),
      ])
      expect(labels(flag)).toEqual(expect.arrayContaining(['J', 'E', 'A', 'T']))
      expect(labels(flag)).not.toContain('11')
      expect(linked === flag).toBe(true)
    }, 60_000)

    it.concurrent('warns and labels nothing by a column the table lacks', async () => {
      const out = path.join(outDir, 'nodes-missing.svg')
      const { stderr } = await run(
        process.execPath,
        [
          '--experimental-strip-types',
          path.join(REPO, 'scripts', 'tubemap-cli.ts'),
          ...flags,
          '--nodes',
          NAMES,
          '--spec',
          JSON.stringify({ labels: { nodes: { field: 'block' } } }),
          '--out',
          out,
        ],
        { cwd: REPO },
      )
      expect(stderr).toContain(
        `warning: nodes are not labelled: the node table`,
      )
      expect(stderr).toContain('has no column "block"; it has "label"')
      expect(labels(await readFile(out, 'utf8'))).toEqual([])
    }, 60_000)
  })

  describe('--genes', () => {
    const CHRM = 'exampleData/hprc-chrM.GRCh38.walks.gz'
    const REGION = 'GRCh38#chrM:560-1700'
    const GFF3 = 'exampleData/genes/chrM.gff3'
    const flags = ['--graph', CHRM, '--region', REGION, '--context', '0']
    const link = `?region=${encodeURIComponent(REGION)}&context=0&tracks=graph:${CHRM}`
    const geneNames = (svg: string) => [...new Set(svg.match(/MT-[A-Z0-9]+/g))]

    const fails = (args: string[]) =>
      run(
        process.execPath,
        [
          '--experimental-strip-types',
          path.join(REPO, 'scripts', 'tubemap-cli.ts'),
          ...args,
          '--out',
          path.join(outDir, 'genes-refused.svg'),
        ],
        { cwd: REPO },
      ).catch((error: unknown) => error)

    it.concurrent('draws a GFF3 file relative to the working directory as a bgzipped BED read through its index, and not at all without the flag', async () => {
      const [gff3, bed, bare] = await Promise.all([
        render(
          'genes-gff3',
          [
            '--graph',
            path.join(REPO, CHRM),
            '--region',
            REGION,
            '--context',
            '0',
            '--genes',
            path.relative(outDir, path.join(REPO, GFF3)),
          ],
          outDir,
        ),
        render('genes-bed', [
          ...flags,
          '--genes',
          'exampleData/genes/chrM.bed.gz',
        ]),
        render('genes-none', flags),
      ])
      expect(geneNames(gff3)).toEqual(['MT-TF', 'MT-RNR1', 'MT-TV'])
      expect(gff3 === bed).toBe(true)
      expect(geneNames(bare)).toEqual([])
    }, 60_000)

    it.concurrent("draws what a link's genes= draws, and over a link's genes=", async () => {
      const gff3 = await readFile(path.join(REPO, GFF3), 'utf8')
      const server = createServer((request, response) => {
        response.end(
          request.url === '/chrM.gff3' ? gff3 : gff3.replaceAll('MT-', 'XX-'),
        )
      })
      await new Promise<void>(resolve => {
        server.listen(0, '127.0.0.1', resolve)
      })
      const address = server.address()
      const origin =
        address !== null && typeof address === 'object'
          ? `http://127.0.0.1:${address.port}`
          : ''
      try {
        const [flag, linked, hosted, overridden] = await Promise.all([
          render('genes-flag', [...flags, '--genes', GFF3]),
          render('genes-link', ['--url', `${link}&genes=${origin}/chrM.gff3`]),
          render('genes-url', [...flags, '--genes', `${origin}/chrM.gff3`]),
          render('genes-over', [
            '--url',
            `${link}&genes=${origin}/other.gff3`,
            '--genes',
            GFF3,
          ]),
        ])
        expect(geneNames(flag)).toEqual(['MT-TF', 'MT-RNR1', 'MT-TV'])
        expect(linked === flag).toBe(true)
        expect(hosted === flag).toBe(true)
        expect(overridden === flag).toBe(true)
      } finally {
        server.close()
      }
    }, 60_000)

    it.concurrent('warns and draws the map where the file names no contig of the reference', async () => {
      const file = path.join(outDir, 'elsewhere.bed')
      const out = path.join(outDir, 'genes-elsewhere.svg')
      await writeFile(file, 'chr9\t576\t647\tMT-TF\t0\t+\n')
      const { stderr } = await run(
        process.execPath,
        [
          '--experimental-strip-types',
          path.join(REPO, 'scripts', 'tubemap-cli.ts'),
          ...flags,
          '--genes',
          file,
          '--out',
          out,
        ],
        { cwd: REPO },
      )
      expect(stderr).toContain(
        'warning: genes are not drawn: elsewhere.bed names no chrM or M or MT',
      )
      expect(geneNames(await readFile(out, 'utf8'))).toEqual([])
    }, 60_000)

    it.concurrent('refuses a file that is not there, and a bgzipped one with no index beside it', async () => {
      const unindexed = path.join(outDir, 'unindexed.bed.gz')
      await copyFile(
        path.join(REPO, 'exampleData/genes/chrM.bed.gz'),
        unindexed,
      )
      const [missing, bare] = await Promise.all([
        fails([...flags, '--genes', path.join(outDir, 'nope.gff3')]),
        fails([...flags, '--genes', unindexed]),
      ])
      expect(missing).toMatchObject({ code: 1 })
      expect(missing).toHaveProperty(
        'stderr',
        expect.stringContaining(
          `no such file: ${path.join(outDir, 'nope.gff3')}`,
        ),
      )
      expect(bare).toMatchObject({ code: 1 })
      expect(bare).toHaveProperty(
        'stderr',
        expect.stringContaining(
          'is bgzipped and has no .tbi or .csi index beside it',
        ),
      )
    }, 60_000)
  })
})
