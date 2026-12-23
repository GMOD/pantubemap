// What each key of the view spec takes and does, which `pnpm autogen` prints
// as docs/schema.md. The value lists come from the tables readViewSpec reads
// by, and the defaults from the getters the app draws with, so the page
// changes with them; viewSpec.test.ts fails when the reader takes a key that
// has no row here.
import {
  FACET_FIELDS,
  READ_FILTER_FIELDS,
  READ_FLAG_FIELDS,
  READ_PREDICATE_RULE,
} from '@jbrowse/tubemap-core'

import {
  FOLD_THRESHOLDS_BP,
  MOST_WALKS_DRAWN,
  MAPPING_QUALITY,
  NODE_LABEL_FIELDS,
  NODE_WIDTH_SCALES,
  nodeLabelField,
  nodeOpacity,
  nodeWidthScale,
  READ_COLOR_FIELDS,
  readEncoding,
  readStat,
  showsReads,
  showsSoftclips,
  STATS,
  STEP_TYPES,
  tubeStat,
  type ViewSpec,
} from './viewSpec.ts'

export interface KeyDoc {
  path: string
  takes: string
  unset: string
  description: string
}

export interface PartDoc {
  name: string
  description: string
  keys: readonly KeyDoc[]
}

const words = (values: readonly unknown[]) =>
  values.map(value => `\`${String(value)}\``).join(', ')

const word = (value: unknown) => `\`${String(value)}\``

const NONE: ViewSpec = {}

