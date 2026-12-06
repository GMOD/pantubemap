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
