// docs/schema.md's tables, from the description tables beside the code they
// describe: src/util/viewSpecKeys.ts and src/schemaKeys.ts
import config from '../../src/config.json' with { type: 'json' }
import {
  COLOR_RANGES,
  CONFIG_KEYS,
  type KeyDoc,
  MANIFEST_KEYS,
  TRACK_COLOR_KEYS,
  TRACK_KEYS,
  VIEW_PARAMS,
  VIEW_TARGET_KEYS,
} from '../../src/schemaKeys.ts'
import { TRACK_TYPES } from '../../src/urlViewTarget.ts'
import { COLOR_DOMAINS, paletteType } from '../../src/util/trackColor.ts'
import { isRecord } from '../../src/util/isRecord.ts'
import { STARTING_VIEW_SPEC } from '../../src/util/viewSpec.ts'
import { EVERY_KEY_SPEC, VIEW_SPEC_PARTS } from '../../src/util/viewSpecKeys.ts'
import { readFileSync } from 'node:fs'
import {
  code,
  markdownTable,
  sourceHeader,
  writeBlocks,
} from '@jbrowse/autogen'

const PAGE = 'docs/schema.md'
const LINK_PAGE = 'docs/urlparams.md'

const GENERATOR = 'scripts/autogen/schema.ts'

const header = (what: string, path: string) =>
  sourceHeader({ what, path, url: `../${path}` })

const keyTable = (rows: readonly (readonly [string, KeyDoc])[]) =>
  markdownTable(
    ['Key', 'Takes', 'Unset', 'What it does'],
    rows.map(([path, { takes, unset, description }]) => [
      code(path),
      takes,
      unset,
      description,
    ]),
  )

// One line a top-level key
const json = (value: unknown) =>
  [
    '```json',
    '{',
    Object.entries(isRecord(value) ? value : {})
      .map(
        ([key, entry]) => `  ${JSON.stringify(key)}: ${JSON.stringify(entry)}`,
      )
      .join(',\n'),
    '}',
    '```',
  ].join('\n')

function viewSpec() {
  return [
    header(
      "the view spec's description table, beside `readViewSpec`'s tables",
      'src/util/viewSpecKeys.ts',
    ),
    'A spec stating every key:',
    json(EVERY_KEY_SPEC),
    `The app opens on ${code(STARTING_VIEW_SPEC)}, as does the CLI when neither a flag nor a link states a spec.`,
    ...VIEW_SPEC_PARTS.flatMap(({ name, description, keys }) => [
      `### ${code(name)}`,
      description,
      keyTable(keys.map(key => [key.path, key])),
    ]),
  ].join('\n\n')
}

function track() {
  const tracks = config.DATA_SOURCES.flatMap(
    (dataSource): readonly unknown[] => dataSource.tracks,
  )
  const example = tracks.find(entry => isRecord(entry) && 'encoding' in entry)
  return [
    header("the track's description table", 'src/schemaKeys.ts'),
    'A track from the bundled `config.json`:',
    json(example),
    keyTable(Object.entries(TRACK_KEYS)),
    '### Track `encoding.color`',
    keyTable(Object.entries(TRACK_COLOR_KEYS)),
    'What each file type colors by, from `src/util/trackColor.ts`:',
    markdownTable(
      ['`trackType`', '`field`', '`domain`', '`range`'],
      [...new Set(TRACK_TYPES.map(paletteType))].map(type => [
        TRACK_TYPES.filter(trackType => paletteType(trackType) === type)
          .map(trackType => code(trackType))
          .join(', '),
        code(COLOR_DOMAINS[type].field),
        code(COLOR_DOMAINS[type].domain),
        COLOR_RANGES[type],
      ]),
    ),
  ].join('\n\n')
}

function shipped(value: unknown): string {
  return value === undefined
    ? 'unset'
    : Array.isArray(value) && value.some(entry => typeof entry === 'object')
      ? `${value.length} entries`
      : isRecord(value)
        ? Object.entries(value)
            .map(([key, entry]) => `${code(key)}: ${shipped(entry)}`)
            .join('; ')
        : code(value)
}

function configJson() {
  const shippedValues: Record<string, unknown> = config
  return [
    header(
      "`TubeMapConfig`'s description table and the shipped `src/config.json`",
      'src/schemaKeys.ts',
    ),
    markdownTable(
      ['Key', 'Takes', 'Shipped', 'Unset', 'What it does'],
      Object.entries(CONFIG_KEYS).map(
        ([key, { takes, unset, description }]) => [
          code(key),
          takes,
          shipped(shippedValues[key]),
          unset,
          description,
        ],
      ),
    ),
    '### A view in `DATA_SOURCES`',
    'Each entry of `DATA_SOURCES` is a view, as a link states one:',
    keyTable(Object.entries(VIEW_TARGET_KEYS)),
    "### A folder's `manifest.json`",
    `A server lists each subdirectory of \`dataPath\` that holds a \`manifest.json\` under **Discovered** in the Examples menu. The manifest takes a view's ${Object.keys(MANIFEST_KEYS).map(code).join(', ')}, every one optional, and a \`trackFile\` or \`bedFile\` with no \`/\` in it names a file in that folder.`,
  ].join('\n\n')
}

// GitHub's anchor for a heading
const anchor = (heading: string) =>
  heading
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, '')
    .replaceAll(' ', '-')

function linkParams() {
  const headings = new Set(
    [...readFileSync(LINK_PAGE, 'utf8').matchAll(/^### (.*)$/gm)].map(match =>
      match[1]!.replaceAll('`', ''),
    ),
  )
  return [
    header("the link parameters' description table", 'src/schemaKeys.ts'),
    markdownTable(
      ['Parameter', 'What it holds'],
      Object.entries(VIEW_PARAMS).map(([key, { description, section }]) => {
        const heading = section?.replaceAll('`', '')
        if (heading !== undefined && !headings.has(heading)) {
          throw new Error(`${LINK_PAGE} has no heading ${section}`)
        }
        return [
          heading === undefined
            ? code(key)
            : `[${code(key)}](urlparams.md#${anchor(heading)})`,
          description,
        ]
      }),
    ),
  ].join('\n\n')
}

writeBlocks(
  [
    { file: PAGE, name: 'view-spec', content: viewSpec() },
    { file: PAGE, name: 'track', content: track() },
    { file: PAGE, name: 'config', content: configJson() },
    { file: PAGE, name: 'link-params', content: linkParams() },
  ],
  GENERATOR,
)
