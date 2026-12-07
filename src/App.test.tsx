// Tests functionality without server

import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SWRConfig } from 'swr'

import App from './App.tsx'
import { abridgedCut, abridgedWalk } from './testUtils.ts'

import type { Unabridged } from './Types.ts'
import type { APIInterface } from './api/APIInterface.ts'

// A backend that answers everything with empty results, so nothing but the
// behavior under test moves. Individual tests override single methods.
function fakeAPI(overrides: Partial<APIInterface> = {}): APIInterface {
  return {
    mode: 'server',
    getChunkedData: () => Promise.resolve({}),
    getFilenames: () => Promise.resolve({ files: [], bedFiles: [] }),
    subscribeToFilenameChanges: () => {},
    putFile: () => Promise.resolve('uploaded'),
    getBedRegions: () => Promise.resolve({}),
    getPathInfo: () => Promise.resolve({ pathInfo: [] }),
    getChunkTracks: () => Promise.resolve({}),
    ...overrides,
  }
}

// SWR caches by key across renders; without a fresh provider per test, an
// errored fetch in one test leaks into the next and the new fake is never
// consulted. Each renderApp() call gets an isolated cache.
const renderApp = (api: APIInterface = fakeAPI(), ...others: APIInterface[]) =>
  render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <App apis={[api, ...others]} />
    </SWRConfig>,
  )

const getRegionInput = () =>
  screen.getByRole<HTMLInputElement>('combobox', { name: /Region/i })

const pickDataSource = async (name: string) => {
  await userEvent.click(screen.getByTestId('examplesMenuButton'))
  await userEvent.click(screen.getByRole('menuitem', { name }))
}

it('renders without crashing', () => {
  renderApp()
  expect(screen.getByAltText('pantubemap')).toBeInTheDocument()
})

it('renders with error when api call to server throws', async () => {
  renderApp(
    fakeAPI({
      getFilenames: () => {
        throw new Error('Mock Server Error')
      },
    }),
  )
  await waitFor(() => {
    expect(screen.getAllByText(/Mock Server Error/i)[0]).toBeInTheDocument()
  })
})

it('renders without crashing when sent bad fetch data from server', async () => {
  renderApp(fakeAPI({ getFilenames: () => Promise.resolve({}) }))

  await waitFor(() => {
    expect(screen.getAllByText(/Server did not/i)[0]).toBeInTheDocument()
  })
  await waitFor(() => {
    screen.getByText('Fetching remote data returned error')
  })
})

it('offers a retry when the tube map data fails to load', async () => {
  let calls = 0
  renderApp(
    fakeAPI({
      getChunkedData: () => {
        calls += 1
        return Promise.reject(new Error('Mock Chunk Error'))
      },
    }),
  )

  await waitFor(() => {
    expect(screen.getByText(/Mock Chunk Error/i)).toBeInTheDocument()
  })
  expect(calls).toBe(1)

  await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
  await waitFor(() => {
    expect(calls).toBe(2)
  })
})

it('leaves a failed fetch failed when the window regains focus', async () => {
  let calls = 0
  // SWR also holds off a focus refetch for a while after mount and after the
  // last fetch, which would hide the one this is looking for.
  render(
    <SWRConfig
      value={{
        provider: () => new Map(),
        dedupingInterval: 0,
        focusThrottleInterval: 0,
      }}
    >
      <App
        apis={[
          fakeAPI({
            getPathInfo: () => {
              calls += 1
              return Promise.reject(new Error('Mock Path Error'))
            },
          }),
        ]}
      />
    </SWRConfig>,
  )
  await waitFor(() => {
    expect(screen.getByText(/Mock Path Error/)).toBeInTheDocument()
  })

  window.dispatchEvent(new Event('focus'))
  await new Promise(resolve => setTimeout(resolve, 50))

  expect(calls).toBe(1)
})

it('allows the data source to be changed', async () => {
  renderApp()
  expect(getRegionInput().value).toEqual('17:1-100')

  await userEvent.click(screen.getByTestId('examplesMenuButton'))
  await userEvent.click(screen.getByRole('menuitem', { name: 'cactus' }))
  expect(getRegionInput().value).toEqual('ref:1-100')

  await userEvent.click(screen.getByTestId('examplesMenuButton'))
  await userEvent.click(
    screen.getByRole('menuitem', { name: 'vg "small" example' }),
  )
  expect(getRegionInput().value).toEqual('x:1-100')
})

it('allows the start to be cleared', async () => {
  renderApp()
  expect(getRegionInput().value).toEqual('17:1-100')
  await userEvent.clear(getRegionInput())
  expect(getRegionInput().value).toEqual('')
})

