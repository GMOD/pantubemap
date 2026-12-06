import type { WalkFilehandle } from '@gmod/gfa-tabix'
import type { FilehandleOptions } from 'generic-filehandle2'

// A cut asks for hundreds of units at once, many a few hundred bytes apart, and
// each is a range request of its own. Reads this near to each other are one.
const MERGE_GAP = 65_536

interface Read {
  position: number
  length: number
  signal: AbortSignal | undefined
  resolve: (bytes: Uint8Array<ArrayBuffer>) => void
  reject: (reason: unknown) => void
}

function runsOf(reads: Read[]) {
  const runs: Read[][] = []
  let end = Number.NEGATIVE_INFINITY
  for (const read of reads.toSorted((a, b) => a.position - b.position)) {
    const run = read.position - end <= MERGE_GAP ? runs.at(-1) : undefined
    if (run === undefined) {
      runs.push([read])
    } else {
      run.push(read)
    }
    end = Math.max(end, read.position + read.length)
  }
  return runs
}

// Stops the request once every read it serves has been given up
function signalFor(run: Read[]) {
  const controller = new AbortController()
  let waiting = run.length
  for (const { signal, reject } of run) {
    signal?.addEventListener(
      'abort',
      () => {
        reject(signal.reason)
        waiting -= 1
        if (waiting === 0) {
          controller.abort(signal.reason)
        }
      },
      { once: true, signal: controller.signal },
    )
  }
  return run.every(read => read.signal !== undefined) ? controller : undefined
}

async function readRun(file: WalkFilehandle, run: Read[]) {
  const start = Math.min(...run.map(read => read.position))
  const end = Math.max(...run.map(read => read.position + read.length))
  const controller = signalFor(run)
  try {
    const bytes = await file.read(end - start, start, {
      signal: controller?.signal,
    })
    for (const { position, length, resolve } of run) {
      resolve(bytes.slice(position - start, position - start + length))
    }
  } catch (error) {
    for (const { reject } of run) {
      reject(error)
    }
  } finally {
    controller?.abort()
  }
}

// `file`, with the reads asked of it in one turn of the event loop made as
// one request for each run of them that lies close together
export function coalescedReads(file: WalkFilehandle): WalkFilehandle {
  let asked: Read[] = []
  const flush = () => {
    const reads = asked
    asked = []
    for (const run of runsOf(reads)) {
      void readRun(file, run)
    }
  }
  return {
    source: file.source,
    readFile: file.readFile.bind(file),
    stat: () => file.stat(),
    read: (length: number, position: number, opts?: FilehandleOptions) =>
      new Promise((resolve, reject) => {
        opts?.signal?.throwIfAborted()
        if (asked.length === 0) {
          setTimeout(flush, 0)
        }
        asked.push({ position, length, signal: opts?.signal, resolve, reject })
      }),
  }
}
