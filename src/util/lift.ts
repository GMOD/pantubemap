// Which haplotypes a spec's `walks` lifts, as bandage-core's resolver reads
// `walks[].name`: a walk named in full, or the one walk whose PanSN name
// begins with the name up to a `#`. A name that begins several walks, or
// none, lifts nothing and is returned as unmatched.
export function liftedNames(
  names: readonly string[],
  walkNames: readonly string[],
) {
  const walks = [...new Set(walkNames)]
  const matches = names.map(name =>
    walks.includes(name)
      ? [name]
      : walks.filter(walk => walk.startsWith(`${name}#`)),
  )
  return {
    lifted: new Set(
      matches.flatMap(found => (found.length === 1 ? found : [])),
    ),
    unmatched: names.filter((_, i) => matches[i]!.length !== 1),
  }
}
