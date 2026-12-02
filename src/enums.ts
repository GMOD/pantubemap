export const dataOriginTypes = {
  API: 'API',
  EXAMPLE_1: 'example 1',
  EXAMPLE_2: 'example 2',
  EXAMPLE_3: 'example 3',
  EXAMPLE_4: 'example 4',
  EXAMPLE_5: 'example 5',
  EXAMPLE_6: 'example 6',
  EXAMPLE_7: 'example 7',
  EXAMPLE_8: 'example 8',
  EXAMPLE_9: 'example 9',
} as const

export type DataOrigin = (typeof dataOriginTypes)[keyof typeof dataOriginTypes]

export const syntheticExamples = [
  { origin: dataOriginTypes.EXAMPLE_1, label: 'Indels and polymorphisms only' },
  { origin: dataOriginTypes.EXAMPLE_2, label: 'Inversions' },
  { origin: dataOriginTypes.EXAMPLE_3, label: 'Nested inversions' },
  { origin: dataOriginTypes.EXAMPLE_4, label: 'Duplications' },
  { origin: dataOriginTypes.EXAMPLE_5, label: 'Translocations' },
  { origin: dataOriginTypes.EXAMPLE_6, label: 'Aligned reads' },
  { origin: dataOriginTypes.EXAMPLE_7, label: 'Alignments to reverse nodes' },
  { origin: dataOriginTypes.EXAMPLE_8, label: 'Multiple nodes cycle 1' },
  { origin: dataOriginTypes.EXAMPLE_9, label: 'Multiple nodes cycle 2' },
]

export function syntheticExampleOrigin(value: string) {
  return syntheticExamples.find(example => example.origin === value)?.origin
}
