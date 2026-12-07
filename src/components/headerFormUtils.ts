import {
  convertRegionToRangeRegion,
  trackColorOf,
  parseRegion,
} from '../common.ts'
import { statedUnabridged } from '../util/unabridged.ts'

export const dataTypes = {
  BUILT_IN: 'built-in',
  CUSTOM_FILES: 'mounted files',
  EXAMPLES: 'examples',
} as const
import type {
  AvailableTrack,
  FolderManifest,
  RegionInfo,
  Track,
  Tracks,
  ViewTarget,
} from '../Types.ts'

// Return true if file is set to a string file name or URL, and false if it is
// falsey or the "none" sentinel.
export function isSet(file: string | undefined | null): file is string {
  return !!file && file !== 'none'
}

// Stringly-typed key for tracks (no tuple in JS).
function makeKey(track: Track | AvailableTrack) {
  return `${track.trackType}|${track.trackFile ?? ''}`
}

export function makeAvailableTrackSet(availableTracks: AvailableTrack[]) {
  const available = new Set<string>()
  for (const track of availableTracks) {
    if (!track.trackIsImplied) {
      available.add(makeKey(track))
    }
  }
  return available
}

export function trackIsImplied(
  track: Track | AvailableTrack,
  availableTrackSet: Set<string>,
) {
  return !availableTrackSet.has(makeKey(track))
}

export function trackListWithImplied(
  availableTracks: AvailableTrack[],
  availableTrackSet: Set<string>,
  currentTracks: Tracks,
): AvailableTrack[] {
  const real = availableTracks.filter(t => !t.trackIsImplied)
  const implied: AvailableTrack[] = currentTracks
    .filter(t => trackIsImplied(t, availableTrackSet))
    .map(t => ({
      trackType: t.trackType,
      trackFile: t.trackFile,
      trackIsImplied: true,
    }))
  return [...real, ...implied]
}

export function firstGraphTrack(tracks: Tracks): Track | null {
  return tracks.find(t => t.trackType === 'graph') ?? null
}

// `vg simplify` cannot run over reads, so a view with a read track is never
// simplified, whatever it asks for.
function simplifyApplies(tracks: Tracks, simplify: boolean | undefined) {
  return (simplify ?? false) && !tracks.some(t => t.trackType === 'read')
}

// Every view the form builds or App holds passes through here. A link or
// config entry leaves out a flag that is off, where the form writes false, so
// spell both flags out: otherwise the same view compares unequal and hashes to
// a new SWR key. SWR also hashes an explicitly-undefined field differently
// from a missing one, so drop those.
export function normalizeViewTarget(target: ViewTarget): ViewTarget {
  return {
    region: target.region,
    tracks: target.tracks,
    ...(target.bedFile !== undefined && { bedFile: target.bedFile }),
    ...(target.name !== undefined && { name: target.name }),
    ...(target.dataType !== undefined && { dataType: target.dataType }),
    simplify: simplifyApplies(target.tracks, target.simplify),
    removeSequences: target.removeSequences ?? false,
    ...(target.context !== undefined && { context: target.context }),
    ...(target.haplotypes !== undefined &&
      target.haplotypes.length > 0 && { haplotypes: target.haplotypes }),
    ...(statedUnabridged(target.unabridged) !== undefined && {
      unabridged: target.unabridged,
    }),
    ...(target.genes !== undefined && { genes: target.genes }),
    ...(target.nodes !== undefined && { nodes: target.nodes }),
    ...(target.skipAutoLoad !== undefined && {
      skipAutoLoad: target.skipAutoLoad,
    }),
  }
}

function parentDir(filePath: string) {
  const idx = filePath.lastIndexOf('/')
  return idx === -1 ? '' : filePath.slice(0, idx)
}

function trimTrailingSlash(s: string) {
  return s.endsWith('/') ? s.slice(0, -1) : s
}

