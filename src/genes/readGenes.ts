import { TabixIndexedFile } from '@gmod/tabix'
import { RemoteFile } from 'generic-filehandle2'

import { genesFromText, type GeneModel } from './geneFiles.ts'

// The third field of a PanSN name such as `GRCh38#0#chr1`, or a plain name
// such as `chr5` whole
export function contigOf(pathName: string) {
  const contig = pathName.split('#')[2]
  return contig === undefined || contig === '' ? pathName : contig
}

// A contig's own name, and the same with or without UCSC's `chr`, the
// mitochondrion as M or MT either way
export function contigNames(contig: string) {
  const bare = contig.replace(/^chr/i, '')
  const forms = !bare ? [] : /^(M|MT)$/i.test(bare) ? ['M', 'MT'] : [bare]
  return [...new Set([contig, ...forms.flatMap(f => [f, `chr${f}`])])]
}

export interface ReferenceGenes {
  // the reference path the genes are placed along
  refName: string
  fileContig: string
  genes: GeneModel[]
}

export interface GeneQuery {
  url: string
  contig: string
  start: number
  end: number
  signal?: AbortSignal
}

export type GeneRead =
  | { genes: GeneModel[]; fileContig: string }
  | { genes?: undefined; reason: string }

const isTabixed = (url: string) => /\.b?gz$/i.test(new URL(url).pathname)

// A link names only the data file, and the larger human chromosomes need a
// CSI, so a TBI that fails to load sends the reader to the CSI beside it.
// Opened with no signal, since the open is shared by every view of the file.
async function openTabix(url: string) {
  const tbi = new TabixIndexedFile({
    filehandle: new RemoteFile(url),
    tbiFilehandle: new RemoteFile(`${url}.tbi`),
  })
  const csi = new TabixIndexedFile({
    filehandle: new RemoteFile(url),
    csiFilehandle: new RemoteFile(`${url}.csi`),
  })
  return tbi.getReferenceSequenceNames().then(
    () => tbi,
    (tbiError: unknown) =>
      csi.getReferenceSequenceNames().then(
        () => csi,
        () => {
          throw tbiError
        },
      ),
  )
}

async function fetchGenes(url: string) {
  const response = await fetch(url)
  return response.ok
    ? genesFromText(await response.text())
    : Promise.reject(new Error(`HTTP ${response.status} fetching ${url}`))
}

// A rejected read leaves the cache, so a later view tries again
function cached<T>(
  cache: Map<string, Promise<T>>,
  url: string,
  read: () => Promise<T>,
) {
  const hit = cache.get(url) ?? read()
  cache.set(url, hit)
  hit.catch(() => cache.delete(url))
  return hit
}

const tabixFiles = new Map<string, Promise<TabixIndexedFile>>()
const wholeFiles = new Map<string, Promise<GeneModel[]>>()

const noContig = (url: string, contig: string) => ({
  reason: `${url.split('/').at(-1)} names no ${contigNames(contig).join(' or ')}`,
})

async function tabixGenes(
  url: string,
  names: string[],
  { contig, start, end, signal }: GeneQuery,
): Promise<GeneRead> {
  const file = await cached(tabixFiles, url, () => openTabix(url))
  const indexed = new Set(await file.getReferenceSequenceNames({ signal }))
  const fileContig = names.find(name => indexed.has(name))
  const lines: string[] = []
  return fileContig === undefined
    ? noContig(url, contig)
    : file
        .getLines(fileContig, start, end, {
          lineCallback: line => {
            lines.push(line)
          },
          signal,
        })
        .then(() => ({ genes: genesFromText(lines.join('\n')), fileContig }))
}

// The genes over [start, end) of the contig, by a tabix range query where the
// file is bgzipped, else from the whole file, read once
export async function readGenes(query: GeneQuery): Promise<GeneRead> {
  const { url, contig, start, end } = query
  const names = contigNames(contig)
  return isTabixed(url)
    ? tabixGenes(url, names, query)
    : cached(wholeFiles, url, () => fetchGenes(url)).then(all => {
        const fileContig = names.find(name => all.some(g => g.refName === name))
        return fileContig === undefined
          ? noContig(url, contig)
          : {
              genes: all.filter(
                g => g.refName === fileContig && g.end > start && g.start < end,
              ),
              fileContig,
            }
      })
}
