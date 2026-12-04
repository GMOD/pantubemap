import IconButton from '@mui/material/IconButton'
import MenuItem from '@mui/material/MenuItem'
import Select from '@mui/material/Select'

import { Icon } from './Icon.tsx'
import { faX } from './icons.ts'

import type { FileType } from '../Types.ts'

const STAGED_TYPES = [
  'graph',
  'read',
  'haplotype',
] as const satisfies readonly FileType[]

export interface StagedFile {
  file: File
  type: FileType | null
  isIndex: boolean
}

interface StagedFileListProps {
  files: StagedFile[]
  isLocal: boolean
  onChangeType: (idx: number, type: FileType) => void
  onRemove: (idx: number) => void
}

export function StagedFileList({
  files,
  isLocal,
  onChangeType,
  onRemove,
}: StagedFileListProps) {
  return files.length === 0 ? null : (
    <ul
      style={{
        listStyle: 'none',
        padding: 0,
        margin: 0,
        marginBottom: 8,
        maxHeight: 200,
        overflowY: 'auto',
      }}
    >
      {files.map((f, i) => (
        <li
          key={`${f.file.name}-${i}`}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '2px 0',
            borderBottom: '1px solid #eee',
          }}
        >
          <span style={{ flex: 1, wordBreak: 'break-all' }}>
            {f.file.name}
            {f.isIndex ? (
              <span style={{ color: '#888', marginLeft: 6, fontSize: 11 }}>
                {isLocal
                  ? '(index — paired with .gam)'
                  : '(index — skipped on server)'}
              </span>
            ) : null}
          </span>
          {f.isIndex ? null : (
            <Select
              value={f.type ?? ''}
              variant="standard"
              displayEmpty
              onChange={e => {
                const picked = STAGED_TYPES.find(
                  type => type === e.target.value,
                )
                if (picked !== undefined) {
                  onChangeType(i, picked)
                }
              }}
              inputProps={{ 'aria-label': `type for ${f.file.name}` }}
              sx={{ minWidth: 90 }}
            >
              <MenuItem value="" disabled>
                (skip)
              </MenuItem>
              {STAGED_TYPES.map(type => (
                <MenuItem key={type} value={type}>
                  {type}
                </MenuItem>
              ))}
            </Select>
          )}
          <IconButton
            aria-label={`Remove ${f.file.name}`}
            title="Remove"
            onClick={() => {
              onRemove(i)
            }}
          >
            <Icon icon={faX} size="xs" />
          </IconButton>
        </li>
      ))}
    </ul>
  )
}
