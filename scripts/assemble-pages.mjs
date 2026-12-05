// The GitHub Pages bundle: the docs site at the root and the app at /demo
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
)
const websiteDist = path.join(repoRoot, 'website', 'dist')
const appDist = path.join(repoRoot, 'build')
const out = path.join(repoRoot, 'pages-dist')

for (const [label, dir] of [
  ['website', websiteDist],
  ['app', appDist],
]) {
  if (!fs.existsSync(dir)) {
    console.error(`Missing ${label} build at ${dir}; run pnpm build:pages`)
    process.exit(1)
  }
}

fs.rmSync(out, { recursive: true, force: true })
fs.cpSync(websiteDist, out, { recursive: true })
fs.cpSync(appDist, path.join(out, 'demo'), { recursive: true })
// Jekyll would drop Astro's _astro/ directory
fs.writeFileSync(path.join(out, '.nojekyll'), '')
