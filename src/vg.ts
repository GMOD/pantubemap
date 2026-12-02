import { config } from './config-global.mjs'
import { findExecutable, isRunnableFile } from './findExecutable.ts'

/// Return the command string to execute to run vg.
/// Checks config.vgPath.
/// An entry of "" in config.vgPath means to check PATH.
export function find_vg() {
  return findExecutable('vg', config.vgPath, {
    emptyMeansPath: true,
    accepts: isRunnableFile,
    notFound:
      'The vg command was not found. Install vg to use the Sequence Tube Map: https://github.com/vgteam/vg?tab=readme-ov-file#installation',
  })
}

/// Return whether vg can be found, without throwing. For tests that need the
/// binary and should skip rather than fail when it is not installed.
export function vg_available() {
  try {
    find_vg()
    return true
  } catch {
    return false
  }
}
