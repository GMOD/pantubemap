import '../config-client.js'
import { GENERIC_SAMPLE } from '@gmod/gbz-base'

import { pathQueryFor } from '../api/gbz/pathQuery.ts'
import { isUploadId } from '../api/local/fileRegistry.ts'
import {
  convertRegionToRangeRegion,
  isGbzDbFilename,
  isGfaFilename,
  isValidURL,
  isWalksFilename,
  parseRegion,
} from '../common.ts'

import type { ViewTarget } from '../Types.ts'

export const PANBANDAGE_URL = 'https://gmod.org/panbandage/demo/'

// `baseURI` is where the page serves a relative track file from, or undefined
// when relative track files are paths on a vg server that panbandage can't
// reach.
function hostedUrl(file: string, baseURI: string | undefined) {
  return isValidURL(file)
    ? file
    : baseURI === undefined || isUploadId(file)
      ? undefined
      : new URL(file, baseURI).href
}

function rangeRegion(region: string) {
  try {
    return convertRegionToRangeRegion(parseRegion(region))
  } catch {
    return undefined
  }
}

function formatOf(file: string) {
  return isGfaFilename(file)
    ? 'gfa'
    : isWalksFilename(file)
      ? 'walks'
      : isGbzDbFilename(file)
        ? 'gbz'
        : undefined
}

// panbandage opening the same graph, in its address's `spec`: a plain GFA
// whole, and a walk file or database cut to the window this view draws, which
// the tube map reads as `[start, end + 1)` and the spec states half-open
export function panbandageUrl(
  viewTarget: ViewTarget,
  baseURI: string | undefined,
) {
  const graph = viewTarget.tracks.find(track => track.trackType === 'graph')
  const trackFile = graph?.trackFile
  const format = trackFile === undefined ? undefined : formatOf(trackFile)
  const url =
    trackFile === undefined || format === undefined
      ? undefined
      : hostedUrl(trackFile, baseURI)
  const region = rangeRegion(viewTarget.region)
  if (url === undefined || format === undefined || region === undefined) {
    return undefined
  }
  const index =
    graph?.haplotypeIndexFile === undefined
      ? undefined
      : hostedUrl(graph.haplotypeIndexFile, baseURI)
  const { sample, contig } = pathQueryFor(region.contig)
  // A walk file set is cut along the one reference it was written for
  const reference = format === 'gbz' ? (sample ?? GENERIC_SAMPLE) : sample
  const data =
    format === 'gfa'
      ? { url, format: { type: format } }
      : {
          url,
          format: { type: format },
          region: `${contig}:${region.start}-${region.end + 1}`,
          ...(index !== undefined && { index }),
          ...(reference !== undefined && { reference }),
        }
  return `${PANBANDAGE_URL}#${new URLSearchParams({ spec: JSON.stringify({ data }) })}`
}
