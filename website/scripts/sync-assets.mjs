// Serves the docs' figures at the paths astro.config.mjs rewrites them to.
// Files are overwritten and stale ones unlinked in place, since a running dev
// server keeps serving the directory it read at boot.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(here, '..', '..')
const docsDir = path.join(repoRoot, 'docs')
const publicDir = path.resolve(here, '..', 'public')

function syncDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true })
  const files = fs.readdirSync(src)
  for (const stale of fs.readdirSync(dest)) {
    if (!files.includes(stale)) {
      fs.rmSync(path.join(dest, stale), { recursive: true, force: true })
    }
  }
  for (const file of files) {
    fs.cpSync(path.join(src, file), path.join(dest, file), { recursive: true })
  }
}

for (const dir of ['images', 'tubemap-cli-samples']) {
  syncDir(path.join(docsDir, dir), path.join(publicDir, dir))
}
fs.copyFileSync(
  path.join(repoRoot, 'public', 'favicon.svg'),
  path.join(publicDir, 'favicon.svg'),
)
