import type { GeneModel } from './geneFiles.ts'
import type { Branch } from '@jbrowse/graph-fold'

interface Span {
  refStart: number
  refEnd: number
}

type Relation = 'contains' | 'overlaps' | 'within'

// An insertion is a point between two bases, inside a gene only when it falls
// between two of the gene's own
function relation(gene: GeneModel, { refStart, refEnd }: Span) {
  const point = refStart === refEnd
  const touches = point
    ? gene.start < refStart && refStart < gene.end
    : gene.start < refEnd && refStart < gene.end
  return !touches
    ? undefined
    : !point && refStart <= gene.start && gene.end <= refEnd
      ? 'contains'
      : gene.start <= refStart && refEnd <= gene.end
        ? 'within'
        : 'overlaps'
}

const RANK: Record<Relation, number> = { contains: 2, overlaps: 1, within: 0 }

const VERBS: Record<
  'deletion' | 'inversion' | 'replacement' | 'other',
  Record<'contains' | 'overlaps', string>
> = {
  deletion: { contains: 'deletes', overlaps: 'cuts' },
  inversion: { contains: 'inverts', overlaps: 'breaks' },
  replacement: { contains: 'replaces', overlaps: 'cuts' },
  other: { contains: 'spans', overlaps: 'overlaps' },
}

function verbsFor({ kind, insertedBp, deletedBp }: Branch) {
  return kind === 'deletion' || kind === 'inversion'
    ? VERBS[kind]
    : insertedBp > 0 && deletedBp > 0
      ? VERBS.replacement
      : VERBS.other
}

const hitsExon = (gene: GeneModel, { refStart, refEnd }: Span) =>
  gene.exons.some(e =>
    refStart === refEnd
      ? e.start < refStart && refStart < e.end
      : e.start < refEnd && refStart < e.end,
  )

const NAMES_SHOWN = 4

function nameList(names: string[]) {
  return names.length > NAMES_SHOWN
    ? `${names.slice(0, NAMES_SHOWN).join(', ')} and ${names.length - NAMES_SHOWN} more`
    : names.join(', ')
}

// What a branch does to the genes under it, in words for its label: `deletes
// CFHR3, CFHR1`, `breaks FLNA`, `in an intron of EMD`. A cluster's alleles
// each count, so genes between dispersed alleles are not claimed, and a gene is
// named by the most any of them does to it, an exon hit before an intron.
// Undefined where it touches none.
export function geneEffects(branch: Branch, genes: readonly GeneModel[]) {
  const spans: Span[] = branch.alleles?.length ? branch.alleles : [branch]
  const verbs = verbsFor(branch)
  const phrases = new Map<string, string[]>()
  for (const gene of genes.toSorted((a, b) => a.start - b.start)) {
    const found = spans
      .map(span => ({ span, how: relation(gene, span) }))
      .filter(
        (hit): hit is { span: Span; how: Relation } => hit.how !== undefined,
      )
      .toSorted(
        (a, b) =>
          RANK[b.how] - RANK[a.how] ||
          Number(hitsExon(gene, b.span)) - Number(hitsExon(gene, a.span)),
      )[0]
    if (found !== undefined) {
      const phrase =
        found.how === 'within'
          ? hitsExon(gene, found.span)
            ? 'in an exon of'
            : 'in an intron of'
          : verbs[found.how]
      phrases.set(phrase, [...(phrases.get(phrase) ?? []), gene.name])
    }
  }
  return phrases.size === 0
    ? undefined
    : [...phrases]
        .map(([phrase, names]) => `${phrase} ${nameList(names)}`)
        .join(' · ')
}
