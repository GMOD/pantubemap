import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'

import type { APIMode } from '../api/APIInterface.ts'
import type { ReactNode } from 'react'

interface UploadModeToggleProps {
  mode: APIMode
  selfHostedServer: boolean
  onChange: (mode: APIMode) => void
  disabled: boolean
}

const descriptions: Record<APIMode, ReactNode> = {
  local: (
    <>
      Files stay on your machine and are read in the browser.{' '}
      <a
        href="https://github.com/cmdcolin/haplotubemap/blob/main/docs/data.md"
        target="_blank"
        rel="noreferrer"
      >
        How to prepare files →
      </a>
    </>
  ),
  upstream: (
    <>
      Files go to the public <code>api.tubemap.graphs.vg</code> server, 5 MB at
      most, and are deleted after 24 h.
    </>
  ),
  server: <>Files go to your self-hosted server.</>,
}

export function UploadModeToggle({
  mode,
  selfHostedServer,
  onChange,
  disabled,
}: UploadModeToggleProps) {
  return (
    <div style={{ marginBottom: 10 }}>
      <ToggleButtonGroup
        value={mode}
        exclusive
        disabled={disabled}
        onChange={(_e, val: APIMode | null) => {
          if (val !== null) {
            onChange(val)
          }
        }}
        aria-label="Where files are read"
        fullWidth
      >
        <ToggleButton value="local" data-testid="mode-local">
          In browser
        </ToggleButton>
        <ToggleButton value="upstream" data-testid="mode-upstream">
          vgteam server
        </ToggleButton>
        {selfHostedServer && (
          <ToggleButton value="server" data-testid="mode-server">
            Self-hosted server
          </ToggleButton>
        )}
      </ToggleButtonGroup>
      <div style={{ fontSize: 12, color: '#555', marginTop: 6 }}>
        {descriptions[mode]}
      </div>
    </div>
  )
}
