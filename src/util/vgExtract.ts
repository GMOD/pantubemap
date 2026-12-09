// Turns vg-json graphs and reads into the tube map's input nodes and tracks
import { forward, reverse } from '@jbrowse/tubemap-core'

import type { Mismatch, ReadSequenceEntry } from '@jbrowse/tubemap-core'

// vg is permissive (mixes string/number, sometimes omits fields) so these
// describe the loose shape read here
export interface VgEdit {
  from_length?: number
  to_length?: number
  sequence?: string
}

export interface VgPosition {
  node_id: number | string
  is_reverse?: boolean
  offset?: number | string
}

export interface VgMapping {
  edit: VgEdit[]
  // cigar_string only needs `edit`
  position?: VgPosition
}

export interface VgPath {
  mapping: VgMapping[]
  name?: string
  count?: number
  indexOfFirstBase?: number | string
}

export interface VgNode {
  id: number | string
  sequence?: string
  sequenceLength?: number
  lengthOnly?: boolean
}

export interface VgRead {
  path?: VgPath
  name?: string
  mapping_quality?: number
  is_secondary?: boolean
  is_reverse?: boolean
  sample_name?: string | null
  read_group?: string | null
  score?: number
}

export interface VgJson {
  node: VgNode[]
  path: VgPath[]
}

interface ExtractedVgNode {
  name: string
  sequenceLength: number
  seq?: string
  lengthOnly?: boolean
}

export function vgExtractNodes(
  vg: Pick<VgJson, 'node'>,
  nameMap: Record<string, string> = {},
) {
  return vg.node.map((node): ExtractedVgNode => {
    const id = `${node.id}`
    return {
      name: nameMap[id] ?? id,
      sequenceLength: node.sequenceLength ?? node.sequence?.length ?? 0,
      seq: node.sequence,
      ...(node.lengthOnly === true && { lengthOnly: true }),
    }
  })
}

interface ExtractedVgTrack {
  id: number
  sequence: string[]
  isCompletelyReverse: boolean
  count?: number
  sourceTrackID: number
  name?: string
  indexOfFirstBase?: number
}

// A walk file's walks as flat arrays, which cross from the worker to the page
// by transfer: walk `p` takes `offsets[p]` to `offsets[p + 1]` of `steps`, each
// an index into the graph's nodes
export interface PackedWalks {
  names: string[]
  starts: number[]
  counts?: number[]
  offsets: Int32Array
  steps: Int32Array
  reversed: Uint8Array
}

export interface PackedGraph {
  node: VgNode[]
  walks: PackedWalks
}

interface WalkSequence {
  sequence: string[]
  isCompletelyReverse: boolean
  name?: string
  count?: number
  indexOfFirstBase?: number | string
}

// A completely reverse path is laid out forward, back to front
function pathSequences(vg: VgJson): WalkSequence[] {
  return vg.path.map(path => {
    const steps = path.mapping.map(({ position }) => ({
      node: `${position!.node_id}`,
      reversed: position!.is_reverse === true,
    }))
    const isCompletelyReverse = steps.every(step => step.reversed)
    return {
      sequence: isCompletelyReverse
        ? steps.map(step => forward(step.node)).toReversed()
        : steps.map(step => (step.reversed ? reverse(step.node) : step.node)),
      isCompletelyReverse,
      name: path.name,
      count: path.count,
      indexOfFirstBase: path.indexOfFirstBase,
    }
  })
}

function packedSequences({ node, walks }: PackedGraph): WalkSequence[] {
  const names = node.map(({ id }) => `${id}`)
  const reversedNames = names.map(reverse)
  return walks.names.map((name, p) => {
    const from = walks.offsets[p] ?? 0
    const to = walks.offsets[p + 1] ?? from
    const flags = walks.reversed.subarray(from, to)
    const steps = Array.from(walks.steps.subarray(from, to))
    const isCompletelyReverse = flags.every(flag => flag === 1)
    return {
      sequence: isCompletelyReverse
        ? steps.map(i => names[i] ?? '').toReversed()
        : steps.map(
            (i, s) => (flags[s] === 1 ? reversedNames[i] : names[i]) ?? '',
          ),
      isCompletelyReverse,
      name,
      count: walks.counts?.[p],
      indexOfFirstBase: walks.starts[p],
    }
  })
}

export function vgExtractTracks(
  vg: VgJson | PackedGraph,
  pathSourceTrackId: number,
  haplotypeSourceTrackID: number,
) {
  const walks = 'walks' in vg ? packedSequences(vg) : pathSequences(vg)
  return walks.map((walk, index) => {
    const track: ExtractedVgTrack = {
      id: index,
      sequence: walk.sequence,
      isCompletelyReverse: walk.isCompletelyReverse,
      // Haplotypes have names starting with "thread_"
      sourceTrackID: walk.name?.startsWith('thread_')
        ? haplotypeSourceTrackID
        : pathSourceTrackId,
    }
    // vg lists a frequency for non-haplotype paths too, which keeps them a
    // normal width; without a count the layout uses the default width. See
    // <https://github.com/vgteam/vg/blob/6b34cd50e851eb9a91be3a605e040c9be1d4b78e/src/haplotype_extracter.cpp#L52-L55>.
    if (walk.count !== undefined) {
      track.count = walk.count
    }
    if (walk.name !== undefined) {
      track.name = walk.name
    }
    if (walk.indexOfFirstBase !== undefined) {
      track.indexOfFirstBase = Number(walk.indexOfFirstBase)
    }
    return track
  })
}

