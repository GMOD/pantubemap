import { useState } from 'react'
import type { ReactNode } from 'react'
import Box from '@mui/material/Box'
import Divider from '@mui/material/Divider'
import ListSubheader from '@mui/material/ListSubheader'
import MenuItem from '@mui/material/MenuItem'
import Select from '@mui/material/Select'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import type { FacetBy } from '@jbrowse/tubemap-core'
import type { ViewTarget, VisOptionFlag, VisOptions } from '../Types.ts'
import { facetByFrom, MAX_MAPPING_QUALITY_CUTOFF } from '../util/visOptions.ts'
import { bpLabel } from '@jbrowse/graph-fold'
import { FOLD_THRESHOLDS } from '../util/foldVariants.ts'
import { AppBarMenu } from './AppBarMenu.tsx'
import { CheckboxMenuItem } from './CheckboxMenuItem.tsx'
import { OpenInBandageJsMenuItem } from './OpenInBandageJsMenuItem.tsx'
import { PopupDialog } from './PopupDialog.tsx'
import PathVisibilityPanel from './PathVisibilityPanel.tsx'

const MAPPING_QUALITY_VALUES = Array.from(
  { length: MAX_MAPPING_QUALITY_CUTOFF + 1 },
  (_, i) => i,
)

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

interface ViewMenuProps {
  legendVisible: boolean
  toggleLegend: () => void
  visOptions: VisOptions
  toggleVisOptionFlag: (flag: VisOptionFlag) => void
  handleMappingQualityCutoffChange: (value: number) => void
  handleFacetByChange: (value: FacetBy | null) => void
  handleFoldVariantsChange: (value: number) => void
  // Whether the graph on screen is folded, which a graph the fold refuses is
  // not, whatever the setting
  folded: boolean
  compressedViewLocked?: boolean
  // Whether a read track is loaded, without which the Reads menu has nothing
  // to act on
  hasReads: boolean
  bandageJsViewTarget: ViewTarget | undefined
  trackFileBaseURI: string | undefined
}

