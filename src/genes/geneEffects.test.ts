import { geneEffects } from './geneEffects.ts'

import type { GeneModel } from './geneFiles.ts'
import type { Branch } from '@jbrowse/graph-fold'

const gene = (
  name: string,
  start: number,
  end: number,
  exons = [{ start, end }],
): GeneModel => ({ name, refName: 'chr1', start, end, strand: 1, exons })

const branch = (fields: Partial<Branch>): Branch => ({
  kind: 'deletion',
  form: 'detour',
  insertedBp: 0,
  deletedBp: 0,
  refStart: 0,
  refEnd: 0,
  haplotypes: 1,
  tracks: [],
  anchored: true,
  nodes: [],
  ...fields,
})

// CFH ends inside the CFHR3–CFHR1 deletion's window and the two genes lie
// wholly inside it
const CFHR = [
  gene('CFH', 196_652_042, 196_747_504),
  gene('CFHR3', 196_774_839, 196_795_407),
  gene('CFHR1', 196_819_730, 196_832_189),
]

describe('geneEffects', () => {
  it('names the genes a deletion removes whole', () => {
    expect(
      geneEffects(branch({ refStart: 196_747_000, refEnd: 196_840_000 }), CFHR),
    ).toBe('cuts CFH · deletes CFHR3, CFHR1')
  })

  it('says an inversion inverts the genes it holds and breaks the one a breakpoint falls in', () => {
    expect(
      geneEffects(
        branch({
          kind: 'inversion',
          form: 'inversion',
          refStart: 100,
          refEnd: 500,
        }),
        [gene('A', 150, 300), gene('B', 450, 900)],
      ),
    ).toBe('inverts A · breaks B')
  })

  it('tells an exon from an intron for a variant inside a gene', () => {
    const exonic = gene('E', 0, 1000, [
      { start: 0, end: 100 },
      { start: 900, end: 1000 },
    ])
    expect(geneEffects(branch({ refStart: 400, refEnd: 500 }), [exonic])).toBe(
      'in an intron of E',
    )
    expect(geneEffects(branch({ refStart: 50, refEnd: 60 }), [exonic])).toBe(
      'in an exon of E',
    )
  })

  it('places an insertion, a point on the reference, in the gene around it and not one it borders', () => {
    expect(
      geneEffects(
        branch({
          kind: 'insertion',
          insertedBp: 300,
          refStart: 50,
          refEnd: 50,
        }),
        [gene('A', 0, 100), gene('B', 50, 60), gene('C', 100, 200)],
      ),
    ).toBe('in an exon of A')
  })

  it('says a replacement replaces, and a repeat spans', () => {
    const span = { refStart: 0, refEnd: 100 }
    const inside = [gene('A', 10, 20)]
    expect(
      geneEffects(
        branch({ kind: 'other', insertedBp: 50, deletedBp: 100, ...span }),
        inside,
      ),
    ).toBe('replaces A')
    expect(
      geneEffects(branch({ kind: 'other', form: 'repeat', ...span }), inside),
    ).toBe('spans A')
  })

  it("claims only the genes a cluster's alleles reach, not those between them", () => {
    expect(
      geneEffects(
        branch({
          refStart: 0,
          refEnd: 1000,
          alleles: [
            {
              refStart: 0,
              refEnd: 100,
              insertedBp: 0,
              deletedBp: 100,
              haplotypes: 1,
            },
            {
              refStart: 900,
              refEnd: 1000,
              insertedBp: 0,
              deletedBp: 100,
              haplotypes: 1,
            },
          ],
        }),
        [gene('Edge', 10, 20), gene('Middle', 400, 600)],
      ),
    ).toBe('deletes Edge')
  })

  it('says an exon is hit where any allele hits one, whichever comes first', () => {
    const exonic = gene('E', 0, 1000, [{ start: 500, end: 520 }])
    const allele = (refStart: number, refEnd: number) => ({
      refStart,
      refEnd,
      insertedBp: 0,
      deletedBp: refEnd - refStart,
      haplotypes: 1,
    })
    const intronic = allele(400, 500)
    const reaching = allele(400, 510)
    for (const alleles of [
      [intronic, reaching],
      [reaching, intronic],
    ]) {
      expect(
        geneEffects(branch({ refStart: 400, refEnd: 510, alleles }), [exonic]),
      ).toBe('in an exon of E')
    }
  })

  it('shortens a long list and names nothing for a branch clear of every gene', () => {
    const many = ['A', 'B', 'C', 'D', 'E', 'F'].map((name, i) =>
      gene(name, i * 10, i * 10 + 5),
    )
    expect(geneEffects(branch({ refStart: 0, refEnd: 100 }), many)).toBe(
      'deletes A, B, C, D and 2 more',
    )
    expect(
      geneEffects(branch({ refStart: 1000, refEnd: 2000 }), many),
    ).toBeUndefined()
  })
})
