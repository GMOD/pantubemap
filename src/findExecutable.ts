import { InternalServerError } from './errors.mjs'

import fs from 'fs'
import path from 'path'

const found = new Map<string, string>()

export function isRunnableFile(file: string) {
  try {
    fs.accessSync(file, fs.constants.X_OK)
    return fs.statSync(file).isFile()
  } catch {
    return false
  }
}

function candidates(name: string, prefix: string, emptyMeansPath: boolean) {
  return prefix === ''
    ? emptyMeansPath
      ? (process.env.PATH ?? '')
          .split(path.delimiter)
          .map(dir => path.join(dir, name))
      : [`./${name}`]
    : [prefix.endsWith('/') ? prefix + name : `${prefix}/${name}`]
}

/// Return the first file called `name` under one of `prefixes` that `accepts`.
/// An entry of "" in `prefixes` means to check PATH if `emptyMeansPath`, and
/// the current working directory otherwise. The answer is cached, since nobody
/// should be deleting the program.
export function findExecutable(
  name: string,
  prefixes: string[],
  options: {
    emptyMeansPath: boolean
    accepts: (file: string) => boolean
    notFound: string
  },
) {
  const cached = found.get(name)
  let result = cached
  for (const prefix of prefixes) {
    if (result === undefined) {
      console.log(`Check for ${name} in "${prefix}"`)
      result = candidates(name, prefix, options.emptyMeansPath).find(
        options.accepts,
      )
    }
  }
  if (result === undefined) {
    throw new InternalServerError(options.notFound)
  } else {
    if (cached === undefined) {
      found.set(name, result)
      console.log(`Found ${name} at:`, result)
    }
    return result
  }
}
