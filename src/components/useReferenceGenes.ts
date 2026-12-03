import useSWR from 'swr'
import {
  fetchGenes,
  genesKeyFor,
  refetchAborted,
  UNPLACED_GENES,
  type GenesKey,
  type TubeMapData,
} from './tubeMapData.ts'
import { errorMessage, isAbortError } from '../util/error.ts'

const fetchKeyedGenes = async (key: GenesKey) => ({
  key,
  read: await fetchGenes(key),
})

// The genes of the gene file over the graph on screen, read after the graph
// so a slow gene file holds back no map. The genes of the last stretch stay
// while the next stretch's are read, where they are from the same file and
// reference, as every gene is placed by its own coordinates.
export function useReferenceGenes(
  data: TubeMapData | undefined,
  url: string | undefined,
) {
  const key =
    data === undefined || url === undefined ? undefined : genesKeyFor(data, url)
  const { data: keyed, error } = useSWR<
    Awaited<ReturnType<typeof fetchKeyedGenes>>,
    Error,
    GenesKey | null
  >(key ?? null, fetchKeyedGenes, { ...refetchAborted, keepPreviousData: true })
  return data === undefined || url === undefined
    ? {}
    : key === undefined
      ? { genesRefused: UNPLACED_GENES }
      : error !== undefined
        ? isAbortError(error)
          ? {}
          : { genesRefused: errorMessage(error) }
        : keyed !== undefined &&
            keyed.key[1] === key[1] &&
            keyed.key[2] === key[2]
          ? keyed.read
          : {}
}
