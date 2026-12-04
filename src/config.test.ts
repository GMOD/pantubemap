// @vitest-environment node

import { readFileSync } from 'fs'

import config from './config.json' with { type: 'json' }
import { CONFIG_KEYS, TRACK_KEYS, VIEW_TARGET_KEYS } from './schemaKeys.ts'

const HPRC_F8_WALKS =
  'https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38-f8.GRCh38.walks.gz'

const hostedWalkFiles = config.DATA_SOURCES.flatMap(source =>
  source.tracks.map(track => track.trackFile),
).filter(file => file?.startsWith('https://') && file.endsWith('.walks.gz'))

describe('the hosted HPRC walk file', () => {
  it('is the format 8 file in the example data sources', () => {
    expect(hostedWalkFiles).toContain(HPRC_F8_WALKS)
    expect(hostedWalkFiles.filter(file => !file?.includes('-f8.'))).toEqual([])
  })

  it('is the format 8 file in docs/data.md', () => {
    const doc = readFileSync('docs/data.md', 'utf-8')
    expect(doc).toContain(HPRC_F8_WALKS)
    expect(doc).not.toMatch(/hprc-v2\.1-mc-(grch38|chm13)\.\w+\.walks\.gz/)
  })
})

// docs/schema.md's tables come from schemaKeys.ts, which the types keep whole;
// this catches a key config.json states that no type has
describe('schemaKeys.ts', () => {
  const sourceKeys = new Set(config.DATA_SOURCES.flatMap(Object.keys))
  const trackKeys = new Set(
    config.DATA_SOURCES.flatMap(source => source.tracks.flatMap(Object.keys)),
  )

  it.each(Object.keys(config))('documents config.json key %s', key => {
    expect(Object.keys(CONFIG_KEYS)).toContain(key)
  })

  it.each([...sourceKeys])('documents data source key %s', key => {
    expect(Object.keys(VIEW_TARGET_KEYS)).toContain(key)
  })

  it.each([...trackKeys])('documents track key %s', key => {
    expect(Object.keys(TRACK_KEYS)).toContain(key)
  })
})
