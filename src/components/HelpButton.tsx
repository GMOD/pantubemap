import IconButton from '@mui/material/IconButton'
import { Markdown } from 'markdown-to-jsx'
import { useState } from 'react'
import useSWR, { type SWRResponse } from 'swr'

import { Icon } from './Icon.tsx'
import { PopupDialog } from './PopupDialog.tsx'
import { faCircleQuestion } from './icons.ts'

import type { ImgHTMLAttributes } from 'react'

interface HelpButtonProps {
  file: string
  label?: string
  // The id of the heading to open at, which markdown-to-jsx slugs from its
  // text: "Region format" is region-format
  section?: string
}

interface HelpImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  baseURL: URL
}

// Defined outside the component so React sees a stable component type.
function HelpImage({ alt, src, baseURL, ...props }: HelpImageProps) {
  return (
    <img
      alt={alt}
      src={src ? new URL(src, baseURL).toString() : undefined}
      {...props}
      style={{
        margin: '5px 0',
        maxWidth: '90%',
        border: 'solid grey 1px',
        boxShadow: '0 2px 6px 0 rgba(0, 0, 0, 0.2)',
        borderRadius: '5px',
      }}
    />
  )
}

export const HelpButton = ({
  file,
  label = 'Help',
  section,
}: HelpButtonProps) => {
  const fileURL = new URL(file, document.baseURI)
  const [open, setOpen] = useState(false)
  const { data, error }: SWRResponse<string, unknown> = useSWR(
    file,
    (f: string) => fetch(f).then(r => r.text()),
  )
  const content = error ? 'Could not fetch help' : (data ?? '')

  const options = {
    overrides: {
      img: { component: HelpImage, props: { baseURL: fileURL } },
      a: {
        component: 'a' as const,
        props: { target: '_blank', rel: 'noopener noreferrer' },
      },
    },
  }

  return (
    <>
      <IconButton
        color="inherit"
        aria-label={label}
        title={label}
        onClick={() => {
          setOpen(!open)
        }}
      >
        <Icon icon={faCircleQuestion} />
      </IconButton>
      <PopupDialog
        open={open}
        title="Help"
        close={() => {
          setOpen(false)
        }}
      >
        <div
          style={{ maxHeight: '80vh', overflowY: 'auto', overflowX: 'hidden' }}
          ref={container => {
            if (section !== undefined && content !== '') {
              container
                ?.querySelector(`#${section}`)
                ?.scrollIntoView({ block: 'start' })
            }
          }}
        >
          <Markdown options={options}>{content}</Markdown>
        </div>
      </PopupDialog>
    </>
  )
}
