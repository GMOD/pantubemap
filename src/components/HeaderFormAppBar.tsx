import type { APIInterface, APIMode } from '../api/APIInterface.ts'
import type { ReactNode } from 'react'
import AppBar from '@mui/material/AppBar'
import Box from '@mui/material/Box'
import Toolbar from '@mui/material/Toolbar'
import type {
  AvailableTrack,
  FileType,
  Track,
  Tracks,
  ViewTarget,
} from '../Types.ts'
import { HelpButton } from './HelpButton.tsx'
import { ExamplesMenu } from './ExamplesMenu.tsx'
import { FileMenu } from './FileMenu.tsx'

interface HeaderFormAppBarProps {
  visibleDataSources: ViewTarget[]
  discoveredDataSources: ViewTarget[]
  dataType: string
  name: string | undefined
  onSelectDataSource: (name: string) => void
  customFilesFlag: boolean
  tracks: Tracks
  availableTracks: AvailableTrack[]
  onTracksChange: (tracks: Tracks) => void
  handleFileUpload: (
    fileType: FileType,
    file: File,
  ) => Promise<string | undefined>
  onUploaded: (tracks: Track[], api: APIInterface) => void
  apiMode: APIMode
  apiFor: (mode: APIMode) => APIInterface
  selfHostedServer: boolean
  // Menus owned by the app (the visualization options), rendered after the
  // form's own menus.
  visMenus: ReactNode
}

export function HeaderFormAppBar({
  visibleDataSources,
  discoveredDataSources,
  dataType,
  name,
  onSelectDataSource,
  customFilesFlag,
  tracks,
  availableTracks,
  onTracksChange,
  handleFileUpload,
  onUploaded,
  apiMode,
  apiFor,
  selfHostedServer,
  visMenus,
}: HeaderFormAppBarProps) {
  return (
    <AppBar
      position="static"
      color="primary"
      elevation={2}
      sx={{ background: '#1a5276', mb: 2 }}
    >
      <Toolbar>
        <Box
          component="img"
          src="./logo.svg"
          alt="haplotubemap"
          sx={{
            height: 32,
            // A phone only has room for the mark at the logo's left edge
            width: { xs: 44, sm: 'auto' },
            objectFit: 'cover',
            objectPosition: 'left',
            mr: 1,
          }}
        />
        {/* Scrolls rather than pushing the help button off a narrow screen */}
        <Box
          sx={{
            display: 'flex',
            minWidth: 0,
            overflowX: 'auto',
            scrollbarWidth: 'none',
            '& > *': { flexShrink: 0 },
          }}
        >
          <FileMenu
            customFilesFlag={customFilesFlag}
            tracks={tracks}
            availableTracks={availableTracks}
            onTracksChange={onTracksChange}
            handleFileUpload={handleFileUpload}
            onUploaded={onUploaded}
            apiMode={apiMode}
            apiFor={apiFor}
            selfHostedServer={selfHostedServer}
          />
          <ExamplesMenu
            visibleDataSources={visibleDataSources}
            discoveredDataSources={discoveredDataSources}
            dataType={dataType}
            name={name}
            onSelect={onSelectDataSource}
          />
          {visMenus}
        </Box>
        <Box sx={{ flexGrow: 1 }} />
        <HelpButton file="./help/help.md" />
      </Toolbar>
    </AppBar>
  )
}
