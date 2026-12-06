// The path of an absolute URL, or `name` itself for anything else: a relative
// path, or an uploaded file's name, which may contain `#` or `?`.
export function urlPath(name: string): string {
  try {
    return new URL(name).pathname
  } catch {
    return name
  }
}

// `gfa-to-tabix --walks` writes `<prefix>.<sample>.walks.gz` and its
// directory `.idx`, one walk file per reference sample.
export function isWalksFilename(name: string): boolean {
  return /\.walks\.gz$/i.test(urlPath(name))
}

// An uploaded file's track names an id, and the file under its display name
export function isWalksTrack(
  track: { trackFile?: string; trackDisplayName?: string } | null | undefined,
) {
  return [track?.trackFile, track?.trackDisplayName].some(
    name => name !== undefined && isWalksFilename(name),
  )
}
