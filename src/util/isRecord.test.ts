import { isRecord } from './isRecord.ts'

it('recognizes plain objects only', () => {
  expect(isRecord({ a: 1 })).toBe(true)
  expect(isRecord([1])).toBe(false)
  expect(isRecord(null)).toBe(false)
  expect(isRecord('x')).toBe(false)
})
