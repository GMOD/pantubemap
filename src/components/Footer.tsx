import { Icon } from './Icon.tsx'
import { faGithub } from './icons.ts'

export const Footer = () => (
  <footer
    style={{
      marginTop: '1.5em',
      padding: '0.5rem 1rem',
      textAlign: 'center',
      color: '#555',
    }}
  >
    <a
      href="https://github.com/cmdcolin/haplotubemap"
      target="_blank"
      rel="noopener noreferrer"
    >
      <Icon icon={faGithub} /> haplotubemap
    </a>{' '}
    is a fork of the vgteam&apos;s{' '}
    <a
      href="https://github.com/vgteam/sequenceTubeMap"
      target="_blank"
      rel="noopener noreferrer"
    >
      sequenceTubeMap
    </a>
    , begun at{' '}
    <a
      href="https://pangenome.github.io/MemPanG26/"
      target="_blank"
      rel="noopener noreferrer"
    >
      MemPanG26
    </a>
    .
  </footer>
)
