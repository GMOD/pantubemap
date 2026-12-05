import '../config-client.js'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'

import { UploadPanel } from './UploadPanel.tsx'

import type { APIInterface, APIMode } from '../api/APIInterface.ts'

function fakeFile(name: string, content = 'data') {
  return new File([content], name, { type: 'application/octet-stream' })
}

function fakeAPI(
  mode: APIMode,
  putFile: APIInterface['putFile'],
): APIInterface {
  return {
    mode,
    getChunkedData: () => Promise.resolve({}),
    getFilenames: () => Promise.resolve({ files: [], bedFiles: [] }),
    subscribeToFilenameChanges: () => {},
    putFile,
    getBedRegions: () => Promise.resolve({}),
    getPathInfo: () => Promise.resolve({ pathInfo: [] }),
    getChunkTracks: () => Promise.resolve({}),
  }
}

const putByName = () =>
  vi.fn<APIInterface['putFile']>((_type, file) => Promise.resolve(file.name))

function renderPanel({
  apiMode = 'local',
  selfHostedServer = false,
  put = putByName(),
}: {
  apiMode?: APIMode
  selfHostedServer?: boolean
  put?: ReturnType<typeof putByName>
} = {}) {
  const puts = {
    local: putByName(),
    server: putByName(),
    upstream: putByName(),
  }
  puts[apiMode] = put
  const apis = {
    local: fakeAPI('local', puts.local),
    server: fakeAPI('server', puts.server),
    upstream: fakeAPI('upstream', puts.upstream),
  }
  const onUploaded = vi.fn<(tracks: unknown[], api: APIInterface) => void>()
  const onCancel = vi.fn()
  const view = render(
    <UploadPanel
      upload={{
        onUploaded,
        apiMode,
        apiFor: mode => apis[mode],
        selfHostedServer,
      }}
      onCancel={onCancel}
    />,
  )
  const input = screen
    .getByTestId('UploadPanel')
    .querySelector<HTMLInputElement>('input[type="file"]')!
  return { ...view, puts, apis, onUploaded, onCancel, input }
}