export function ViewMenu({
  legendVisible,
  toggleLegend,
  visOptions,
  toggleVisOptionFlag,
  handleMappingQualityCutoffChange,
  handleFacetByChange,
  handleFoldVariantsChange,
  folded,
  compressedViewLocked,
  hasReads,
  bandageJsViewTarget,
  trackFileBaseURI,
}: ViewMenuProps) {
  const [visibilityDialogOpen, setVisibilityDialogOpen] = useState(false)
  const readsShown = hasReads && visOptions.showReads
  const perRead = readsShown && !visOptions.coarsenedReadView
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
            <CheckboxMenuItem
              label="Show node labels"
              checked={visOptions.showNodeLabels}
              onToggle={() => {
                toggleVisOptionFlag('showNodeLabels')
              }}
              helpText="Displays the numeric node ID on each graph node."
            />
            {compressedViewLocked ? null : (
              <CheckboxMenuItem
                label="Compressed view"
                checked={visOptions.compressedView}
                onToggle={() => {
                  toggleVisOptionFlag('compressedView')
                }}
                helpText="Uses a logarithmic scale for node width instead of a linear one, so very long nodes don't visually dominate short ones. Sequence bases are not rendered in this mode."
              />
            )}
            <CheckboxMenuItem
              label="Fully transparent nodes"
              checked={visOptions.transparentNodes}
              onToggle={() => {
                toggleVisOptionFlag('transparentNodes')
              }}
              helpText="Makes graph nodes fully transparent so only the colored read paths passing through them are visible, giving an unobstructed view of alignment patterns."
            />
            <ListSubheader>Graph</ListSubheader>
            {folded ? null : (
              <>
                <CheckboxMenuItem
                  label="Merge node chains"
                  checked={visOptions.removeRedundantNodes}
                  onToggle={() => {
                    toggleVisOptionFlag('removeRedundantNodes')
                  }}
                  helpText="Merges consecutive nodes that only ever connect to each other with no branching, collapsing simple linear paths into single nodes for a cleaner layout."
                />
                <CheckboxMenuItem
                  label="Band haplotypes (Sankey)"
                  checked={visOptions.coarsenedHaplotypeView}
                  onToggle={() => {
                    toggleVisOptionFlag('coarsenedHaplotypeView')
                  }}
                  helpText="Aggregates the non-reference haplotypes into one band per node→node edge, shaded by the share of haplotypes that take it, while reads stay on screen beneath them. Reads → Coarsened (Sankey) view still decides whether those reads draw one by one or as bands."
                />
              </>
            )}
            <SelectMenuRow
              label="Fold variants under"
              labelId="foldVariantsLabel"
              helpText="Merges every variant shorter than this into the reference, so the structural variants are what is left: each insertion, deletion and inversion at least this long is kept and labelled under the map with its size and how many haplotypes carry it. Insertions of nearly one size at one site are drawn as one dashed box, labelled with their size range and how many lengths it stands for. A merged node is as wide as it is long, at a scale that fits the map to the window, unless Compressed view is on, and clicking it says how many nodes it holds. Chevrons mark a tube where it runs backward, through an inversion. Each walk left is drawn as its own tube, so banding is off while folded, as is faceting, and reads are hidden, since they map to the nodes that were merged away. A graph whose reference passes a node more than once is not folded, and a notice above the map says why."
            >
              <Select
                {...SELECT_PROPS}
                labelId="foldVariantsLabel"
                value={visOptions.foldVariantsBp}
                onChange={e => {
                  handleFoldVariantsChange(Number(e.target.value))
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
            {folded ? null : (
              <SelectMenuRow
                label="Facet by"
                labelId="facetByLabel"
                helpText="Draws the graph once per group, stacked top to bottom under one zoom. A read group or read sample panel holds every haplotype and that group's reads. A haplotype sample panel holds the reference and the haplotypes whose PanSN name (sample#haplotype#contig) names that sample, with any other haplotypes in a last panel and the reads in one of their own below. Every panel shares node positions, so the same node lines up down the stack."
              >
                <Select
                  {...SELECT_PROPS}
                  labelId="facetByLabel"
                  value={visOptions.facetBy ?? 'none'}
                  onChange={e => {
                    handleFacetByChange(facetByFrom(e.target.value) ?? null)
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
                  <MenuItem value="haplotype_sample">haplotype sample</MenuItem>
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
            <OpenInBandageJsMenuItem
              viewTarget={bandageJsViewTarget}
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
                checked={visOptions.showReads}
                onToggle={() => {
                  toggleVisOptionFlag('showReads')
                }}
              />
              {readsShown && !folded ? (
                <CheckboxMenuItem
                  label="Coarsened (Sankey) view"
                  checked={visOptions.coarsenedReadView}
                  onToggle={() => {
                    toggleVisOptionFlag('coarsenedReadView')
                  }}
                  helpText="Aggregates the reads into one band per node→node edge, as thick as the number of reads that take it, trading per-read detail for regions of much higher coverage."
                />
              ) : null}
              {readsShown ? (
                <CheckboxMenuItem
                  label="Ignore strand"
                  checked={visOptions.ignoreStrand}
                  onToggle={() => {
                    toggleVisOptionFlag('ignoreStrand')
                  }}
                  helpText="Treat forward and reverse strands as equivalent. Normal reads stop being colored by their auxPalette for reverse, and the Sankey view merges (+A→+B) with (-B→-A) into one band."
                />
              ) : null}
              {perRead ? (
                <>
                  <CheckboxMenuItem
                    label="Show soft clips"
                    checked={visOptions.showSoftClips}
                    onToggle={() => {
                      toggleVisOptionFlag('showSoftClips')
                    }}
                    helpText="Renders the soft-clipped portions of reads — bases that were not aligned to the reference — as colored extensions beyond the aligned segment."
                  />
                  <CheckboxMenuItem
                    label="Color by mapping quality"
                    checked={visOptions.colorReadsByMappingQuality}
                    onToggle={() => {
                      toggleVisOptionFlag('colorReadsByMappingQuality')
                    }}
                    helpText="Colors each read by its mapping quality (MAPQ) score. Higher scores (more confident placements) appear darker; lower scores appear lighter."
                  />
                  <CheckboxMenuItem
                    label="Transparency by mapping quality"
                    checked={visOptions.alphaReadsByMappingQuality}
                    onToggle={() => {
                      toggleVisOptionFlag('alphaReadsByMappingQuality')
                    }}
                    helpText="Makes reads with lower mapping quality more transparent, so high-confidence alignments stand out visually."
                  />
                  <SelectMenuRow
                    label="Mapping quality cutoff"
                    labelId="mappingQualityCutoffLabel"
                    helpText="Hides reads whose mapping quality (MAPQ) score falls below this value (0–60). Higher values show only the most confidently placed reads."
                  >
                    <Select
                      {...SELECT_PROPS}
                      labelId="mappingQualityCutoffLabel"
                      value={visOptions.mappingQualityCutoff}
                      onChange={e => {
                        handleMappingQualityCutoffChange(Number(e.target.value))
                      }}
                    >
                      {MAPPING_QUALITY_VALUES.map(value => (
                        <MenuItem value={value} key={value}>
                          {value}
                        </MenuItem>
                      ))}
                    </Select>
                  </SelectMenuRow>
                </>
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
        <PathVisibilityPanel />
      </PopupDialog>
    </>
  )
}
