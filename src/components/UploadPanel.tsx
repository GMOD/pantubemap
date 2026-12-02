import type { APIMode } from '../api/APIInterface.ts'
import { useRef, useState } from 'react'
import type { DragEvent } from 'react'
import Button from '@mui/material/Button'
import { config } from '../config-global.mjs'
import {
  defaultTrackColors,
  isGbzDbFilename,
  isHaplotypeIndexFilename,
} from '../common.ts'
import { errorMessage } from '../util/error.ts'
import type { FileType, Track } from '../Types.ts'
import {
  GRAPH_EXTS,
  INDEX_EXTS,
  LOCAL_ACCEPT,
  READ_EXTS,
  SERVER_ACCEPT,
  detectType,
  isIndexSibling,
  isLocallyAccepted,
  pairHaplotypeIndexes,
} from './uploadFileTypes.ts'
import { UploadModeToggle } from './UploadModeToggle.tsx'
import { StagedFileList, type StagedFile } from './StagedFileList.tsx'

interface UploadPanelProps {
  // Tracks have `trackDisplayName` set to the original filename, since the
  // `trackFile` field for LocalAPI uploads is an opaque numeric registry id.
  onUploaded: (tracks: Track[]) => void
  handleFileUpload: (
    fileType: FileType,
    file: File,
    batch?: string,
  ) => Promise<string | undefined>
  apiMode?: APIMode
  // Offer the self-hosted backend alongside the in-browser reader and vgteam's
  selfHostedServer?: boolean
  // Switches the app's backend, so uploads go where the toggle points
  onDestChange?: (mode: APIMode) => void
}

let uploadBatches = 0

function nextUploadBatch() {
  uploadBatches += 1
  return String(uploadBatches)
}

async function uploadStaged(
  files: StagedFile[],
  isLocal: boolean,
  handleFileUpload: UploadPanelProps['handleFileUpload'],
  batch: string,
) {
  const uploaded: {
    name: string
    type: FileType
    isIndex: boolean
    id: string
  }[] = []
  for (const { file, type, isIndex } of files) {
    // In server/upstream mode the server creates the .gai itself via vg
    // gamsort — uploading the index separately would be rejected as a read
    // file it can't sort.
    if (type && (isLocal || !isIndex)) {
      const id = await handleFileUpload(type, file, batch)
      if (id !== undefined) {
        uploaded.push({ name: file.name, type, isIndex, id })
      }
    }
  }
  const haplotypeIndexes = uploaded.filter(u =>
    isHaplotypeIndexFilename(u.name),
  )
  const trackFiles = uploaded.filter(
    u => !isHaplotypeIndexFilename(u.name) && !u.isIndex,
  )
  const graphs = trackFiles.filter(
    u => u.type === 'graph' && isGbzDbFilename(u.name),
  )
  const pairs = pairHaplotypeIndexes(
    graphs.map(g => g.name),
    haplotypeIndexes.map(i => i.name),
  )
  const indexFileOf = new Map(
    graphs.map((g, i) => {
      const pair = pairs[i]
      return [g, pair === undefined ? undefined : haplotypeIndexes[pair]?.id]
    }),
  )
  return trackFiles.map(u => {
    const haplotypeIndexFile = indexFileOf.get(u)
    return {
      trackFile: u.id,
      trackDisplayName: u.name,
      trackType: u.type,
      trackColorSettings: defaultTrackColors(u.type),
      ...(haplotypeIndexFile !== undefined && { haplotypeIndexFile }),
    }
  })
}

function stageFile(file: File): StagedFile {
  return {
    file,
    type: detectType(file.name),
    isIndex: isIndexSibling(file.name),
  }
}

// The files a mode takes, and why it turned any others away.
function screenFiles(files: File[], isLocal: boolean) {
  const extOk = isLocal ? files.filter(f => isLocallyAccepted(f.name)) : files
  // Server-mode uploads have a size limit (5 MB by default); local mode
  // streams the blob in-browser, so no cap.
  const accepted = isLocal
    ? extOk
    : extOk.filter(f => f.size <= config.MAXUPLOADSIZE)
  const reasons: string[] = []
  const extRejected = files.length - extOk.length
  if (extRejected > 0) {
    reasons.push(
      `${extRejected} skipped — browser mode only accepts .gbz.db, gfa-to-tabix .walks.gz sets and .gam reads`,
    )
  }
  const sizeRejected = extOk.length - accepted.length
  if (sizeRejected > 0) {
    const mb = (config.MAXUPLOADSIZE / (1024 * 1024)).toFixed(0)
    reasons.push(`${sizeRejected} skipped — file exceeds ${mb} MB server limit`)
  }
  return { accepted, error: reasons.length > 0 ? reasons.join('; ') : null }
}