it('allows the start to be changed', async () => {
  renderApp()
  expect(getRegionInput().value).toEqual('17:1-100')
  // TODO: {selectall} fake keystroke is glitchy and sometimes gets dropped or
  // eats the next keystroke. So we clear the field first.
  await userEvent.clear(getRegionInput())
  await userEvent.type(getRegionInput(), '17:200-300')
  expect(getRegionInput().value).toEqual('17:200-300')
})

it('enables "Manage tracks…" for a built-in dataset', async () => {
  renderApp()

  await userEvent.click(screen.getByTestId('fileMenuButton'))

  expect(screen.getByTestId('manageTracks')).not.toHaveAttribute(
    'aria-disabled',
  )
  await userEvent.click(screen.getByTestId('manageTracks'))
  expect(screen.getByTestId('TrackPicker')).toBeInTheDocument()
})

it('puts the committed view in the address bar', async () => {
  window.history.replaceState(null, '', '/')
  renderApp()

  await userEvent.click(screen.getByTestId('examplesMenuButton'))
  await userEvent.click(screen.getByRole('menuitem', { name: 'cactus' }))

  await waitFor(() => {
    expect(window.location.search).toContain('region=ref:1-100')
  })
  expect(window.location.search).toContain('tracks=graph:')
})

// App reads the URL once, at module scope, so a URL-driven start needs the
// module re-imported after the address bar is set.
const linkedSpec = (spec: unknown) =>
  `spec=${encodeURIComponent(JSON.stringify(spec))}`

const searchText = () => decodeURIComponent(window.location.search)

const BASE_WIDTH =
  '"nodes":{"encoding":{"width":{"scale":{"type":"identity"}}}}'

it('starts from the view spec in the URL', async () => {
  window.history.replaceState(
    null,
    '',
    `/?${linkedSpec({ nodes: { encoding: { width: { scale: { type: 'log' } } } } })}`,
  )
  vi.resetModules()
  const { default: UrlApp } = await import('./App.tsx')
  render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <UrlApp apis={[fakeAPI()]} />
    </SWRConfig>,
  )

  await userEvent.click(screen.getByTestId('viewMenuButton'))
  const compressed = screen.getByRole('menuitem', { name: /Compressed view/ })

  expect(compressed.querySelector('input[type=checkbox]')).toBeChecked()
})

it('names what is wrong with a link spec that does not read, and draws the view it had', async () => {
  window.history.replaceState(
    null,
    '',
    `/?${linkedSpec({ haplotypes: { stat: 'band' }, facet: { field: 'haplotype_sample' } })}`,
  )
  vi.resetModules()
  const { default: UrlApp } = await import('./App.tsx')
  render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <UrlApp apis={[fakeAPI()]} />
    </SWRConfig>,
  )

  expect(await screen.findByTestId('specRefused')).toHaveTextContent(
    /haplotypes is no key of the spec.*facet\.field is "haplotype_sample"/,
  )
  await userEvent.click(screen.getByTestId('viewMenuButton'))
  const merged = screen.getByRole('menuitem', { name: /Merge node chains/ })
  expect(merged.querySelector('input[type=checkbox]')).toBeChecked()
})

// The second asks to simplify a view with reads, which the form never does.
it.each([
  '/?region=x:1-100&tracks=graph:x.vg',
  '/?region=x:1-100&tracks=graph:x.vg,read:x.gam&simplify=true',
])('has nothing for Go to apply on a view read from %s', async url => {
  window.history.replaceState(null, '', url)
  vi.resetModules()
  const { default: UrlApp } = await import('./App.tsx')
  render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <UrlApp apis={[fakeAPI()]} />
    </SWRConfig>,
  )

  await waitFor(() => {
    expect(screen.getByRole('button', { name: 'Go' })).toHaveAttribute(
      'title',
      'No changes to apply; view is up to date.',
    )
  })
})

it('links a hosted graph to panbandage from the View menu', async () => {
  window.history.replaceState(
    null,
    '',
    '/?name=HPRC%20v2.1%20whole%20genome%20(gfa-to-tabix%20walks%2C%20URL-hosted)&region=GRCh38%23chr20:48000600-48001000',
  )
  vi.resetModules()
  const { default: UrlApp } = await import('./App.tsx')
  render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <UrlApp apis={[fakeAPI()]} />
    </SWRConfig>,
  )

  await userEvent.click(screen.getByTestId('viewMenuButton'))
  const href = screen
    .getByTestId('openInPanbandageMenuItem')
    .getAttribute('href')

  const spec = new URLSearchParams(new URL(href ?? '').hash.slice(1)).get(
    'spec',
  )
  expect(spec).toMatch(/hprc-v2\.1-mc-grch38-f8\.GRCh38\.walks\.gz"/)
  const parsed: unknown = JSON.parse(spec ?? '{}')
  expect(parsed).toMatchObject({
    data: { region: 'chr20:48000600-48001001', reference: 'GRCh38' },
  })
})

