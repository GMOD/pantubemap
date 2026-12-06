// @vitest-environment node

import { coalescedReads } from './coalescedReads.ts'

import type { FilehandleOptions } from 'generic-filehandle2'

const SIZE = 1_000_000

function fakeFile() {
  const requests: { start: number; end: number; signal?: AbortSignal }[] = []
  const read = (length: number, position: number, opts?: FilehandleOptions) => {
    requests.push({
      start: position,
      end: position + length,
      signal: opts?.signal,
    })
    return new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
      opts?.signal?.addEventListener('abort', () => {
        reject(new Error('aborted'))
      })
      setTimeout(() => {
        resolve(
          Uint8Array.from(
            { length: Math.min(length, SIZE - position) },
            (_, i) => (position + i) % 251,
          ),
        )
      }, 5)
    })
  }
  return {
    requests,
    file: {
      source: 'x.walks.gz',
      read,
      readFile: () => Promise.reject(new Error('not read whole')),
      stat: () => Promise.resolve({ size: SIZE }),
    },
  }
}

const bytesAt = (position: number, length: number) =>
  Uint8Array.from({ length }, (_, i) => (position + i) % 251)

describe('reads of a walk file asked for together', () => {
  it('are one request where they lie close together, and each still gets its own bytes', async () => {
    const { file, requests } = fakeFile()
    const coalesced = coalescedReads(file)
    const wanted = [
      [500_000, 300],
      [100, 200],
      [1000, 50],
      [60_000, 10],
      [800_000, 40],
    ] as const
    const read = await Promise.all(
      wanted.map(([position, length]) => coalesced.read(length, position)),
    )
    expect(read).toEqual(
      wanted.map(([position, length]) => bytesAt(position, length)),
    )
    expect(requests.map(({ start, end }) => [start, end])).toEqual([
      [100, 60_010],
      [500_000, 500_300],
      [800_000, 800_040],
    ])
  })

  it('are requests of their own where they are asked for at different times', async () => {
    const { file, requests } = fakeFile()
    const coalesced = coalescedReads(file)
    await coalesced.read(10, 0)
    await coalesced.read(10, 20)
    expect(requests).toHaveLength(2)
  })

  it('stop their request once every read of it is given up, and not before', async () => {
    const { file, requests } = fakeFile()
    const coalesced = coalescedReads(file)
    const first = new AbortController()
    const second = new AbortController()
    const reads = [
      coalesced.read(10, 0, { signal: first.signal }),
      coalesced.read(10, 20, { signal: second.signal }),
    ]
    const settled = Promise.allSettled(reads)
    await new Promise(resolve => setTimeout(resolve, 1))
    first.abort(new Error('left'))
    expect(requests[0]?.signal?.aborted).toBe(false)
    second.abort(new Error('left'))
    expect(requests[0]?.signal?.aborted).toBe(true)
    expect((await settled).map(result => result.status)).toEqual([
      'rejected',
      'rejected',
    ])
  })

  it('give a read that was given up before it was asked nothing to wait for', async () => {
    const { file, requests } = fakeFile()
    const gone = AbortSignal.abort(new Error('left'))
    await expect(
      coalescedReads(file).read(10, 0, { signal: gone }),
    ).rejects.toThrow('left')
    expect(requests).toHaveLength(0)
  })
})
