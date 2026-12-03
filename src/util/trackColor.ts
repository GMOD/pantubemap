import type { ColorKey, FileType, Palette, TrackColor } from '../Types.ts'

// The file types that draw tracks, and what each tells its tracks apart by
export const COLOR_DOMAINS = {
  graph: { field: 'reference', domain: [true, false] },
  haplotype: { field: 'reference', domain: [false] },
  read: { field: 'strand', domain: ['+', '-'] },
} as const satisfies Record<
  string,
  { field: TrackColor['field']; domain: readonly ColorKey[] }
>

export function paletteType(trackType: FileType) {
  if (trackType === 'graph' || trackType === 'read') {
    return trackType
  } else if (
    trackType === 'haplotype' ||
    trackType === 'node' ||
    trackType === 'translation'
  ) {
    return 'haplotype'
  } else {
    throw new Error('Invalid track type: ' + trackType)
  }
}

export function colorDomain(trackType: FileType) {
  return COLOR_DOMAINS[paletteType(trackType)]
}

// A file's colors from its palettes, in the order of its type's domain
export function trackColor(
  trackType: FileType,
  range: readonly Palette[],
): TrackColor {
  const { field, domain } = colorDomain(trackType)
  return { field, scale: { domain: [...domain], range: [...range] } }
}

// Each value of a file's color domain with the palette it takes
export function palettesOf({ scale }: TrackColor) {
  return new Map(scale.domain.map((key, i) => [key, scale.range[i]!]))
}