it('leaves Open in panbandage out for a graph only the server can read', async () => {
  renderApp()

  await userEvent.click(screen.getByTestId('viewMenuButton'))

  expect(screen.getByTestId('pathVisibilityMenuItem')).toBeInTheDocument()
  expect(
    screen.queryByTestId('openInPanbandageMenuItem'),
  ).not.toBeInTheDocument()
})

it('puts the View menu settings in the address bar, and only the changed ones', async () => {
  window.history.replaceState(null, '', '/')
  renderApp()

  await userEvent.click(screen.getByTestId('viewMenuButton'))
  await userEvent.click(
    screen.getByRole('menuitem', { name: /Compressed view/ }),
  )

  await waitFor(() => {
    expect(searchText()).toContain('spec={"transform":[{"type":"merge"}]}')
  })
  expect(searchText()).not.toContain('labels')
})

// The legend accompanies a drawn map, and the synthetic examples draw one
// without a backend behind them.
async function drawSyntheticExample() {
  await userEvent.click(screen.getByTestId('examplesMenuButton'))
  await userEvent.click(screen.getByRole('menuitem', { name: 'Inversions' }))
  await waitFor(() => {
    expect(document.querySelector('#tubeMapSVG svg')).toBeTruthy()
  })
}

it('hides the legend without redrawing the map', async () => {
  renderApp()
  await drawSyntheticExample()
  const drawing = document.querySelector('#svg > *')

  await userEvent.click(screen.getByTestId('viewMenuButton'))
  await userEvent.click(screen.getByTestId('legendToggleMenuItem'))
  await waitFor(() => {
    expect(screen.queryByText('Color legend')).not.toBeInTheDocument()
  })

  expect(drawing).not.toBeNull()
  expect(drawing?.isConnected).toBe(true)
})

describe('remembered preferences', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('writes the legend and view options as they change', async () => {
    renderApp()
    await drawSyntheticExample()
    expect(screen.getByText('Color legend')).toBeInTheDocument()

    await userEvent.click(screen.getByTestId('viewMenuButton'))
    await userEvent.click(screen.getByTestId('legendToggleMenuItem'))

    expect(localStorage.getItem('sequenceTubeMap.legendVisible')).toEqual(
      'false',
    )
    await waitFor(() => {
      expect(screen.queryByText('Color legend')).not.toBeInTheDocument()
    })

    await userEvent.click(
      within(screen.getByTestId('nodeLabelsSelect')).getByRole('combobox'),
    )
    await userEvent.click(screen.getByRole('option', { name: 'id' }))
    expect(
      JSON.parse(localStorage.getItem('sequenceTubeMap.spec') ?? '{}'),
    ).toEqual({
      transform: [{ type: 'merge' }],
      nodes: { encoding: { width: { scale: { type: 'identity' } } } },
      labels: { nodes: { field: 'node' } },
    })
  })

  it('starts from what was written last time', async () => {
    localStorage.setItem('sequenceTubeMap.legendVisible', 'false')
    localStorage.setItem(
      'sequenceTubeMap.spec',
      JSON.stringify({ labels: { nodes: { field: 'node' } } }),
    )
    renderApp()
    await drawSyntheticExample()

    expect(screen.queryByText('Color legend')).not.toBeInTheDocument()
  })

  it('ignores a stored value it cannot use', async () => {
    localStorage.setItem('sequenceTubeMap.legendVisible', 'not-a-boolean')
    localStorage.setItem('sequenceTubeMap.spec', '{"reads":{"show":7}}')
    renderApp()
    await drawSyntheticExample()

    // Falls back to the defaults rather than rendering nothing.
    expect(screen.getByText('Color legend')).toBeInTheDocument()
  })
})

const openCustomFiles = async () => {
  await userEvent.click(screen.getByTestId('fileMenuButton'))
  await userEvent.click(screen.getByTestId('openCustomFiles'))
}

const stageFile = async (name: string) => {
  const panel = screen.getByTestId('UploadPanel')
  await userEvent.upload(
    panel.querySelector<HTMLInputElement>('input[type="file"]')!,
    new File(['data'], name),
  )
}

// What leaves the app with no view: new files are loaded, and no region in
// them is picked yet.
const uploadCustomFiles = async (modeTestId?: string) => {
  await openCustomFiles()
  if (modeTestId !== undefined) {
    await userEvent.click(screen.getByTestId(modeTestId))
  }
  await stageFile('graph.vg')
  await userEvent.click(
    screen.getByRole('button', {
      name: /upload & use/i,
    }),
  )
  await waitFor(() => {
    expect(screen.queryByTestId('UploadPanel')).not.toBeInTheDocument()
  })
}

