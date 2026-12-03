// Every generated block in the repo's docs, in one run: `pnpm autogen` writes
// them, `pnpm autogen --check` names each stale one and writes nothing
import { runAutogen } from './autogen/lib.ts'

runAutogen([
  {
    name: 'schema reference',
    argv: [
      'node',
      '--experimental-strip-types',
      '--no-warnings',
      'scripts/autogen/schema.ts',
    ],
  },
])
