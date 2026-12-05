import Button from '@mui/material/Button'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import { useEffect, useRef, useState } from 'react'

import {
  defaultTrackColor,
  isGbzDbFilename,
  isHaplotypeIndexFilename,
} from '../common.ts'
import { config } from '../config-global.mjs'
import { errorMessage } from '../util/error.ts'
import { StagedFileList, type StagedFile } from './StagedFileList.tsx'
import { UploadModeToggle } from './UploadModeToggle.tsx'
import {
  GRAPH_EXTS,
  INDEX_EXTS,
  LOCAL_ACCEPT,
  READ_EXTS,
  SERVER_ACCEPT,
  detectType,
  isIndexSibling,
  isLocallyAccepted,
  isServerAccepted,
  pairHaplotypeIndexes,
} from './uploadFileTypes.ts'

import type { FileType, Track } from '../Types.ts'
import type { APIInterface, APIMode } from '../api/APIInterface.ts'
import type { DragEvent } from 'react'

export interface UploadOptions {
  // Tracks have `trackDisplayName` set to the original filename, since the
  // `trackFile` field for LocalAPI uploads is an opaque numeric registry id.
  onUploaded: (tracks: Track[], api: APIInterface) => void
  // The app's backend, which the toggle starts on
  apiMode: APIMode
  apiFor: (mode: APIMode) => APIInterface
  // Offer the self-hosted backend alongside the in-browser reader and vgteam's
  selfHostedServer: boolean
}

interface UploadPanelProps {
  upload: UploadOptions
  onCancel: () => void
}

let uploadBatches = 0

function nextUploadBatch() {
  uploadBatches += 1
  return String(uploadBatches)
}

async function uploadStaged(
  files: StagedFile[],
  isLocal: boolean,
  api: APIInterface,
  batch: string,
  signal: AbortSignal,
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
      const id = await api.putFile(type, file, signal, batch)
      uploaded.push({ name: file.name, type, isIndex, id })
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
      encoding: { color: defaultTrackColor(u.type) },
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

function names(files: File[]) {
  return files.map(f => f.name).join(', ')
}

// The files a mode takes, and why it turned any others away.
function screenFiles(files: File[], isLocal: boolean) {
  const extOk = files.filter(f =>
    isLocal ? isLocallyAccepted(f.name) : isServerAccepted(f.name),
  )
  // Server-mode uploads have a size limit (5 MB by default); local mode
  // streams the blob in-browser, so no cap.
  const accepted = isLocal
    ? extOk
    : extOk.filter(f => f.size <= config.MAXUPLOADSIZE)
  const wrongType = files.filter(f => !extOk.includes(f))
  const tooBig = extOk.filter(f => !accepted.includes(f))
  const mb = (config.MAXUPLOADSIZE / (1024 * 1024)).toFixed(0)
  return {
    accepted,
    skipped: [
      ...(wrongType.length > 0
        ? [
            isLocal
              ? `Skipped ${names(wrongType)}: the browser reads only .gfa, .gbz.db, gfa-to-tabix .walks.gz sets and .gam reads`
              : `Skipped ${names(wrongType)}: a server reads only ${GRAPH_EXTS.join(' ')} graphs and .gam reads; open .gfa and walk files In browser`,
          ]
        : []),
      ...(tooBig.length > 0
        ? [`Skipped ${names(tooBig)}: over the ${mb} MB server limit`]
        : []),
    ],
  }
}

export const UploadPanel = ({
  upload: { onUploaded, apiMode, apiFor, selfHostedServer },
  onCancel,
}: UploadPanelProps) => {
  const [mode, setMode] = useState(apiMode)
  const [files, setFiles] = useState<StagedFile[]>([])
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [skipped, setSkipped] = useState<string[]>([])
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const uploadRef = useRef<AbortController | null>(null)

  useEffect(
    () => () => {
      uploadRef.current?.abort()
    },
    [],
  )

  const isLocal = mode === 'local'

  // Each mode takes different files, so a switch drops the staged ones the
  // new mode would have turned away.
  const chooseMode = (next: APIMode) => {
    const screened = screenFiles(
      files.map(f => f.file),
      next === 'local',
    )
    setMode(next)
    setFiles(files.filter(f => screened.accepted.includes(f.file)))
    setSkipped(screened.skipped)
  }

  const addFiles = (list: FileList | File[]) => {
    const screened = screenFiles(Array.from(list), isLocal)
    setSkipped(screened.skipped)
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
      const controller = new AbortController()
      uploadRef.current = controller
      const api = apiFor(mode)
      setUploading(true)
      setError(null)
      // Names alone can't tell a regenerated file dropped again from the index
      // dropped with it last time, so the files of one click share a batch.
      const result = await uploadStaged(
        files,
        isLocal,
        api,
        nextUploadBatch(),
        controller.signal,
      ).then(
        tracks => ({ tracks }),
        (e: unknown) => ({ error: errorMessage(e) }),
      )
      if (!controller.signal.aborted) {
        setUploading(false)
        if ('error' in result) {
          setError(result.error)
        } else if (result.tracks.length === 0) {
          setError('No files could be uploaded. Check file types.')
        } else {
          onUploaded(result.tracks, api)
          setFiles([])
        }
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
    <>
      <DialogContent data-testid="UploadPanel">
        <UploadModeToggle
          mode={mode}
          selfHostedServer={selfHostedServer}
          onChange={chooseMode}
          // A running upload sends its files to this backend and hands back
          // names only this backend knows.
          disabled={uploading}
        />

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
              ? 'Graph: .gfa, .walks.gz + .idx, or .gbz.db (+ .haplotype-index.db)   •   Reads: .sorted.gam + .sorted.gam.gai'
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

        {skipped.map(line => (
          <div
            key={line}
            style={{ color: '#666', fontSize: 12, marginBottom: 4 }}
          >
            {line}
          </div>
        ))}
        {error ? (
          <div style={{ color: '#c00', marginBottom: 8 }}>{error}</div>
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button
          onClick={() => {
            onCancel()
          }}
        >
          Cancel
        </Button>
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
      </DialogActions>
    </>
  )
}