describe('the address bar', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/')
  })

  it('keeps params the app does not own', async () => {
    window.history.replaceState(null, '', '/?utm_source=email')
    renderApp()

    await waitFor(() => {
      expect(window.location.search).toContain('region=17:1-100')
    })
    expect(window.location.search).toContain('utm_source=email')
  })

  it('clears the view when there is none, rather than writing empty params', async () => {
    renderApp()
    await waitFor(() => {
      expect(window.location.search).toContain('region=17:1-100')
    })

    await uploadCustomFiles()

    await waitFor(() => {
      expect(window.location.search).toBe('')
    })
  })

  it('gives each view its own history entry, and Back walks them', async () => {
    renderApp()
    await waitFor(() => {
      expect(window.location.search).toContain('region=17:1-100')
    })

    await userEvent.click(screen.getByTestId('examplesMenuButton'))
    await userEvent.click(screen.getByRole('menuitem', { name: 'cactus' }))
    await waitFor(() => {
      expect(window.location.search).toContain('region=ref:1-100')
    })

    window.history.back()

    await waitFor(() => {
      expect(window.location.search).toContain('region=17:1-100')
    })
    // The form follows the restored view, not just the address bar.
    await waitFor(() => {
      expect(getRegionInput().value).toEqual('17:1-100')
    })
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Go' })).toHaveAttribute(
        'title',
        'No changes to apply; view is up to date.',
      )
    })
  })

  it("walks the browser's history with its own Back and Forward", async () => {
    renderApp()
    const back = () => screen.getByTestId('regionHistoryBack')
    const forward = () => screen.getByTestId('regionHistoryForward')
    expect(back()).toBeDisabled()

    await userEvent.click(screen.getByTestId('examplesMenuButton'))
    await userEvent.click(screen.getByRole('menuitem', { name: 'cactus' }))
    await waitFor(() => {
      expect(window.location.search).toContain('region=ref:1-100')
    })
    const entries = window.history.length
    expect(forward()).toBeDisabled()

    await userEvent.click(back())
    await waitFor(() => {
      expect(getRegionInput().value).toEqual('17:1-100')
    })
    expect(window.location.search).toContain('region=17:1-100')
    expect(back()).toBeDisabled()

    await userEvent.click(forward())
    await waitFor(() => {
      expect(getRegionInput().value).toEqual('ref:1-100')
    })
    expect(window.location.search).toContain('region=ref:1-100')
    expect(window.history.length).toBe(entries)
  })

  it('drops the views ahead when another is picked after Back', async () => {
    renderApp()
    await pickDataSource('cactus')
    await pickDataSource('vg "small" example')
    await waitFor(() => {
      expect(getRegionInput().value).toEqual('x:1-100')
    })
    await userEvent.click(screen.getByTestId('regionHistoryBack'))
    await waitFor(() => {
      expect(getRegionInput().value).toEqual('ref:1-100')
    })
    expect(screen.getByTestId('regionHistoryForward')).toBeEnabled()

    await pickDataSource('snp1kg-BRCA1')

    await waitFor(() => {
      expect(getRegionInput().value).toEqual('17:1-100')
    })
    expect(screen.getByTestId('regionHistoryForward')).toBeDisabled()
    expect(window.history.state).toMatchObject({ index: 2, last: 2 })
  })

  it('switches back to the backend a view was read through', async () => {
    renderApp(fakeAPI(), fakeAPI({ mode: 'upstream' }))
    await pickDataSource('cactus')
    await pickDataSource('vg "small" example')
    await waitFor(() => {
      expect(getRegionInput().value).toEqual('x:1-100')
    })
    await uploadCustomFiles('mode-upstream')

    await userEvent.click(screen.getByTestId('regionHistoryBack'))

    await waitFor(() => {
      expect(getRegionInput().value).toEqual('x:1-100')
    })
    await userEvent.click(screen.getByTestId('fileMenuButton'))
    await userEvent.click(screen.getByTestId('openCustomFiles'))
    expect(screen.getByTestId('mode-server')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('puts the fold threshold picked in the View menu in the link', async () => {
    localStorage.clear()
    renderApp()
    await userEvent.click(screen.getByTestId('examplesMenuButton'))
    await userEvent.click(screen.getByRole('menuitem', { name: 'cactus' }))
    await userEvent.click(screen.getByTestId('viewMenuButton'))
    await userEvent.click(
      within(screen.getByTestId('foldVariantsSelect')).getByRole('combobox'),
    )
    await userEvent.click(screen.getByRole('option', { name: '1 kb' }))

    await waitFor(() => {
      expect(searchText()).toContain(
        'spec={"transform":[{"type":"fold","threshold":1000},{"type":"merge"}],"nodes":{"encoding":{"width":{"scale":{"type":"identity"}}}}}',
      )
    })
    localStorage.clear()
  })

  it('turns a View setting back off when Back returns to a view without it', async () => {
    localStorage.clear()
    renderApp()
    await userEvent.click(screen.getByTestId('examplesMenuButton'))
    await userEvent.click(screen.getByRole('menuitem', { name: 'cactus' }))
    await userEvent.click(screen.getByTestId('viewMenuButton'))
    await userEvent.click(
      screen.getByRole('menuitem', { name: /Compressed view/ }),
    )
    await waitFor(() => {
      expect(searchText()).not.toContain(BASE_WIDTH)
    })

    window.history.back()

    await waitFor(() => {
      expect(window.location.search).toContain('region=17:1-100')
    })
    const compressed = screen.getByRole('menuitem', { name: /Compressed view/ })
    expect(compressed.querySelector('input[type=checkbox]')).not.toBeChecked()
    localStorage.clear()
  })
})

describe('the Open dialog', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/')
  })

  it('stays open, with its staged files, across a switch of upload mode', async () => {
    renderApp(fakeAPI({ mode: 'local' }))
    await openCustomFiles()
    await stageFile('graph.gbz.db')

    await userEvent.click(screen.getByTestId('mode-server'))

    expect(screen.getByTestId('UploadPanel')).toBeVisible()
    expect(screen.getByTestId('mode-server')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByText('graph.gbz.db')).toBeInTheDocument()
  })

  it('leaves the view and the form alone when cancelled', async () => {
    renderApp()
    await waitFor(() => {
      expect(window.location.search).toContain('region=17:1-100')
    })

    await openCustomFiles()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => {
      expect(screen.queryByTestId('UploadPanel')).not.toBeInTheDocument()
    })

    expect(window.location.search).toContain('region=17:1-100')
    expect(screen.queryByText(/Nothing loaded/)).not.toBeInTheDocument()
    expect(getRegionInput().value).toEqual('17:1-100')
    expect(screen.getByRole('button', { name: 'Go' })).toHaveAttribute(
      'title',
      'No changes to apply; view is up to date.',
    )
  })

  it('opens from Add files… in Manage tracks, in place of it', async () => {
    renderApp()
    await userEvent.click(screen.getByTestId('fileMenuButton'))
    await userEvent.click(screen.getByTestId('manageTracks'))

    await userEvent.click(screen.getByRole('button', { name: 'Add files…' }))

    expect(await screen.findByTestId('UploadPanel')).toBeVisible()
    await waitFor(() => {
      expect(screen.queryByTestId('TrackPicker')).not.toBeInTheDocument()
    })
  })

  it('leaves the backend and the view alone when a mode is picked and the dialog closed', async () => {
    renderApp()
    await pickDataSource('cactus')
    await waitFor(() => {
      expect(window.location.search).toContain('region=ref:1-100')
    })

    await openCustomFiles()
    await userEvent.click(screen.getByTestId('mode-upstream'))
    await userEvent.click(screen.getByTestId('mode-local'))
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => {
      expect(screen.queryByTestId('UploadPanel')).not.toBeInTheDocument()
    })

    expect(getRegionInput().value).toEqual('ref:1-100')
    expect(window.location.search).toContain('region=ref:1-100')
    await openCustomFiles()
    expect(screen.getByTestId('mode-server')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('loads files through the backend picked in the dialog', async () => {
    const serverPut = vi.fn<APIInterface['putFile']>(() =>
      Promise.resolve('on server'),
    )
    const upstreamPut = vi.fn<APIInterface['putFile']>(() =>
      Promise.resolve('upstream'),
    )
    renderApp(
      fakeAPI({ putFile: serverPut }),
      fakeAPI({ mode: 'upstream', putFile: upstreamPut }),
    )

    await uploadCustomFiles('mode-upstream')

    expect(upstreamPut).toHaveBeenCalledTimes(1)
    expect(serverPut).not.toHaveBeenCalled()
    expect(await screen.findByText(/Nothing loaded/)).toBeInTheDocument()
    await openCustomFiles()
    expect(screen.getByTestId('mode-upstream')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('takes Back from the first view of loaded files to the view before them', async () => {
    renderApp()
    await waitFor(() => {
      expect(window.location.search).toContain('region=17:1-100')
    })
    await uploadCustomFiles()
    expect(await screen.findByText(/Nothing loaded/)).toBeInTheDocument()
    await userEvent.type(getRegionInput(), 'x:1-10{Escape}')
    await userEvent.click(screen.getByRole('button', { name: 'Go' }))
    await waitFor(() => {
      expect(window.location.search).toContain('region=x:1-10')
    })

    await userEvent.click(screen.getByTestId('regionHistoryBack'))

    await waitFor(() => {
      expect(getRegionInput().value).toEqual('17:1-100')
    })
    expect(screen.queryByText(/Nothing loaded/)).not.toBeInTheDocument()
  })
})

describe('loading and empty states', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/')
  })

  it('says what it is waiting for while the view loads', async () => {
    renderApp(fakeAPI({ getChunkedData: () => new Promise(() => {}) }))

    expect(await screen.findByText('Loading 17:1-100…')).toBeInTheDocument()
  })

  it('says there is nothing to show once no view is selected', async () => {
    renderApp()
    await uploadCustomFiles()

    expect(await screen.findByText(/Nothing loaded/)).toBeInTheDocument()
  })

  it('clears the drawn map when the view goes away', async () => {
    renderApp()
    await drawSyntheticExample()

    await uploadCustomFiles()

    await waitFor(() => {
      expect(document.querySelector('#tubeMapSVG svg')).toBeNull()
    })
  })
})

