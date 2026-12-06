import '../../config-client.js'
import { readFileSync } from 'node:fs'

import { pathsOf } from '../../testUtils.ts'
import { GBZBaseAPI } from '../GBZBaseAPI.ts'

const NAME = 'micb-kir3dl1.gfa.gz'

async function uploaded(api: GBZBaseAPI) {
  return await api.putFile(
    'graph',
    new window.File([readFileSync(`exampleData/${NAME}`)], NAME),
  )
}

describe('a plain GFA in the browser', () => {
  it('lists its paths and draws a region along one of them', async () => {
    const api = new GBZBaseAPI()
    const id = await uploaded(api)
    const { pathInfo } = await api.getPathInfo(id)
    expect(pathInfo.map(p => p.name)).toContain('GRCh38#0#chr6')
    const result = await api.getChunkedData({
      tracks: [{ trackFile: id, trackType: 'graph' }],
      region: 'GRCh38#chr6:31500000-31501000',
    })
    expect(pathsOf(result.graph)[0]?.name).toBe('GRCh38#0#chr6')
    expect(result.graph?.node.length).toBeGreaterThan(0)
  })

  it('refuses a node region, which a GFA has no index for', async () => {
    const api = new GBZBaseAPI()
    const id = await uploaded(api)
    await expect(
      api.getChunkedData({
        tracks: [{ trackFile: id, trackType: 'graph' }],
        region: 'node:1-10',
      }),
    ).rejects.toThrow('not a node region')
  })

  it('refuses a region wider than the node limit, saying what would fit', async () => {
    const api = new GBZBaseAPI(10)
    const id = await uploaded(api)
    await expect(
      api.getChunkedData({
        tracks: [{ trackFile: id, trackType: 'graph' }],
        region: 'GRCh38#chr6:31500000-31501000',
      }),
    ).rejects.toThrow(/more than 10 graph nodes.*would fit/)
  })
})
