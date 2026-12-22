import { bpLabel } from '@jbrowse/graph-fold'
import { FACET_FIELDS } from '@jbrowse/tubemap-core'
import Box from '@mui/material/Box'
import Divider from '@mui/material/Divider'
import ListSubheader from '@mui/material/ListSubheader'
import MenuItem from '@mui/material/MenuItem'
import Select from '@mui/material/Select'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { useState } from 'react'

import { FOLD_THRESHOLDS, MOST_WALKS } from '../util/foldVariants.ts'
import { MAX_MAPPING_QUALITY } from '../util/mappingQuality.ts'
import {
  foldThreshold,
  ignoresStrand,
  liftedWalks,
  mappingQualityCutoff,
  mergesNodes,
  mostWalks,
  NODE_LABEL_FIELDS,
  nodeLabelField,
  nodeOpacity,
  nodeWidthScale,
  readEncoding,
  readStat,
  showsReads,
  showsSoftclips,
  tubeStat,
  withFacet,
  withFold,
  withLifted,
  withMappingQualityCutoff,
  withMerge,
  withNodeEncoding,
  withNodeLabels,
  withReadColor,
  withReadOpacity,
  withReads,
  withTubeStat,
  withUnstrand,
  type ViewSpec,
} from '../util/viewSpec.ts'
import { AppBarMenu } from './AppBarMenu.tsx'
import { CheckboxMenuItem } from './CheckboxMenuItem.tsx'
import { OpenInPanbandageMenuItem } from './OpenInPanbandageMenuItem.tsx'
import PathVisibilityPanel from './PathVisibilityPanel.tsx'
import { PopupDialog } from './PopupDialog.tsx'

import type { ViewTarget } from '../Types.ts'
import type { ReactNode } from 'react'

const MAPPING_QUALITY_VALUES = Array.from(
  { length: MAX_MAPPING_QUALITY + 1 },
  (_, i) => i,
)

// A link may state a cutoff the menu does not offer, which it then lists
function cutoffChoices(cutoff: number) {
  return MAPPING_QUALITY_VALUES.includes(cutoff)
    ? MAPPING_QUALITY_VALUES
    : [...MAPPING_QUALITY_VALUES, cutoff].toSorted((a, b) => a - b)
}

const NODE_LABEL_NAMES: Partial<Record<string, string>> = {
  sequence: 'bases',
  node: 'id',
  length: 'length',
}

const SELECT_PROPS = {
  variant: 'standard',
  sx: { minWidth: 72, typography: 'body2' },
} as const

// The enclosing Menu treats keystrokes as item navigation, which would
// swallow the Select's own keyboard handling.
function SelectMenuRow({
  label,
  labelId,
  helpText,
  children,
}: {
  label: string
  labelId: string
  helpText: string
  children: ReactNode
}) {
  return (
    <Tooltip title={helpText} placement="right" enterDelay={400} describeChild>
      <Box
        sx={{
          pl: 4,
          pr: 3,
          py: 1,
          display: 'flex',
          alignItems: 'center',
          gap: 4,
        }}
        onKeyDown={e => {
          e.stopPropagation()
        }}
      >
        <Typography variant="body2" id={labelId} sx={{ flexGrow: 1 }}>
          {label}
        </Typography>
        {children}
      </Box>
    </Tooltip>
  )
}

// Banding merges (+A→+B) with (-B→-A) under it, haplotype bands as well as
// read bands, so it shows wherever either draws
function IgnoreStrandItem({
  spec,
  onSpecChange,
}: {
  spec: ViewSpec
  onSpecChange: (spec: ViewSpec) => void
}) {
  return (
    <CheckboxMenuItem
      label="Ignore strand"
      checked={ignoresStrand(spec)}
      onToggle={() => {
        onSpecChange(withUnstrand(spec, !ignoresStrand(spec)))
      }}
      helpText="Treat forward and reverse strands as equivalent: reads stop taking their reverse-strand colors, and banding merges (+A→+B) with (-B→-A) into one band, for haplotype bands as well as read bands."
    />
  )
}