// Synthesize ViewTarget entries from immediate subdirectories of the mounted
// data path that either (a) contain a manifest.json or (b) contain at least
// one graph file. Manifest fields override auto-detected fields; missing
// fields fall back to auto-detection.
export function discoverDataSources(
  availableTracks: AvailableTrack[],
  bedFiles: string[],
  builtIn: ViewTarget[],
  rootDataPath: string,
  folderManifests: Record<string, FolderManifest> = {},
): ViewTarget[] {
  const root = trimTrailingSlash(rootDataPath)

  // Folders already covered by a built-in entry (so we don't duplicate them).
  const skipDirs = new Set<string>()
  const skipNames = new Set<string>()
  for (const ds of builtIn) {
    skipNames.add(ds.name ?? '')
    for (const t of ds.tracks) {
      if (t.trackFile) {
        skipDirs.add(parentDir(t.trackFile))
      }
    }
    if (ds.bedFile) {
      skipDirs.add(parentDir(ds.bedFile))
    }
  }

  const groups = new Map<string, { tracks: AvailableTrack[]; beds: string[] }>()
  const groupFor = (dir: string) => {
    let g = groups.get(dir)
    if (!g) {
      g = { tracks: [], beds: [] }
      groups.set(dir, g)
    }
    return g
  }
  for (const t of availableTracks) {
    if (t.trackFile) {
      groupFor(parentDir(t.trackFile)).tracks.push(t)
    }
  }
  for (const bed of bedFiles) {
    groupFor(parentDir(bed)).beds.push(bed)
  }
  // A folder with only a manifest (no auto-detected files) should still
  // produce an entry — seed an empty group for each manifest folder.
  for (const folder of Object.keys(folderManifests)) {
    groupFor(trimTrailingSlash(folder))
  }

  const out: ViewTarget[] = []
  for (const [dir, { tracks, beds }] of groups) {
    if (dir === '' || dir === root) continue
    if (skipDirs.has(dir)) continue

    const manifest = folderManifests[dir]
    const autoGraph = tracks.find(t => t.trackType === 'graph')
    const autoHaplotype = tracks.find(t => t.trackType === 'haplotype')
    const autoReads = tracks.filter(t => t.trackType === 'read')
    const autoTracks: Tracks = autoGraph?.trackFile
      ? [
          { trackType: 'graph', trackFile: autoGraph.trackFile },
          ...(autoHaplotype?.trackFile
            ? [
                {
                  trackType: 'haplotype' as const,
                  trackFile: autoHaplotype.trackFile,
                },
              ]
            : []),
          ...autoReads
            .filter(r => !!r.trackFile)
            .map(r => ({
              trackType: 'read' as const,
              trackFile: r.trackFile,
            })),
        ]
      : []

    const finalTracks = manifest?.tracks ?? autoTracks
    if (finalTracks.length === 0) continue

    const folderName = dir.split('/').filter(Boolean).pop() ?? dir
    const name = manifest?.name ?? folderName
    if (skipNames.has(name)) continue

    out.push({
      name,
      tracks: finalTracks,
      bedFile: manifest?.bedFile ?? beds[0],
      region: manifest?.region ?? '',
      dataType: 'built-in',
      simplify: manifest?.simplify,
      removeSequences: manifest?.removeSequences,
      ...(manifest?.context !== undefined && { context: manifest.context }),
      ...(manifest?.genes !== undefined && { genes: manifest.genes }),
      ...(manifest?.nodes !== undefined && { nodes: manifest.nodes }),
    })
  }
  out.sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''))
  return out
}

// The same file read the same way, whatever colors it is drawn in.
function sameTrackSource(a: Track, b: Track) {
  return (
    a.trackType === b.trackType &&
    (a.trackFile ?? '') === (b.trackFile ?? '') &&
    (a.haplotypeIndexFile ?? '') === (b.haplotypeIndexFile ?? '')
  )
}

// Tracks that draw the same thing. A track without colors takes its type's
// default palettes, as the renderer does.
function tracksEqual(a: Track, b: Track) {
  return (
    sameTrackSource(a, b) &&
    String(trackColorOf(a).scale.range) === String(trackColorOf(b).scale.range)
  )
}

export function trackListsEqual(a: Tracks, b: Tracks) {
  return (
    a.length === b.length && a.every((track, i) => tracksEqual(track, b[i]!))
  )
}

export function trackSourcesEqual(a: Tracks, b: Tracks) {
  return (
    a.length === b.length &&
    a.every((track, i) => sameTrackSource(track, b[i]!))
  )
}

// Two view targets are equal if they have the same tracks, region, and flags.
export function viewTargetsEqual(
  a: ViewTarget | undefined,
  b: ViewTarget | undefined,
) {
  if ((a === undefined) !== (b === undefined)) return false
  if (!a || !b) return true
  return (
    trackListsEqual(a.tracks, b.tracks) &&
    a.bedFile === b.bedFile &&
    a.region === b.region &&
    a.simplify === b.simplify &&
    a.removeSequences === b.removeSequences &&
    a.context === b.context &&
    JSON.stringify(a.haplotypes ?? []) === JSON.stringify(b.haplotypes ?? []) &&
    JSON.stringify(a.unabridged ?? 'auto') ===
      JSON.stringify(b.unabridged ?? 'auto') &&
    a.genes === b.genes &&
    a.nodes === b.nodes
  )
}

// The same region of the same files, whatever is drawn over it and whichever
// walks are read in full
export function sameGraphView(a: ViewTarget, b: ViewTarget) {
  return viewTargetsEqual(
    { ...a, genes: undefined, nodes: undefined, unabridged: undefined },
    { ...b, genes: undefined, nodes: undefined, unabridged: undefined },
  )
}

export interface BedRegion {
  region: string
  chr: string
  start: string
  end: string
  desc: string
  // URL or directory of the line's pre-extracted chunk, or ''
  chunk: string
  tracks: Track[] | null
}

export function bedRegionRows({
  chr = [],
  start = [],
  end = [],
  desc = [],
  chunk = [],
  tracks = [],
}: RegionInfo): BedRegion[] {
  return chr.map((contig, i) => {
    const regionStart = start[i] ?? ''
    const regionEnd = end[i] ?? ''
    return {
      region: `${contig}:${regionStart}-${regionEnd}`,
      chr: contig,
      start: regionStart,
      end: regionEnd,
      desc: desc[i] ?? '',
      chunk: chunk[i] ?? '',
      tracks: tracks[i] ?? null,
    }
  })
}

function rangeRegionOf(region: string) {
  try {
    return convertRegionToRangeRegion(parseRegion(region))
  } catch {
    return undefined
  }
}

export function determineRegionIndex(
  regionString: string,
  bedRegions: BedRegion[],
) {
  const parsed = rangeRegionOf(regionString)
  const index =
    parsed === undefined
      ? -1
      : bedRegions.findIndex(
          row =>
            parseInt(row.start) === parsed.start &&
            parseInt(row.end) === parsed.end &&
            row.chr === parsed.contig,
        )
  return index === -1 ? null : index
}

export function regionDescByCoords(coords: string, bedRegions: BedRegion[]) {
  return bedRegions.find(row => row.region === coords)?.desc ?? null
}
