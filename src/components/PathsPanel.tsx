import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Chip from '@mui/material/Chip'
import CircularProgress from '@mui/material/CircularProgress'
import Collapse from '@mui/material/Collapse'
import Skeleton from '@mui/material/Skeleton'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Typography from '@mui/material/Typography'

import { HelpDialog } from './HelpDialog.tsx'
import { Icon } from './Icon.tsx'
import {
  DEFAULT_READ_RENDER_LIMIT,
  LARGE_REGION_BP,
} from './TubeMapContainer.tsx'
import { faChevronDown, faChevronRight } from './icons.ts'

import type { PathInfo } from '../Types.ts'

interface PathsPanelProps {
  pathInfo: PathInfo[]
  // Per-path read counts. `undefined` whole map = still computing (or no
  // read track loaded / API doesn't support it); missing key = computed
  // but zero. Used to mark heavy paths up-front so users avoid clicking
  // into regions that produce 100k+ SVG elements.
  readCounts?: Record<string, number>
  loadingMessage?: string
  // Set while the lengths of paths listed without one are being read
  lengthsLoading?: boolean
  onLoadPath: (region: string) => void
  onCopyToRegion: (region: string) => void
  isOpen: boolean
  onToggle: () => void
}

const BADGE_SX = { fontSize: '0.7em', height: 16, ml: 0.5 }

function regionFor(name: string, start: number, length: number) {
  return `${name}:${start}-${start + length - 1}`
}

function PathsPanel({
  pathInfo,
  readCounts,
  loadingMessage,
  lengthsLoading = false,
  onLoadPath,
  onCopyToRegion,
  isOpen,
  onToggle,
}: PathsPanelProps) {
  return (
    <Card sx={{ mt: 1, width: 'fit-content', maxWidth: '100%' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', pr: 0.5 }}>
        <Button
          variant="text"
          color="inherit"
          aria-expanded={isOpen}
          onClick={() => {
            onToggle()
          }}
          sx={{ textTransform: 'none', userSelect: 'none', px: 1.5 }}
        >
          <Icon
            icon={isOpen ? faChevronDown : faChevronRight}
            style={{ width: 12, marginRight: 8 }}
          />
          Paths in this graph
          <Typography
            component="span"
            variant="caption"
            color="text.secondary"
            sx={{ ml: 1 }}
          >
            {loadingMessage === undefined ? (
              `(${pathInfo.length})`
            ) : (
              <CircularProgress size={10} aria-label={loadingMessage} />
            )}
          </Typography>
        </Button>
        <HelpDialog title="Paths in this graph">
          <p>
            These are the named paths embedded in the pangenome graph file (e.g.
            reference chromosomes or haplotypes stored in a GBZ/VG/XG graph).
          </p>
          <p>
            Click <strong>Load</strong> next to a path to navigate to its full
            extent in the tube map, or <strong>Copy to region</strong> to put
            the path into the Region field above so you can edit the range
            before loading.
          </p>
          <p>
            Paths longer than {LARGE_REGION_BP.toLocaleString()} bp are marked{' '}
            <Chip label="large" color="warning" /> — loading one whole can hang
            the browser, so the map asks before it fetches.
          </p>
          <p>
            For long paths it's usually faster to type a subrange directly into
            the <strong>Region</strong> field above, using the syntax{' '}
            <code>pathName:start-end</code> (e.g. <code>chr1:0-5000</code>),
            instead of loading the entire path.
          </p>
        </HelpDialog>
      </Box>
      <Collapse in={isOpen}>
        <CardContent
          sx={{
            maxHeight: '200px',
            overflowY: 'auto',
            p: 0,
            '&:last-child': { pb: 0 },
          }}
        >
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell>Length</TableCell>
                {readCounts !== undefined && <TableCell>Reads</TableCell>}
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {loadingMessage !== undefined && (
                <TableRow>
                  <TableCell>
                    <Skeleton width={60} />
                  </TableCell>
                  <TableCell>
                    <Skeleton width={80} />
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    <Skeleton variant="rounded">
                      <Button variant="outlined">Copy to region</Button>
                      <Button variant="contained">Load</Button>
                    </Skeleton>
                  </TableCell>
                </TableRow>
              )}
              {pathInfo.map(({ name, start = 0, length, cyclic }) => {
                const large = length !== null && length > LARGE_REGION_BP
                const reads = readCounts?.[name] ?? 0
                // Mirror the per-region read cap in TubeMapContainer: anything
                // above the cap will render subsampled by default. Surface as
                // a warning so the user doesn't click in blind.
                const heavyReads =
                  readCounts !== undefined && reads > DEFAULT_READ_RENDER_LIMIT
                return (
                  <TableRow key={`${name}:${start}`} hover>
                    <TableCell>
                      {name}
                      {cyclic && (
                        <Chip label="cyclic" color="info" sx={BADGE_SX} />
                      )}
                      {start > 0 && (
                        // A contig split into fragments contributes one row per
                        // fragment, all under the same name — HPRC v2.1 has
                        // eleven CHM13#chr2 rows — so the offset is the only
                        // thing that tells them apart, and it is what Load
                        // sends to the Region field.
                        <Box
                          component="span"
                          sx={{
                            display: 'block',
                            color: 'text.secondary',
                            fontSize: '0.75em',
                          }}
                        >
                          from {start.toLocaleString()}
                        </Box>
                      )}
                    </TableCell>
                    <TableCell>
                      {length !== null ? (
                        `${length.toLocaleString()} bp`
                      ) : lengthsLoading ? (
                        <Skeleton width={80} data-testid="pathLengthLoading" />
                      ) : (
                        '—'
                      )}
                      {large && (
                        <Chip
                          label="large"
                          color="warning"
                          sx={BADGE_SX}
                          title="Loading the whole path asks first, since a window this wide can hang the browser"
                        />
                      )}
                    </TableCell>
                    {readCounts !== undefined && (
                      <TableCell title="Approximate count of reads aligned to nodes in this path's range">
                        {reads > 0 ? `~${reads.toLocaleString()}` : '—'}
                        {heavyReads && (
                          <Chip
                            label="heavy"
                            color="warning"
                            sx={BADGE_SX}
                            title="High coverage — will be subsampled by default to keep the browser responsive"
                          />
                        )}
                      </TableCell>
                    )}
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      {length !== null && (
                        <>
                          <Button
                            variant="outlined"
                            sx={{ mr: 0.5 }}
                            title="Copy region into the Region field above so you can edit the range before loading"
                            onClick={() => {
                              onCopyToRegion(regionFor(name, start, length))
                            }}
                          >
                            Copy to region
                          </Button>
                          <Button
                            variant="contained"
                            onClick={() => {
                              onLoadPath(regionFor(name, start, length))
                            }}
                          >
                            Load
                          </Button>
                        </>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Collapse>
    </Card>
  )
}

export default PathsPanel