type CigarOp = 'M' | 'I' | 'D'
type CigarToken = number | CigarOp

export function cigar_string(readPath: VgPath) {
  const cigar: CigarToken[] = []
  for (const mapping of readPath.mapping) {
    for (const edit of mapping.edit) {
      const from = edit.from_length
      const to = edit.to_length
      if (from !== undefined && from === to) {
        append_cigar_operation(from, 'M', cigar)
      } else if (from !== undefined && to !== undefined && from > to) {
        if (to) {
          append_cigar_operation(to, 'M', cigar)
        }
        append_cigar_operation(from - to, 'D', cigar)
      } else if (from !== undefined && to !== undefined && from < to) {
        if (from) {
          append_cigar_operation(from, 'M', cigar)
        }
        append_cigar_operation(to - from, 'I', cigar)
      } else if (from !== undefined && from !== 0 && to === undefined) {
        append_cigar_operation(from, 'D', cigar)
      } else if (from === undefined && to !== undefined && to !== 0) {
        append_cigar_operation(to, 'I', cigar)
      }
    }
  }
  return cigar.join('')
}

function append_cigar_operation(
  length: number,
  operator: CigarOp,
  cigar: CigarToken[],
) {
  const last_operation = cigar[cigar.length - 1]
  const last_length = cigar[cigar.length - 2]
  if (last_operation === operator && typeof last_length === 'number') {
    cigar[cigar.length - 2] = last_length + length
  } else {
    cigar.push(length, operator)
  }
}

interface ExtractedVgRead {
  id: number
  sourceTrackID: number
  sequence: string[]
  sequenceNew: ReadSequenceEntry[]
  type: 'read'
  count?: number
  name?: string
  firstNodeOffset: number
  finalNodeCoverLength: number
  mapping_quality: number
  is_secondary: boolean
  sample_name: string | null
  read_group: string | null
  cigar_string: string
  score: number
}

function editMismatches(edits: VgEdit[], offset: number) {
  const mismatches: Mismatch[] = []
  let posWithinNode = offset
  for (const edit of edits) {
    if (edit.to_length !== undefined && edit.from_length === undefined) {
      mismatches.push({
        type: 'insertion',
        pos: posWithinNode,
        seq: edit.sequence,
      })
    } else if (edit.to_length === undefined && edit.from_length !== undefined) {
      mismatches.push({
        type: 'deletion',
        pos: posWithinNode,
        length: edit.from_length,
      })
    } else if (edit.sequence !== undefined) {
      mismatches.push({
        type: 'substitution',
        pos: posWithinNode,
        seq: edit.sequence,
      })
    }
    if (edit.from_length !== undefined) {
      posWithinNode += edit.from_length
    }
  }
  return mismatches
}

// The reads, clipped to the given nodes, as tracks with ids after myTracks'
// and idOffset, all of the given source. A read that visits none of the nodes
// is dropped.
export function vgExtractReads(
  myNodes: { name: string }[],
  myTracks: { id: number }[],
  myReads: VgRead[],
  idOffset: number,
  sourceTrackID: number,
) {
  const extracted: ExtractedVgRead[] = []
  const nodeNames = new Set(myNodes.map(node => node.name))

  for (const read of myReads) {
    const { path } = read
    if (path) {
      const sequence: string[] = []
      const sequenceNew: ReadSequenceEntry[] = []
      let firstMapping: VgMapping | undefined
      let lastMapping: VgMapping | undefined
      for (const mapping of path.mapping) {
        const { position } = mapping
        if (position !== undefined) {
          const nodeIdStr = `${position.node_id}`
          if (nodeNames.has(nodeIdStr)) {
            let offset = 0
            const nodeName =
              position.is_reverse === true ? reverse(nodeIdStr) : nodeIdStr
            sequence.push(nodeName)
            if (firstMapping === undefined) {
              firstMapping = mapping
              if (position.offset !== undefined) {
                const parsed =
                  typeof position.offset === 'number'
                    ? position.offset
                    : parseInt(position.offset, 10)
                position.offset = parsed
                offset = parsed
              }
            }
            lastMapping = mapping
            sequenceNew.push({
              nodeName,
              mismatches: editMismatches(mapping.edit, offset),
            })
          }
        }
      }
      if (firstMapping !== undefined && lastMapping !== undefined) {
        const firstNodeOffset =
          firstMapping.position?.offset !== undefined
            ? Number(firstMapping.position.offset)
            : 0
        const finalNodeCoverLength = lastMapping.edit.reduce(
          (length, edit) => length + (edit.from_length ?? 0),
          lastMapping.position?.offset !== undefined
            ? Number(lastMapping.position.offset)
            : 0,
        )
        const track: ExtractedVgRead = {
          id: myTracks.length + extracted.length + idOffset,
          sourceTrackID,
          sequence,
          sequenceNew,
          type: 'read',
          firstNodeOffset,
          finalNodeCoverLength,
          mapping_quality: read.mapping_quality ?? 0,
          is_secondary: read.is_secondary ?? false,
          sample_name: read.sample_name ?? null,
          read_group: read.read_group ?? null,
          cigar_string: cigar_string(path),
          score: read.score ?? 0,
        }
        if (path.count !== undefined) {
          track.count = path.count
        }
        if (read.name !== undefined) {
          track.name = read.name
        }
        extracted.push(track)
      }
    }
  }
  return extracted
}