describe('UploadPanel mode toggle', () => {
  it('starts on the app’s backend', () => {
    renderPanel({ apiMode: 'upstream' })

    expect(screen.getByTestId('mode-upstream')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByTestId('mode-local')).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('switches to the mode clicked without telling the app', async () => {
    const { onUploaded } = renderPanel({ apiMode: 'upstream' })

    await userEvent.click(screen.getByTestId('mode-local'))

    expect(screen.getByTestId('mode-local')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(onUploaded).not.toHaveBeenCalled()
  })

  it('offers the self-hosted server only when one is configured', () => {
    const { unmount } = renderPanel()
    expect(screen.queryByTestId('mode-server')).toBeNull()
    unmount()

    renderPanel({ selfHostedServer: true })
    expect(screen.getByTestId('mode-server')).toBeInTheDocument()
  })

  it('holds the mode still while an upload runs', async () => {
    const { input } = renderPanel({
      apiMode: 'upstream',
      put: vi.fn<APIInterface['putFile']>(() => new Promise(() => {})),
    })
    await userEvent.upload(input, [fakeFile('graph.xg')])

    fireEvent.click(screen.getByRole('button', { name: /upload & use/i }))

    expect(await screen.findByTestId('mode-local')).toBeDisabled()
  })

  it('uploads through the backend chosen and hands that backend over', async () => {
    const { input, puts, apis, onUploaded } = renderPanel({ apiMode: 'local' })

    await userEvent.click(screen.getByTestId('mode-upstream'))
    await userEvent.upload(input, [fakeFile('graph.xg')])
    fireEvent.click(screen.getByRole('button', { name: /upload & use/i }))

    await waitFor(() => {
      expect(onUploaded).toHaveBeenCalled()
    })
    expect(puts.upstream).toHaveBeenCalledTimes(1)
    expect(puts.local).not.toHaveBeenCalled()
    expect(onUploaded.mock.calls[0]![1]).toBe(apis.upstream)
  })

  it('reports nothing for an upload still running when the panel goes away', async () => {
    let finish = (_id: string) => {}
    const { input, onUploaded, unmount } = renderPanel({
      apiMode: 'upstream',
      put: vi.fn<APIInterface['putFile']>(
        () =>
          new Promise(resolve => {
            finish = resolve
          }),
      ),
    })
    await userEvent.upload(input, [fakeFile('graph.xg')])
    fireEvent.click(screen.getByRole('button', { name: /upload & use/i }))
    await screen.findByRole('button', { name: /uploading/i })

    unmount()
    finish('graph.xg')
    await new Promise(resolve => setTimeout(resolve, 0))

    expect(onUploaded).not.toHaveBeenCalled()
  })
})

describe('UploadPanel actions', () => {
  it('puts Cancel beside the button that loads the staged files', async () => {
    const { input, puts, onCancel } = renderPanel()
    await userEvent.upload(input, [fakeFile('graph.gbz.db')])

    const load = screen.getByRole('button', { name: 'Load files' })
    const cancel = screen.getByRole('button', { name: 'Cancel' })
    expect(load.parentElement).toBe(cancel.parentElement)

    await userEvent.click(cancel)
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(puts.local).not.toHaveBeenCalled()
  })
})

describe('UploadPanel staged list', () => {
  it('retypes a staged file from its menu and drops it with its × button', async () => {
    const { input, puts } = renderPanel({ apiMode: 'upstream' })
    await userEvent.upload(input, [fakeFile('graph.xg'), fakeFile('reads.gam')])

    await userEvent.click(
      screen.getByRole('combobox', { name: 'type for graph.xg' }),
    )
    await userEvent.click(screen.getByRole('option', { name: 'haplotype' }))
    await userEvent.click(
      screen.getByRole('button', { name: 'Remove reads.gam' }),
    )
    fireEvent.click(screen.getByRole('button', { name: /upload & use/i }))

    await waitFor(() => {
      expect(puts.upstream).toHaveBeenCalledTimes(1)
    })
    const [type, file] = puts.upstream.mock.calls[0]!
    expect({ type, name: file.name }).toEqual({
      type: 'haplotype',
      name: 'graph.xg',
    })
  })
})

describe('UploadPanel server-mode .gam.gai handling', () => {
  it('uploads .gam but silently skips its sibling .gam.gai in server mode', async () => {
    const { input, puts, onUploaded } = renderPanel({ apiMode: 'upstream' })

    await userEvent.upload(input, [
      fakeFile('reads.sorted.gam'),
      fakeFile('reads.sorted.gam.gai'),
    ])

    // Both files appear in the staged list — the .gai is shown but marked.
    expect(screen.getByText('reads.sorted.gam')).toBeTruthy()
    expect(screen.getByText('reads.sorted.gam.gai')).toBeTruthy()
    expect(screen.getByText(/skipped on server/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /upload & use/i }))

    await waitFor(() => {
      expect(onUploaded).toHaveBeenCalled()
    })

    expect(
      puts.upstream.mock.calls.map(([type, file]) => ({
        type,
        name: file.name,
      })),
    ).toEqual([{ type: 'read', name: 'reads.sorted.gam' }])

    const tracks = onUploaded.mock.calls[0]![0] as { trackFile: string }[]
    expect(tracks).toHaveLength(1)
    expect(tracks[0]!.trackFile).toBe('reads.sorted.gam')
  })

  it('uploads .gam.gai alongside .gam in local mode (sibling lookup)', async () => {
    const { input, puts, onUploaded } = renderPanel({ apiMode: 'local' })

    await userEvent.upload(input, [
      fakeFile('reads.sorted.gam'),
      fakeFile('reads.sorted.gam.gai'),
    ])

    expect(screen.getByText(/paired with \.gam/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /load files/i }))

    await waitFor(() => {
      expect(onUploaded).toHaveBeenCalled()
    })

    expect(
      puts.local.mock.calls.map(([, file]) => file.name).toSorted(),
    ).toEqual(['reads.sorted.gam', 'reads.sorted.gam.gai'])
    // One click is one batch, which is what pairs the index with this copy of
    // the file rather than another dropped under the same name.
    const [first, second] = puts.local.mock.calls.map(call => call[3])
    expect(first).toBeDefined()
    expect(second).toBe(first)

    // Only the .gam becomes a track; the .gai is registered as a sibling.
    const tracks = onUploaded.mock.calls[0]![0] as { trackFile: string }[]
    expect(tracks).toHaveLength(1)
    expect(tracks[0]!.trackFile).toBe('reads.sorted.gam')
  })

  it('accepts .xg / .vg / .gbz graphs in server mode', async () => {
    const { input, puts, onUploaded } = renderPanel({
      apiMode: 'server',
      selfHostedServer: true,
    })

    await userEvent.upload(input, [
      fakeFile('graph.xg'),
      fakeFile('alt.vg'),
      fakeFile('big.gbz'),
    ])

    fireEvent.click(screen.getByRole('button', { name: /upload & use/i }))

    await waitFor(() => {
      expect(onUploaded).toHaveBeenCalled()
    })

    expect(puts.server).toHaveBeenCalledTimes(3)
    const tracks = onUploaded.mock.calls[0]![0] as {
      trackFile: string
      trackType: string
    }[]
    expect(tracks.map(t => t.trackFile).toSorted()).toEqual([
      'alt.vg',
      'big.gbz',
      'graph.xg',
    ])
    expect(tracks.every(t => t.trackType === 'graph')).toBe(true)
  })

  it('rejects non-WASM-supported files in local mode with an error', async () => {
    const { input } = renderPanel({ apiMode: 'local' })

    // bypass the input's `accept` filter (which userEvent normally applies)
    // so we can verify the panel's own runtime filter rejects the .xg.
    await userEvent.upload(input, [fakeFile('graph.xg')], {
      applyAccept: false,
    })

    expect(
      screen.getByText(/Skipped graph\.xg: the browser reads only/),
    ).toBeTruthy()
    expect(screen.queryByText('graph.xg')).toBeNull()
  })

  it('turns away a plain GFA in server mode, pointing at the browser', async () => {
    const { input, puts } = renderPanel({ apiMode: 'upstream' })

    await userEvent.upload(input, [fakeFile('graph.gfa')], {
      applyAccept: false,
    })

    expect(
      screen.getByText(/Skipped graph\.gfa: a server reads only .* In browser/),
    ).toBeTruthy()
    expect(screen.queryByText('graph.gfa')).toBeNull()
    expect(puts.upstream).not.toHaveBeenCalled()
  })

  it('rejects oversized files at stage time in server mode', async () => {
    const { input, puts } = renderPanel({ apiMode: 'upstream' })

    // Build a "file" that reports a huge size without allocating bytes.
    const big = new File(['x'], 'big.gam', { type: 'application/octet-stream' })
    Object.defineProperty(big, 'size', { value: 50 * 1024 * 1024 })

    await userEvent.upload(input, [big])

    expect(
      screen.getByText(/Skipped big\.gam: over the .* MB server limit/),
    ).toBeTruthy()
    expect(screen.queryByText('big.gam')).toBeNull()
    expect(puts.upstream).not.toHaveBeenCalled()
  })
})

describe('UploadPanel mode flip', () => {
  it('drops the staged files the new mode cannot take and keeps the rest', async () => {
    const { input } = renderPanel({ apiMode: 'upstream' })

    await userEvent.upload(input, [
      fakeFile('graph.xg'),
      fakeFile('graph.gbz.db'),
    ])
    expect(screen.getByText('graph.xg')).toBeTruthy()

    await userEvent.click(screen.getByTestId('mode-local'))

    expect(screen.queryByText('graph.xg')).toBeNull()
    expect(screen.getByText('graph.gbz.db')).toBeTruthy()
    expect(
      screen.getByText(/Skipped graph\.xg: the browser reads only/),
    ).toBeTruthy()
  })
})
