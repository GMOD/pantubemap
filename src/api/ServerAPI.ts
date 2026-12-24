import { fetchAndParse } from '../fetchAndParse.ts'
import { isRecord } from '../util/isRecord.ts'

import type {
  FileType,
  FilenamesResponse,
  PathInfo,
  RegionInfo,
  Track,
  FetchTarget,
} from '../Types.ts'
import type { VgNode, VgPath } from '../util/tubemap.ts'
import type { APIInterface, ChunkedDataResponse } from './APIInterface.ts'

const JSON_HEADERS = { 'Content-Type': 'application/json' }

const RECONNECT_DELAY_MS = 1000

function stringField(body: unknown, key: string): string | undefined {
  if (isRecord(body) && typeof body[key] === 'string') {
    return body[key]
  }
  return undefined
}

// A chunk as a tube map server answers, this repo's or vgteam's: a path's
// haplotype count is its `freq`, text as vg's annotate.txt holds it
interface ServerPath extends Omit<VgPath, 'count'> {
  freq?: number | string
}

interface ServerChunk extends Omit<ChunkedDataResponse, 'graph'> {
  graph?: { node: VgNode[]; path: ServerPath[] }
}

/**
 * API implementation that uses vg running on the server to manipulate files.
 */
export class ServerAPI implements APIInterface {
  readonly mode: 'server' | 'upstream'
  private readonly apiUrl: string

  constructor(apiUrl: string, mode: 'server' | 'upstream' = 'server') {
    this.apiUrl = apiUrl
    this.mode = mode
  }

  private async request<T>(
    path: string,
    cancelSignal: AbortSignal | undefined,
    init: RequestInit,
  ): Promise<T> {
    return await fetchAndParse<T>(`${this.apiUrl}/${path}`, {
      signal: cancelSignal,
      headers: JSON_HEADERS,
      ...init,
    })
  }

  private async postJSON<T>(
    path: string,
    body: unknown,
    cancelSignal?: AbortSignal,
  ): Promise<T> {
    return await this.request<T>(path, cancelSignal, {
      method: 'POST',
      body: JSON.stringify(body),
    })
  }

  async getChunkedData(
    viewTarget: FetchTarget,
    cancelSignal?: AbortSignal,
  ): Promise<ChunkedDataResponse> {
    const { graph, ...chunk } = await this.postJSON<ServerChunk>(
      'getChunkedData',
      viewTarget,
      cancelSignal,
    )
    return {
      ...chunk,
      ...(graph && {
        graph: {
          ...graph,
          path: graph.path.map(({ freq, ...path }) => ({
            ...path,
            ...(freq !== undefined && { count: Number(freq) }),
          })),
        },
      }),
    }
  }

  async getFilenames(cancelSignal?: AbortSignal): Promise<FilenamesResponse> {
    return await this.request<FilenamesResponse>('getFilenames', cancelSignal, {
      method: 'GET',
    })
  }

  subscribeToFilenameChanges(
    handler: () => void,
    cancelSignal: AbortSignal,
  ): void {
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined
    cancelSignal.addEventListener(
      'abort',
      () => {
        clearTimeout(reconnectTimer)
      },
      { once: true },
    )

    const connect = () => {
      if (cancelSignal.aborted) {
        return
      }
      const ws = new WebSocket(this.apiUrl.replace(/^http/, 'ws'))
      // A socket reports failure as onerror followed by onclose, and both
      // want the same response, so only the first one through gets to act.
      let handled = false
      const listeners = new AbortController()

      const detach = () => {
        handled = true
        listeners.abort()
      }
      const abort = () => {
        detach()
        ws.close()
      }
      // An error used to run the same teardown as an abort, which cleared
      // onclose and so lost the reconnect the server restarting depends on.
      const reconnect = () => {
        if (!handled) {
          detach()
          ws.close()
          reconnectTimer = setTimeout(connect, RECONNECT_DELAY_MS)
        }
      }

      const { signal } = listeners
      ws.addEventListener(
        'message',
        () => {
          if (cancelSignal.aborted) {
            abort()
          } else {
            handler()
          }
        },
        { signal },
      )
      ws.addEventListener('close', reconnect, { signal })
      ws.addEventListener('error', reconnect, { signal })
      cancelSignal.addEventListener('abort', abort, { signal })
    }

    connect()
  }

  putFile(
    fileType: FileType,
    file: File,
    cancelSignal?: AbortSignal,
  ): Promise<string> {
    const formData = new FormData()
    // jsdom (test env) and the browser disagree about Blob types: only jsdom's
    // Blob will be uploaded as a file, Node's becomes a string. We check after
    // appending and bail if stringification occurred.
    // Per https://stackoverflow.com/a/43914175 the third filename arg is
    // required for jsdom's type checking.
    const fileName = file.name || 'upload.dat'
    formData.append('trackFile', file, fileName)
    if (typeof formData.get('trackFile') === 'string') {
      console.error(
        'Cannot upload file because it is not the appropriate type:',
        file,
      )
      throw new Error('File is not an appropriate type to upload')
    }
    formData.append('fileType', fileType)

    return new Promise<string>((resolve, reject) => {
      if (cancelSignal?.aborted) {
        reject(new Error('Upload aborted'))
        return
      }
      const xhr = new XMLHttpRequest()
      // Rejects first, as aborting the request reports it finished
      cancelSignal?.addEventListener(
        'abort',
        () => {
          reject(new Error('Upload aborted'))
          xhr.abort()
        },
        { once: true },
      )
      xhr.responseType = 'json'
      xhr.addEventListener('readystatechange', () => {
        if (xhr.readyState === 4) {
          // With responseType 'json', a body that isn't JSON — an HTML error
          // page from a proxy, or nothing at all — leaves `response` null,
          // which used to make this reject with "undefined".
          const path = stringField(xhr.response, 'path')
          const error = stringField(xhr.response, 'error')
          if (xhr.status === 200 && path !== undefined) {
            resolve(path)
          } else if (error !== undefined) {
            reject(new Error(error))
          } else {
            reject(
              new Error(
                `Failed to upload file: HTTP ${xhr.status} ${xhr.statusText}`,
              ),
            )
          }
        }
      })

      xhr.open('POST', `${this.apiUrl}/trackFileSubmission`, true)
      xhr.send(formData)
    })
  }

  async getBedRegions(
    bedFile: string,
    cancelSignal?: AbortSignal,
  ): Promise<{ bedRegions?: RegionInfo }> {
    return await this.postJSON<{ bedRegions?: RegionInfo }>(
      'getBedRegions',
      { bedFile },
      cancelSignal,
    )
  }

  async getPathInfo(
    graphFile: string,
    cancelSignal?: AbortSignal,
  ): Promise<{ pathInfo: PathInfo[] }> {
    // This fork added the endpoint; vgteam's server does not have it.
    if (this.mode === 'upstream') {
      return { pathInfo: [] }
    }
    return await this.postJSON<{ pathInfo: PathInfo[] }>(
      'getPathInfo',
      { graphFile },
      cancelSignal,
    )
  }

  async getChunkTracks(
    bedFile: string,
    chunk: string,
    cancelSignal?: AbortSignal,
  ): Promise<{ tracks?: Track[] }> {
    return await this.postJSON<{ tracks?: Track[] }>(
      'getChunkTracks',
      { bedFile, chunk },
      cancelSignal,
    )
  }
}