// Past a point the fetch itself is what hangs the browser, so a wide region
// is held before it, whether it was typed or arrived in a link.
describe('wide regions', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/')
  })

  const recordingAPI = (asked: string[]) =>
    fakeAPI({
      getChunkedData: target => {
        asked.push(target.region)
        return Promise.resolve({})
      },
    })

  const goTo = async (region: string) => {
    await userEvent.clear(getRegionInput())
    await userEvent.type(getRegionInput(), region)
    await userEvent.click(screen.getByRole('button', { name: 'Go' }))
  }

  it('holds the fetch until told to load anyway, once per view', async () => {
    const asked: string[] = []
    renderApp(recordingAPI(asked))
    await waitFor(() => {
      expect(asked).toEqual(['17:1-100'])
    })

    await goTo('17:1-1000000')

    expect(
      await screen.findByText(/This region is 999,999 bp wide/),
    ).toBeInTheDocument()
    expect(asked).toEqual(['17:1-100'])

    await userEvent.click(screen.getByRole('button', { name: 'Load anyway' }))
    await waitFor(() => {
      expect(asked).toEqual(['17:1-100', '17:1-1000000'])
    })
    expect(screen.queryByText(/bp wide/)).not.toBeInTheDocument()

    await goTo('17:1-2000000')

    expect(
      await screen.findByText(/This region is 1,999,999 bp wide/),
    ).toBeInTheDocument()
    expect(asked).toEqual(['17:1-100', '17:1-1000000'])
  })

  it('keeps a wide region it was told to load when only the gene file changes', async () => {
    const asked: string[] = []
    renderApp(recordingAPI(asked))
    await waitFor(() => {
      expect(asked).toEqual(['17:1-100'])
    })
    await goTo('17:1-1000000')
    await userEvent.click(
      await screen.findByRole('button', { name: 'Load anyway' }),
    )
    await waitFor(() => {
      expect(asked).toEqual(['17:1-100', '17:1-1000000'])
    })

    await userEvent.click(screen.getByTestId('fileMenuButton'))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Gene file…' }))
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Gene file URL' }),
      'genes.bed',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Show genes' }))

    await waitFor(() => {
      expect(window.location.search).toContain('genes=genes.bed')
    })
    expect(screen.queryByText(/bp wide/)).not.toBeInTheDocument()
    expect(asked).toEqual(['17:1-100', '17:1-1000000'])
  })

  it('recolors from Manage tracks at once, without fetching or a history entry', async () => {
    const asked: string[] = []
    renderApp(recordingAPI(asked))
    await waitFor(() => {
      expect(asked).toEqual(['17:1-100'])
    })
    const entries = window.history.length

    await userEvent.click(screen.getByTestId('fileMenuButton'))
    await userEvent.click(screen.getByTestId('manageTracks'))
    await userEvent.click(
      screen.getByRole('combobox', { name: /^Palette for Reference path/ }),
    )
    await userEvent.click(screen.getByRole('option', { name: 'Reds' }))

    await waitFor(() => {
      expect(window.location.search).toContain('reds')
    })
    expect(asked).toEqual(['17:1-100'])
    expect(window.history.length).toBe(entries)
  })

  it('opens a shared link to a wide region on the notice', async () => {
    window.history.replaceState(
      null,
      '',
      '/?region=x:1-500000&tracks=graph:x.vg',
    )
    vi.resetModules()
    const { default: UrlApp } = await import('./App.tsx')
    const asked: string[] = []
    render(
      <SWRConfig value={{ provider: () => new Map() }}>
        <UrlApp apis={[recordingAPI(asked)]} />
      </SWRConfig>,
    )

    expect(
      await screen.findByText(/This region is 499,999 bp wide/),
    ).toBeInTheDocument()
    expect(asked).toEqual([])
  })
})