export const VIEW_SPEC_PARTS: readonly PartDoc[] = [
  {
    name: 'transform',
    description:
      'The steps run over the graph before layout. A folded graph is drawn with no facet and no bands, and without its reads, which map to the nodes the fold merged.',
    keys: [
      {
        path: 'transform',
        takes: `a list of steps, each at most once, in the order ${STEP_TYPES.join(', ')}`,
        unset: 'no steps',
        description: 'The steps, run in order',
      },
      {
        path: 'transform[].type',
        takes: words(STEP_TYPES),
        unset: 'required',
        description:
          '`fold` merges every variant under `threshold` bp into the reference; `merge` joins each chain of nodes with no branch between; `unstrand` drops the strand of every read and band, so (+A→+B) bands with (-B→-A) and nothing is colored by strand',
      },
      {
        path: 'transform[].threshold',
        takes: `${words(FOLD_THRESHOLDS_BP)}, on a \`fold\` step alone`,
        unset: 'required',
        description:
          "The size in bp under which `fold` merges a variant, the View menu's **Fold variants under**; see [views.md](views.md#folding-small-variants)",
      },
      {
        path: 'transform[].most',
        takes: `${words(MOST_WALKS_DRAWN)}, on a \`fold\` step alone`,
        unset: 'every walk',
        description:
          "How many folded walks are drawn beside the reference, those the most haplotypes take, with a line saying what is not shown: the View menu's **Draw walks**",
      },
    ],
  },
  {
    name: 'nodes',
    description:
      'The nodes. `nodes.encoding.width` takes `scale` alone and `scale` takes `type` alone.',
    keys: [
      {
        path: 'nodes.encoding.width.scale.type',
        takes: words(NODE_WIDTH_SCALES),
        unset: word(nodeWidthScale(NONE)),
        description:
          "A node's length as its width: a base a character (`identity`), or its log (`log`)",
      },
      {
        path: 'nodes.encoding.opacity.value',
        takes: 'a number from 0 to 1',
        unset: word(nodeOpacity(NONE)),
        description:
          "The opacity of a node's fill; `0` draws the outlines alone",
      },
    ],
  },
  {
    name: 'labels',
    description: 'The text drawn in each node.',
    keys: [
      {
        path: 'labels.nodes.field',
        takes: `${words(NODE_LABEL_FIELDS)}, or a column of the node table`,
        unset: word(nodeLabelField(NONE)),
        description:
          "Label each node with its bases, drawn where a node is a base to the character; its id; its length in bp; or its value in a column of the [node table](urlparams.md#nodes), where a node with no row and a column the table lacks name nothing. A merged chain of nodes takes its first node's id and value",
      },
    ],
  },
  {
    name: 'tubes',
    description: 'The haplotypes.',
    keys: [
      {
        path: 'tubes.stat',
        takes: words(STATS),
        unset: word(tubeStat(NONE)),
        description:
          'One tube per haplotype, or the haplotypes beside the reference as bands, one per edge, shaded by the share of haplotypes taking it',
      },
    ],
  },
  {
    name: 'walks',
    description:
      "The lifted walks, bandage-core's word: each listed haplotype keeps its color and draws over the rest, and every other haplotype, the reference among them, turns grey, so one path reads against the others. The reads keep their colors. A folded graph's tubes and banded haplotypes stand for many walks, so neither lifts. The View menu's **Path visibility…** dialog lifts them.",
    keys: [
      {
        path: 'walks',
        takes: 'a list of walks',
        unset: 'none lifted, every haplotype in its color',
        description: 'The walks to lift',
      },
      {
        path: 'walks[].name',
        takes: "a walk's name",
        unset: 'required',
        description:
          "The walk lifted, by its name or a piece's, which lifts every piece of it (odgi's `:start-end`, vg's `[start-end]` and a fourth PanSN field mark a piece), or by the start of one walk's PanSN name up to a `#`, as `HG00097#1`. Names resolve against the haplotypes shown, so a hidden one lifts nothing; a name that begins several walks, or none, lifts nothing, and a notice above the map says so",
      },
    ],
  },
  {
    name: 'reads',
    description:
      "The read alignments, stacked under the haplotypes whatever their `stat`. While the user has picked any read sets, the sets color the reads in place of `reads.encoding.color.field`; the sets are the sitting's own, so no spec names them.",
    keys: [
      {
        path: 'reads.show',
        takes: '`true`, `false`',
        unset: word(showsReads(NONE)),
        description: 'Draw the reads',
      },
      {
        path: 'reads.stat',
        takes: words(STATS),
        unset: word(readStat(NONE)),
        description:
          'One tube per read, or one band per edge as thick as the reads taking it',
      },
      {
        path: 'reads.filter',
        takes: 'a list of predicates',
        unset: 'none',
        description: `Draw only the reads that meet every predicate. ${READ_PREDICATE_RULE} The View menu's **Mapping quality cutoff** sets the \`gte\` of \`mapping_quality\` and keeps every other predicate.`,
      },
      {
        path: 'reads.filter[].field',
        takes: words(READ_FILTER_FIELDS),
        unset: 'required',
        description: 'The read field the predicate tests',
      },
      {
        path: 'reads.filter[].gte',
        takes: 'a number',
        unset: 'no such bound',
        description: 'The least the number may be',
      },
      {
        path: 'reads.filter[].gt',
        takes: 'a number',
        unset: 'no such bound',
        description: 'What the number must be above',
      },
      {
        path: 'reads.filter[].lte',
        takes: 'a number',
        unset: 'no such bound',
        description: 'The most the number may be',
      },
      {
        path: 'reads.filter[].lt',
        takes: 'a number',
        unset: 'no such bound',
        description: 'What the number must be below',
      },
      {
        path: 'reads.filter[].equal',
        takes: `text or \`null\`, and \`true\` or \`false\` on ${words(READ_FLAG_FIELDS)}`,
        unset: 'the predicate states `oneOf` or `noneOf`',
        description: 'The one value the field may hold',
      },
      {
        path: 'reads.filter[].oneOf',
        takes: 'a list of such values',
        unset: 'the predicate states `equal` or `noneOf`',
        description: 'The values the field may hold, any one of them',
      },
      {
        path: 'reads.filter[].noneOf',
        takes: 'a list of such values',
        unset: 'the predicate states `equal` or `oneOf`',
        description:
          'The values the field may not hold. A read that states none is kept unless the list holds `null`',
      },
      {
        path: 'reads.softclips.show',
        takes: '`true`, `false`',
        unset: word(showsSoftclips(NONE)),
        description: 'Draw the soft-clipped ends of reads',
      },
      {
        path: 'reads.encoding.color.field',
        takes: words(READ_COLOR_FIELDS),
        unset: word(readEncoding(NONE).color.field),
        description: 'What colors a read',
      },
      {
        path: 'reads.encoding.opacity.field',
        takes: words(MAPPING_QUALITY),
        unset: 'no fade',
        description: 'What fades a read',
      },
    ],
  },
  {
    name: 'facet',
    description:
      "The panels, stacked under one zoom. `read_group` and `sample_name` are read fields: every panel holds every haplotype and the reads with that value. `sample` is the sample in each haplotype's PanSN name: a panel holds the reference and that sample's haplotypes, and the reads go in a last panel of their own. `walk` gives each lifted walk a panel of every haplotype with that walk lifted over the rest, and the reads a last panel of their own, once `walks` lifts two or more; fewer draw one panel, as panbandage's figure does. Banded haplotypes have no walk to lift, so they draw one panel. The View menu's **Facet by** sets it.",
    keys: [
      {
        path: 'facet.field',
        takes: words(FACET_FIELDS),
        unset: 'one panel',
        description: 'One panel per value of this field',
      },
    ],
  },
  {
    name: 'encoding',
    description:
      "The reference's coordinate, which every part of the map shares. A rule outside the window draws nothing, and changing the rules fetches no new graph. Rules are positions on the data on screen, so the browser does not save them with the spec, and opening other files drops them.",
    keys: [
      {
        path: 'encoding.x.rules',
        takes: 'a list of rules',
        unset: 'none',
        description:
          "A dashed line through every panel at each position, as jbrowse spells a value axis's rules",
      },
      {
        path: 'encoding.x.rules[].value',
        takes: 'a whole number from 1',
        unset: 'required',
        description: "The rule's position on the reference, 1-based",
      },
      {
        path: 'encoding.x.rules[].label',
        takes: 'text',
        unset: 'the position',
        description: "The rule's label, drawn under the map",
      },
    ],
  },
]

// A spec stating every key, the page's example
export const EVERY_KEY_SPEC: ViewSpec = {
  transform: [
    { type: 'fold', threshold: 1000, most: 16 },
    { type: 'merge' },
    { type: 'unstrand' },
  ],
  nodes: {
    encoding: {
      width: { scale: { type: 'log' } },
      opacity: { value: 0.5 },
    },
  },
  labels: { nodes: { field: 'node' } },
  tubes: { stat: 'band' },
  walks: [{ name: 'HG00097#1' }],
  reads: {
    show: true,
    stat: 'band',
    filter: [
      { field: 'mapping_quality', gte: 20, lt: 60 },
      { field: 'score', gt: 0, lte: 500 },
      { field: 'read_group', oneOf: ['tumor', 'normal'] },
      { field: 'sample_name', noneOf: ['HG002'] },
      { field: 'is_reverse', equal: false },
    ],
    softclips: { show: false },
    encoding: {
      color: { field: 'mapping_quality' },
      opacity: { field: 'mapping_quality' },
    },
  },
  facet: { field: 'sample_name' },
  encoding: { x: { rules: [{ value: 146 }, { value: 152, label: 'C' }] } },
}
