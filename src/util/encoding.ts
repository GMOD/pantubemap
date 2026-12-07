// The aesthetic mapping: which scale each mark's color and opacity come from,
// laid out as one table. The renderer reads a drawn track's channels off it,
// and the legend reads the rows keying each loaded file off the same entries,
// so the key can't disagree with the picture.
import { isBandId } from '@jbrowse/tubemap-core'

import {
  type AlphaScale,
  type ColorScale,
  type DrawnTrack,
  liftScale,
  type Mark,
  mappingQualityAlphaScale,
  mappingQualityColorScale,
  pathScale,
  type Palettes,
  type ReadGroupColor,
  readGroupScale,
  referenceScale,
  shareScale,
  strandScale,
} from './scales.ts'

import type { ReadColorField, readEncoding } from './viewSpec.ts'
import type { ColorableTrack } from '@jbrowse/tubemap-core'

export type { DrawnTrack, Mark } from './scales.ts'

// What a read's color and opacity show, as the view spec names them
export type ReadEncoding = ReturnType<typeof readEncoding>

// The view's coloring: which fields encode a read, and what the scales take
export interface Coloring {
  read: ReadEncoding
  readGroups?: readonly ReadGroupColor[]
  otherReadsColor?: string
  ignoreStrand?: boolean
}

// A read group as the renderer holds it, with the reads that belong to it
export interface ReadGroupMembers extends ReadGroupColor {
  reads?: ReadonlySet<string>
}

// The reference is whichever track sits first in the input, which
// moveTrackToFirstPosition can change.
export function markOf(
  track: ColorableTrack,
  referenceId: number | undefined,
): Mark {
  if (track.haplotypeShare !== undefined) {
    return 'haplotypeBand'
  } else if (isBandId(track.id)) {
    return 'readBand'
  } else if (track.type === 'read') {
    return 'read'
  } else {
    return track.id === referenceId ? 'reference' : 'path'
  }
}

// Last group wins on overlap
function groupOf(
  name: string | undefined,
  groups: readonly ReadGroupMembers[],
): number | undefined {
  if (name === undefined) {
    return undefined
  }
  for (let i = groups.length - 1; i >= 0; i--) {
    if (groups[i]!.reads?.has(name)) {
      return i
    }
  }
  return undefined
}

// The layout's track, projected onto what the scales read
// `lifted` holds the names of the lifted haplotypes, unset where none is
export function drawnTrack(
  track: ColorableTrack,
  referenceId: number | undefined,
  groups: readonly ReadGroupMembers[],
  lifted?: ReadonlySet<string>,
): DrawnTrack {
  const mark = markOf(track, referenceId)
  const walk = mark === 'reference' || mark === 'path'
  const group = mark === 'read' ? groupOf(track.name, groups) : undefined
  return {
    mark,
    source: track.sourceTrackID,
    id: track.id,
    reverse: track.is_reverse === true,
    ...(track.name === undefined ? {} : { name: track.name }),
    ...(track.mapping_quality === undefined
      ? {}
      : { mappingQuality: track.mapping_quality }),
    ...(group === undefined ? {} : { group }),
    ...(track.haplotypeShare === undefined
      ? {}
      : { share: track.haplotypeShare }),
    ...(walk && lifted !== undefined
      ? { lifted: lifted.has(track.name ?? '') }
      : {}),
  }
}

// The channels one mark is drawn through: opacity only where something sets it
export interface Aesthetics {
  color: ColorScale
  alpha?: AlphaScale
}

export type Encoding = Record<Mark, Aesthetics>

function readColorScale(coloring: Coloring, strand: ColorScale): ColorScale {
  const scales: Record<ReadColorField, ColorScale> = {
    read_set: readGroupScale(
      coloring.readGroups ?? [],
      coloring.otherReadsColor ?? 'greys',
    ),
    mapping_quality: mappingQualityColorScale,
    strand,
  }
  return scales[coloring.read.color.field]
}

// What each mark is drawn with, under one file's palettes and the view's
// coloring. A band stands for many reads or haplotypes, so a read group or a
// mapping quality, which belong to one read, don't color it: a haplotype band
// takes its share of the haplotypes, a read band its strand.
export function encodingFor(palettes: Palettes, coloring: Coloring): Encoding {
  const ignoreStrand = coloring.ignoreStrand ?? false
  const strand = strandScale(palettes, ignoreStrand)
  return {
    reference: { color: liftScale(referenceScale(palettes)) },
    path: { color: liftScale(pathScale(palettes)) },
    read: {
      color: readColorScale(coloring, strand),
      ...(coloring.read.opacity?.field === 'mapping_quality'
        ? { alpha: mappingQualityAlphaScale }
        : {}),
    },
    readBand: { color: strand },
    haplotypeBand: { color: shareScale(ignoreStrand) },
  }
}
