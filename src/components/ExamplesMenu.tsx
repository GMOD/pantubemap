import ListSubheader from '@mui/material/ListSubheader'
import MenuItem from '@mui/material/MenuItem'

import { isLocalCompatibleDataSource } from '../common.ts'
import { syntheticExamples } from '../enums.ts'
import { AppBarMenu } from './AppBarMenu.tsx'
import { dataTypes } from './headerFormUtils.ts'

import type { ViewTarget } from '../Types.ts'

interface ExamplesMenuProps {
  visibleDataSources: ViewTarget[]
  discoveredDataSources: ViewTarget[]
  dataType: string
  name: string | undefined
  // A data source's name, or a synthetic example's origin
  onSelect: (name: string) => void
}

export function ExamplesMenu({
  visibleDataSources,
  discoveredDataSources,
  dataType,
  name,
  onSelect,
}: ExamplesMenuProps) {
  // Which backend an example needs is the first thing about it a reader wants,
  // and the name alone cannot say it, so the menu groups by that: a `.gbz.db`
  // or walk-file example is read in the browser, anything else is chunked by
  // a vg server.
  // Each group that has entries is labelled, including when it is the only
  // one — in local mode HeaderForm has filtered the server examples out, and
  // the heading is then what says why the list is short.
  const inBrowser = visibleDataSources.filter(isLocalCompatibleDataSource)
  const serverOnly = visibleDataSources.filter(
    ds => !isLocalCompatibleDataSource(ds),
  )

  return (
    <AppBarMenu label="Examples" testid="examplesMenuButton">
      {close => {
        const item = (key: string, label: string, selected: boolean) => (
          <MenuItem
            key={key}
            selected={selected}
            onClick={() => {
              onSelect(key)
              close()
            }}
          >
            {label}
          </MenuItem>
        )
        const dataSourceItem = ({ name: dsName = '' }: ViewTarget) =>
          item(
            dsName,
            dsName,
            dataType === dataTypes.BUILT_IN && name === dsName,
          )
        return (
          <>
            {inBrowser.length > 0 && (
              <ListSubheader key="inBrowserHeading">
                In-browser (.gbz.db, gfa-to-tabix walks)
              </ListSubheader>
            )}
            {inBrowser.map(dataSourceItem)}
            {serverOnly.length > 0 && (
              <ListSubheader key="serverHeading">
                Needs a vg server (.xg, .vg, .gbz)
              </ListSubheader>
            )}
            {serverOnly.map(dataSourceItem)}
            {discoveredDataSources.length > 0 && (
              <ListSubheader key="discoveredHeading">Discovered</ListSubheader>
            )}
            {discoveredDataSources.map(dataSourceItem)}
            <ListSubheader key="syntheticHeading">Synthetic</ListSubheader>
            {syntheticExamples.map(({ origin, label }) =>
              item(
                origin,
                label,
                dataType === dataTypes.EXAMPLES && name === origin,
              ),
            )}
          </>
        )
      }}
    </AppBarMenu>
  )
}