interface ViewMenuProps {
  legendVisible: boolean
  toggleLegend: () => void
  spec: ViewSpec
  onSpecChange: (spec: ViewSpec) => void
  // Whether the graph on screen is folded, which a graph the fold refuses is
  // not, whatever the setting
  folded: boolean
  compressedViewLocked?: boolean
  // Whether a read track is loaded, without which the Reads menu has nothing
  // to act on
  hasReads: boolean
  // The columns of the node table the view reads, which labels can name
  nodeColumns: readonly string[]
  panbandageViewTarget: ViewTarget | undefined
  trackFileBaseURI: string | undefined
}

export function ViewMenu({
  legendVisible,
  toggleLegend,
  spec,
  onSpecChange,
  folded,
  compressedViewLocked,
  hasReads,
  nodeColumns,
  panbandageViewTarget,
  trackFileBaseURI,
}: ViewMenuProps) {
  const [visibilityDialogOpen, setVisibilityDialogOpen] = useState(false)
  const readsShown = hasReads && showsReads(spec)
  const perRead = readsShown && readStat(spec) === 'identity'
  const haplotypesBanded = !folded && tubeStat(spec) === 'band'
  const width = nodeWidthScale(spec)
  const opacity = nodeOpacity(spec)
  const label = nodeLabelField(spec)
  const { color, opacity: readOpacity } = readEncoding(spec)
  return (
    <>
      <AppBarMenu label="View" testid="viewMenuButton">
        {close => (
          <>
            <ListSubheader>Display</ListSubheader>
            <CheckboxMenuItem
              label="Show legend"
              checked={legendVisible}
              onToggle={() => {
                toggleLegend()
              }}
              testid="legendToggleMenuItem"
            />
            <SelectMenuRow
              label="Label nodes by"
              labelId="nodeLabelsLabel"
              helpText="Writes a label over each node: its bases, drawn where a node is a base to the character; its id; its length; or its value in a column of the node table a link names with nodes=, whose columns are listed here once it is read."
            >
              <Select
                {...SELECT_PROPS}
                labelId="nodeLabelsLabel"
                value={label}
                onChange={e => {
                  onSpecChange(withNodeLabels(spec, e.target.value))
                }}
                data-testid="nodeLabelsSelect"
              >
                {[
                  ...new Set([...NODE_LABEL_FIELDS, ...nodeColumns, label]),
                ].map(field => (
                  <MenuItem value={field} key={field}>
                    {NODE_LABEL_NAMES[field] ?? field}
                  </MenuItem>
                ))}
              </Select>
            </SelectMenuRow>
            {compressedViewLocked ? null : (
              <CheckboxMenuItem
                label="Compressed view"
                checked={width === 'log'}
                onToggle={() => {
                  onSpecChange(
                    withNodeEncoding(spec, {
                      width: {
                        scale: { type: width === 'log' ? 'identity' : 'log' },
                      },
                    }),
                  )
                }}
                helpText="Uses a logarithmic scale for node width instead of a linear one, so very long nodes don't visually dominate short ones. Sequence bases are not rendered in this mode."
              />
            )}
            <CheckboxMenuItem
              label="Fully transparent nodes"
              checked={opacity === 0}
              onToggle={() => {
                onSpecChange(
                  withNodeEncoding(spec, {
                    opacity: { value: opacity === 0 ? 1 : 0 },
                  }),
                )
              }}
              helpText="Makes graph nodes fully transparent so only the colored read paths passing through them are visible, giving an unobstructed view of alignment patterns."
            />
            <ListSubheader>Graph</ListSubheader>
            {folded ? null : (
              <>
                <CheckboxMenuItem
                  label="Merge node chains"
                  checked={mergesNodes(spec)}
                  onToggle={() => {
                    onSpecChange(withMerge(spec, !mergesNodes(spec)))
                  }}
                  helpText="Merges consecutive nodes that only ever connect to each other with no branching, collapsing simple linear paths into single nodes for a cleaner layout."
                />
                <CheckboxMenuItem
                  label="Band haplotypes (Sankey)"
                  checked={tubeStat(spec) === 'band'}
                  onToggle={() => {
                    onSpecChange(
                      withTubeStat(
                        spec,
                        tubeStat(spec) === 'band' ? 'identity' : 'band',
                      ),
                    )
                  }}
                  helpText="Aggregates the non-reference haplotypes into one band per node→node edge, shaded by the share of haplotypes that take it, while reads stay on screen beneath them. Reads → Coarsened (Sankey) view still decides whether those reads draw one by one or as bands."
                />
              </>
            )}
            {haplotypesBanded && !readsShown ? (
              <IgnoreStrandItem spec={spec} onSpecChange={onSpecChange} />
            ) : null}
            <SelectMenuRow
              label="Fold variants under"
              labelId="foldVariantsLabel"
              helpText="Merges every variant shorter than this into the reference, so the structural variants are what is left: each insertion, deletion and inversion at least this long is kept and labelled under the map with its size and how many haplotypes carry it. Insertions of nearly one size at one site are drawn as one dashed box, labelled with their size range and how many lengths it stands for. A merged node is as wide as it is long, at a scale that fits the map to the window, unless Compressed view is on, and clicking it says how many nodes it holds. Chevrons mark a tube where it runs backward, through an inversion. Each walk left is drawn as its own tube, so banding is off while folded, as is faceting, and reads are hidden, since they map to the nodes that were merged away. A graph whose reference passes a node more than once is not folded, and a notice above the map says why."
            >
              <Select
                {...SELECT_PROPS}
                labelId="foldVariantsLabel"
                value={foldThreshold(spec)}
                onChange={e => {
                  onSpecChange(withFold(spec, Number(e.target.value)))
                }}
                data-testid="foldVariantsSelect"
              >
                {FOLD_THRESHOLDS.map(threshold => (
                  <MenuItem value={threshold} key={threshold}>
                    {threshold === 0 ? 'off' : bpLabel(threshold)}
                  </MenuItem>
                ))}
              </Select>
            </SelectMenuRow>
            {folded ? (
              <SelectMenuRow
                label="Draw walks"
                labelId="mostWalksLabel"
                helpText="A crowded folded map can hold more walks than can be told apart. This draws the reference and only the walks the most haplotypes take. A line under the map, and in an exported figure, says how many haplotypes and variants that leaves out, which can be half of them. Every label still counts its carriers among all the haplotypes."
              >
                <Select
                  {...SELECT_PROPS}
                  labelId="mostWalksLabel"
                  value={mostWalks(spec)}
                  onChange={e => {
                    onSpecChange(
                      withFold(
                        spec,
                        foldThreshold(spec),
                        Number(e.target.value),
                      ),
                    )
                  }}
                  data-testid="mostWalksSelect"
                >
                  {MOST_WALKS.map(most => (
                    <MenuItem value={most} key={most}>
                      {most === 0 ? 'all' : `${most} most common`}
                    </MenuItem>
                  ))}
                </Select>
              </SelectMenuRow>
            ) : null}
            {folded ? null : (
              <SelectMenuRow
                label="Facet by"
                labelId="facetByLabel"
                helpText="Draws the graph once per group, stacked top to bottom under one zoom. A read group or read sample panel holds every haplotype and that group's reads. A haplotype sample panel holds the reference and the haplotypes whose PanSN name (sample#haplotype#contig) names that sample, with any other haplotypes in a last panel and the reads in one of their own below. A lifted walk panel holds every haplotype and draws one walk lifted over the rest in grey: one panel for each walk lifted in Path visibility, once two or more are, with the reads in a last panel; fewer draw one panel. Every panel shares node positions, so the same node lines up down the stack."
              >
                <Select
                  {...SELECT_PROPS}
                  labelId="facetByLabel"
                  value={spec.facet?.field ?? 'none'}
                  onChange={e => {
                    onSpecChange(
                      withFacet(
                        spec,
                        FACET_FIELDS.find(field => field === e.target.value) ??
                          null,
                      ),
                    )
                  }}
                  data-testid="facetBySelect"
                >
                  <MenuItem value="none">none</MenuItem>
                  {readsShown ? (
                    <MenuItem value="read_group">read group</MenuItem>
                  ) : null}
                  {readsShown ? (
                    <MenuItem value="sample_name">read sample</MenuItem>
                  ) : null}
                  <MenuItem value="sample">haplotype sample</MenuItem>
                  {haplotypesBanded ? null : (
                    <MenuItem value="walk">lifted walk</MenuItem>
                  )}
                </Select>
              </SelectMenuRow>
            )}
            <Divider />
            <MenuItem
              data-testid="pathVisibilityMenuItem"
              onClick={() => {
                setVisibilityDialogOpen(true)
                close()
              }}
            >
              Path visibility…
            </MenuItem>
            <OpenInPanbandageMenuItem
              viewTarget={panbandageViewTarget}
              trackFileBaseURI={trackFileBaseURI}
              close={close}
            />
          </>
        )}
      </AppBarMenu>
      {hasReads ? (
        <AppBarMenu label="Reads" testid="readsMenuButton">
          {() => (
            <>
              <CheckboxMenuItem
                label="Show sequence reads"
                checked={showsReads(spec)}
                onToggle={() => {
                  onSpecChange(withReads(spec, { show: !showsReads(spec) }))
                }}
              />
              {readsShown && !folded ? (
                <CheckboxMenuItem
                  label="Coarsened (Sankey) view"
                  checked={readStat(spec) === 'band'}
                  onToggle={() => {
                    onSpecChange(
                      withReads(spec, {
                        stat: readStat(spec) === 'band' ? 'identity' : 'band',
                      }),
                    )
                  }}
                  helpText="Aggregates the reads into one band per node→node edge, as thick as the number of reads that take it, trading per-read detail for regions of much higher coverage."
                />
              ) : null}
              {readsShown ? (
                <IgnoreStrandItem spec={spec} onSpecChange={onSpecChange} />
              ) : null}
              {perRead ? (
                <>
                  <CheckboxMenuItem
                    label="Show soft clips"
                    checked={showsSoftclips(spec)}
                    onToggle={() => {
                      onSpecChange(
                        withReads(spec, {
                          softclips: { show: !showsSoftclips(spec) },
                        }),
                      )
                    }}
                    helpText="Renders the soft-clipped portions of reads — bases that were not aligned to the reference — as colored extensions beyond the aligned segment."
                  />
                  <CheckboxMenuItem
                    label="Color by mapping quality"
                    checked={color.field === 'mapping_quality'}
                    onToggle={() => {
                      onSpecChange(
                        withReadColor(
                          spec,
                          color.field === 'mapping_quality'
                            ? 'strand'
                            : 'mapping_quality',
                        ),
                      )
                    }}
                    helpText="Colors each read by its mapping quality (MAPQ) score. Higher scores (more confident placements) appear darker; lower scores appear lighter."
                  />
                  <CheckboxMenuItem
                    label="Transparency by mapping quality"
                    checked={readOpacity !== undefined}
                    onToggle={() => {
                      onSpecChange(
                        withReadOpacity(
                          spec,
                          readOpacity === undefined
                            ? { field: 'mapping_quality' }
                            : undefined,
                        ),
                      )
                    }}
                    helpText="Makes reads with lower mapping quality more transparent, so high-confidence alignments stand out visually."
                  />
                </>
              ) : null}
              {readsShown ? (
                <SelectMenuRow
                  label="Mapping quality cutoff"
                  labelId="mappingQualityCutoffLabel"
                  helpText="Hides reads whose mapping quality (MAPQ) score falls below this value (0–60). Higher values show only the most confidently placed reads."
                >
                  <Select
                    {...SELECT_PROPS}
                    labelId="mappingQualityCutoffLabel"
                    value={mappingQualityCutoff(spec)}
                    data-testid="mappingQualityCutoffSelect"
                    onChange={e => {
                      onSpecChange(
                        withMappingQualityCutoff(spec, Number(e.target.value)),
                      )
                    }}
                  >
                    {cutoffChoices(mappingQualityCutoff(spec)).map(value => (
                      <MenuItem value={value} key={value}>
                        {value}
                      </MenuItem>
                    ))}
                  </Select>
                </SelectMenuRow>
              ) : null}
            </>
          )}
        </AppBarMenu>
      ) : null}
      <PopupDialog
        open={visibilityDialogOpen}
        close={() => {
          setVisibilityDialogOpen(false)
        }}
        title="Path visibility"
        width={null}
        testID="PathVisibility"
      >
        <PathVisibilityPanel
          {...(folded || tubeStat(spec) === 'band'
            ? {}
            : {
                lift: {
                  names: liftedWalks(spec),
                  onChange: names => {
                    onSpecChange(withLifted(spec, names))
                  },
                },
              })}
        />
      </PopupDialog>
    </>
  )
}