describe('leaving a view before it loads', () => {
  const pick = async (name: string) => {
    await userEvent.click(screen.getByTestId('examplesMenuButton'))
    await userEvent.click(screen.getByRole('menuitem', { name }))
  }

  it('stops its fetch without reporting it, and fetches it again on the way back', async () => {
    const asked: string[] = []
    const aborted: string[] = []
    renderApp(
      fakeAPI({
        getChunkedData: (target, signal) => {
          asked.push(target.region)
          return new Promise((_resolve, reject) => {
            signal?.addEventListener('abort', () => {
              aborted.push(target.region)
              reject(new DOMException('Aborted', 'AbortError'))
            })
          })
        },
      }),
    )
    await pick('cactus')
    await pick('vg "small" example')
    await waitFor(() => {
      expect(aborted).toEqual(['17:1-100', 'ref:1-100'])
    })

    await pick('cactus')
    await waitFor(() => {
      expect(asked).toEqual(['17:1-100', 'ref:1-100', 'x:1-100', 'ref:1-100'])
    })
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
  })

  // Back on a view before its aborted fetch settled, SWR waits on that fetch
  // and retries once it fails. The retry used to be marked finished as it
  // started, so it ran with no loading overlay.
  it('shows the retried fetch as loading when the view is back before its abort lands', async () => {
    const asked: string[] = []
    const settleAbort = new Map<string, () => void>()
    renderApp(
      fakeAPI({
        getChunkedData: (target, signal) => {
          asked.push(target.region)
          if (target.region === '17:1-100') {
            return Promise.resolve({})
          }
          return new Promise((_resolve, reject) => {
            signal?.addEventListener('abort', () => {
              settleAbort.set(target.region, () => {
                reject(new DOMException('Aborted', 'AbortError'))
              })
            })
          })
        },
      }),
    )
    // A drawn view for keepPreviousData to hold, so loading shows as the
    // overlay rather than the empty-state loader.
    await userEvent.click(screen.getByTestId('examplesMenuButton'))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Inversions' }))
    await waitFor(() => {
      expect(document.querySelector('#tubeMapSVG svg')).toBeTruthy()
    })
    await pick('cactus')
    await pick('vg "small" example')
    await pick('cactus')

    await act(async () => {
      settleAbort.get('ref:1-100')!()
      await new Promise(resolve => setTimeout(resolve, 20))
    })
    await waitFor(() => {
      expect(asked.filter(region => region === 'ref:1-100')).toHaveLength(2)
    })
    expect(screen.getByTestId('tubeMapLoadingOverlay')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
  })

  // Only an abort of the app's own fetch is a view left behind; retrying any
  // other AbortError would never end.
  it('reports an AbortError it did not cause as an error', async () => {
    let calls = 0
    renderApp(
      fakeAPI({
        getChunkedData: () => {
          calls += 1
          return Promise.reject(
            new DOMException('Upstream gave up', 'AbortError'),
          )
        },
      }),
    )

    expect(await screen.findByText(/Upstream gave up/)).toBeInTheDocument()
    expect(calls).toBe(1)
  })
})

describe('abridged walks', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/')
  })

  const graph = {
    node: [{ id: 1, sequence: 'ACGT', sequenceLength: 4 }],
    path: [
      {
        name: 'ref',
        mapping: [
          {
            position: { node_id: 1 },
            edit: [{ from_length: 4, to_length: 4 }],
          },
        ],
      },
    ],
  }

  const cut = (hollow: boolean) =>
    abridgedCut([abridgedWalk('HG00097#1#chr6', hollow ? 460 : 0)])

  it('asks for a haplotype in full once its chip is clicked, for every region until it is shown as length only again', async () => {
    const asked: (Unabridged | undefined)[] = []
    renderApp(
      fakeAPI({
        getChunkedData: target => {
          asked.push(target.unabridged)
          return Promise.resolve({
            graph,
            abridged: cut(target.unabridged === undefined),
          })
        },
      }),
    )

    await userEvent.click(
      await screen.findByRole('button', { name: /^Load HG00097#1 in full/ }),
    )
    await waitFor(() => {
      expect(asked).toEqual([undefined, ['HG00097#1']])
    })

    await userEvent.clear(getRegionInput())
    await userEvent.type(getRegionInput(), '17:1-200')
    await userEvent.click(screen.getByRole('button', { name: 'Go' }))
    await waitFor(() => {
      expect(asked).toHaveLength(3)
    })
    expect(asked[2]).toEqual(['HG00097#1'])

    await userEvent.click(
      screen.getByRole('button', {
        name: 'Show HG00097#1 as length only again',
      }),
    )
    await waitFor(() => {
      expect(asked).toHaveLength(4)
    })
    expect(asked[3]).toBeUndefined()
  })

  it('writes the haplotypes loaded in full to the address', async () => {
    renderApp(
      fakeAPI({
        getChunkedData: () => Promise.resolve({ graph, abridged: cut(true) }),
      }),
    )

    await userEvent.click(
      await screen.findByRole('button', { name: /^Load HG00097#1 in full/ }),
    )
    await waitFor(() => {
      expect(window.location.search).toContain('unabridged=HG00097%231')
    })
  })
})

describe('a walk file past the draw limit', () => {
  beforeEach(() => {
    window.history.replaceState(
      null,
      '',
      '/?tracks=graph:x.walks.gz&region=x:1-100',
    )
  })
  afterEach(() => {
    window.history.replaceState(null, '', '/')
  })

  const step = {
    position: { node_id: 1 },
    edit: [{ from_length: 4, to_length: 4 }],
  }
  const graphOf = (steps: number) => ({
    node: [{ id: 1, sequence: 'ACGT', sequenceLength: 4 }],
    path: [{ name: 'ref', mapping: Array.from({ length: steps }, () => step) }],
  })

  it('tells the backend what the map draws without asking, and nothing of it once told to draw anyway, for that region alone', async () => {
    const budgets: (number | undefined)[] = []
    renderApp(
      fakeAPI({
        getChunkedData: target => {
          budgets.push(target.visitLimit)
          return Promise.resolve({
            graph: graphOf(target.visitLimit === 30_000 ? 30_001 : 2),
          })
        },
      }),
    )

    await userEvent.click(
      await screen.findByRole('button', { name: 'Draw anyway' }),
    )
    await waitFor(() => {
      expect(budgets).toEqual([30_000, undefined])
    })
    await waitFor(() => {
      expect(document.querySelector('#tubeMapSVG svg')).not.toBeNull()
    })

    await userEvent.clear(getRegionInput())
    await userEvent.type(getRegionInput(), 'x:1-200')
    await userEvent.click(screen.getByRole('button', { name: 'Go' }))
    await waitFor(() => {
      expect(budgets).toEqual([30_000, undefined, 30_000])
    })
  })
})

describe('a gene file', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const graph = {
    node: [{ id: 1, sequence: 'ACGT', sequenceLength: 4 }],
    path: [
      {
        name: 'ref',
        indexOfFirstBase: 0,
        mapping: [
          {
            position: { node_id: 1 },
            edit: [{ from_length: 4, to_length: 4 }],
          },
        ],
      },
    ],
  }

  const drawn = () => document.querySelector('#tubeMapSVG svg')
  const geneLane = () => document.querySelector('#tubeMapSVG .gene-lane')

  const openGeneFile = async () => {
    await userEvent.click(screen.getByTestId('fileMenuButton'))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Gene file…' }))
  }

  const typeGeneFile = async (url: string) => {
    await openGeneFile()
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Gene file URL' }),
      url,
    )
  }

  it('draws the map without waiting on it, then the genes once they are read, and fetches no graph for it', async () => {
    let graphFetches = 0
    renderApp(
      fakeAPI({
        getChunkedData: () => {
          graphFetches += 1
          return Promise.resolve({ graph })
        },
      }),
    )
    await waitFor(() => {
      expect(drawn()).toBeTruthy()
    })
    let answer: (response: Response) => void = () => {}
    vi.stubGlobal(
      'fetch',
      () =>
        new Promise<Response>(resolve => {
          answer = resolve
        }),
    )

    await typeGeneFile('slow-genes.bed')
    await userEvent.click(screen.getByRole('button', { name: 'Show genes' }))

    await waitFor(() => {
      expect(window.location.search).toContain('genes=slow-genes.bed')
    })
    expect(drawn()).toBeTruthy()
    expect(geneLane()).toBeNull()

    answer(new Response('ref\t0\t4\tGENE1\t0\t+'))

    await waitFor(() => {
      expect(geneLane()).toHaveTextContent('GENE1')
    })
    expect(graphFetches).toBe(1)

    await openGeneFile()
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }))

    await waitFor(() => {
      expect(geneLane()).toBeNull()
    })
    expect(window.location.search).not.toContain('genes=')
    expect(graphFetches).toBe(1)
  })

  it('says why no genes are drawn when the file fails to load, keeps the map, and reads it again on Retry', async () => {
    renderApp(fakeAPI({ getChunkedData: () => Promise.resolve({ graph }) }))
    await waitFor(() => {
      expect(drawn()).toBeTruthy()
    })
    vi.stubGlobal('fetch', () =>
      Promise.resolve(new Response('', { status: 404 })),
    )

    await typeGeneFile('missing-genes.bed')
    await userEvent.keyboard('{Enter}')

    expect(
      await screen.findByText(/HTTP 404 fetching .*missing-genes\.bed/),
    ).toBeInTheDocument()
    expect(drawn()).toBeTruthy()
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    vi.stubGlobal('fetch', () =>
      Promise.resolve(new Response('ref\t0\t4\tGENE1\t0\t+')),
    )
    await userEvent.click(
      within(screen.getByTestId('genesRefused')).getByRole('button', {
        name: 'Retry',
      }),
    )

    await waitFor(() => {
      expect(geneLane()).toHaveTextContent('GENE1')
    })
    expect(screen.queryByTestId('genesRefused')).not.toBeInTheDocument()
  })

  it('is not offered for a demo dataset', async () => {
    renderApp()
    await drawSyntheticExample()

    await userEvent.click(screen.getByTestId('fileMenuButton'))

    expect(
      screen.queryByRole('menuitem', { name: 'Gene file…' }),
    ).not.toBeInTheDocument()
  })
})