export const UploadPanel = ({
  onUploaded,
  handleFileUpload,
  apiMode = 'local',
  selfHostedServer = false,
  onDestChange,
}: UploadPanelProps) => {
  const [files, setFiles] = useState<StagedFile[]>([])
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const isLocal = apiMode === 'local'

  // Flipping the local/server toggle changes which files are accepted, so
  // drop the staged ones the new mode would have turned away. Adjust state
  // during render rather than in an effect — see
  // https://react.dev/learn/you-might-not-need-an-effect.
  const [lastApiMode, setLastApiMode] = useState(apiMode)
  if (apiMode !== lastApiMode) {
    setLastApiMode(apiMode)
    const screened = screenFiles(
      files.map(f => f.file),
      isLocal,
    )
    setFiles(files.filter(f => screened.accepted.includes(f.file)))
    setError(screened.error)
  }

  const addFiles = (list: FileList | File[]) => {
    const screened = screenFiles(Array.from(list), isLocal)
    setError(screened.error)
    setFiles(prev => [...prev, ...screened.accepted.map(stageFile)])
  }

  const removeFile = (idx: number) => {
    setFiles(prev => prev.filter((_, i) => i !== idx))
  }

  const changeType = (idx: number, type: FileType) => {
    setFiles(prev => prev.map((f, i) => (i === idx ? { ...f, type } : f)))
  }

  const upload = async () => {
    if (files.length > 0) {
      setUploading(true)
      setError(null)
      // Names alone can't tell a regenerated file dropped again from the index
      // dropped with it last time, so the files of one click share a batch.
      const result = await uploadStaged(
        files,
        isLocal,
        handleFileUpload,
        nextUploadBatch(),
      ).then(
        tracks => ({ tracks }),
        (e: unknown) => ({ error: errorMessage(e) }),
      )
      setUploading(false)
      if ('error' in result) {
        setError(result.error)
      } else if (result.tracks.length === 0) {
        setError('No files could be uploaded. Check file types.')
      } else {
        onUploaded(result.tracks)
        setFiles([])
      }
    }
  }

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragging(false)
    if (e.dataTransfer.files.length > 0) {
      addFiles(e.dataTransfer.files)
    }
  }

  return (
    <div data-testid="UploadPanel">
      {onDestChange ? (
        <UploadModeToggle
          apiMode={apiMode}
          selfHostedServer={selfHostedServer}
          onDestChange={onDestChange}
          // A running upload sends its files to this backend and hands back
          // names only this backend knows.
          disabled={uploading}
        />
      ) : null}

      <div
        onDrop={e => {
          onDrop(e)
        }}
        onDragOver={e => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => {
          setDragging(false)
        }}
        onClick={() => {
          inputRef.current?.click()
        }}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            inputRef.current?.click()
          }
        }}
        role="button"
        tabIndex={0}
        style={{
          border: `2px dashed ${dragging ? '#4a90e2' : '#aaa'}`,
          background: dragging ? '#eef5ff' : '#fafafa',
          borderRadius: 6,
          padding: 16,
          textAlign: 'center',
          cursor: 'pointer',
          marginBottom: 8,
          color: '#555',
        }}
      >
        <div style={{ fontWeight: 500 }}>
          Drop files here or click to choose
        </div>
        <div style={{ fontSize: 11, marginTop: 4, color: '#888' }}>
          {isLocal
            ? 'Graph: .gbz.db (+ .haplotype-index.db), or .walks.gz + .idx   •   Reads: .sorted.gam + .sorted.gam.gai'
            : `Graph: ${GRAPH_EXTS.join(' ')}   •   Reads: ${READ_EXTS.join(' ')}   •   Index: ${INDEX_EXTS.join(' ')} (ignored)`}
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        style={{ display: 'none' }}
        accept={isLocal ? LOCAL_ACCEPT : SERVER_ACCEPT}
        onChange={e => {
          if (e.target.files) {
            addFiles(e.target.files)
          }
          e.target.value = ''
        }}
      />

      <StagedFileList
        files={files}
        isLocal={isLocal}
        onChangeType={changeType}
        onRemove={removeFile}
      />

      {error ? (
        <div style={{ color: '#c00', marginBottom: 8 }}>{error}</div>
      ) : null}

      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          alignItems: 'center',
        }}
      >
        <Button
          variant="contained"
          onClick={() => {
            void upload()
          }}
          disabled={
            files.length === 0 ||
            uploading ||
            files.every(f => f.type === null || (!isLocal && f.isIndex))
          }
        >
          {uploading
            ? isLocal
              ? 'Loading…'
              : 'Uploading…'
            : isLocal
              ? 'Load files'
              : 'Upload & use'}
        </Button>
      </div>
    </div>
  )
}
