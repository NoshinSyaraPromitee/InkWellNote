/* Guards handwriting reading: lines are split where the writer meant, and near-misses become real words. */
import { describe, it, expect } from 'vitest'
import { splitLines } from './handwriting'
import { charTable, decode, makeWords } from './ctc'
import { dueWords } from './text'

const letter = (x, y, h = 20) => ({ tool: 'pen', size: 3, pts: [[x, y, .5], [x + 8, y + h / 2, .5], [x, y + h, .5]] })

describe('splitting ink into lines', () => {
  it('keeps the tails of g and y, dots and commas on their own line', () => {
    const line = y => [letter(0, y), letter(20, y), letter(40, y + 4, 38), letter(60, y), letter(80, y + 6, 36), letter(100, y), letter(63, y - 9, 2), letter(112, y + 18, 5)]
    expect(splitLines([...line(100), ...line(170)]).map(l => l.length)).toEqual([8, 8])
  })
  it('follows a line that slopes', () => {
    const line = y => Array.from({ length: 30 }, (_, i) => letter(i * 25, y + i * 2))
    expect(splitLines([...line(100), ...line(155)]).map(l => l.length)).toEqual([30, 30])
  })
  it('leaves highlighter and shapes out', () => expect(splitLines([{ ...letter(0, 0), tool: 'highlighter' }])).toEqual([]))
})

describe('choosing the words', () => {
  const chars = charTable(['s', 'c', 'u', 'r', 'e', 'w', '\uff0c', '\u4e2d']), words = makeWords([[3, ['screw']]]), n = chars.length
  const read = (...slices) => { const p = new Float32Array(slices.length * n); slices.forEach((sl, t) => Object.entries(sl).forEach(([c, v]) => { p[t * n + (c === '_' ? 0 : chars.indexOf(c))] = v })); return decode(p, slices.length, n, chars, words) }
  it('prefers a real word when the ink is unclear', () => expect(read({ s: 1 }, { u: .6, c: .4 }, { r: 1 }, { e: 1 }, { w: 1 })).toBe('screw'))
  it('keeps an unusual word when the ink is clear', () => expect(read({ s: 1 }, { u: .99, c: .01 }, { r: 1 }, { e: 1 }, { w: 1 })).toBe('surew'))
  it('reads double letters and folds Chinese punctuation', () => expect(read({ e: 1 }, { e: 1 }, { _: 1 }, { e: 1 }, { ',': 1 })).toBe('ee,'))
})

it('says how late a task is', () => {
  expect(dueWords('2026-12-24', '2026-12-27')).toBe('Overdue by 3 days')
  expect(dueWords('2026-12-27', '2026-12-27')).toBe('Due today')
})
