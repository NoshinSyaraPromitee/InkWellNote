/* Guards handwriting reading: lines are split where the writer meant, and near-misses become real words. */
import { describe, it, expect } from 'vitest'
import { splitLines } from './handwriting'
import { charTable, decode, makeWords } from './ctc'
import { dueWords } from './text'
import { scribble, scrub } from './scribble'
import { cleanNote } from './safe'
import { nearestShape } from './shapes'
import { catchTree } from './walk'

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

/* Shapes as a hand draws them: wobbly, tilted, not quite closed. The answer is told by its corners. */
describe('rough drawings become clean shapes', () => {
  const rnd = (s => () => (s = s * 16807 % 2147483647) / 2147483647)(7), jitter = v => v + (rnd() - .5) * 7
  const through = (...c) => c.slice(1).flatMap((b, i) => Array.from({ length: 24 }, (_, k) => [c[i][0] + (b[0] - c[i][0]) * k / 24, c[i][1] + (b[1] - c[i][1]) * k / 24])).concat([c.at(-1)])
  const ring = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n * Math.PI * 2 - Math.PI / 2))
  const name = pts => {
    const s = nearestShape(pts.map(([x, y]) => [jitter(x), jitter(y), .5])); if (!s) return null
    let n = 0; for (let i = 1; i < s.length - 1; i++) { const t = Math.abs(Math.atan2(s[i][1] - s[i - 1][1], s[i][0] - s[i - 1][0]) - Math.atan2(s[i + 1][1] - s[i][1], s[i + 1][0] - s[i][0])); if (Math.min(t, Math.PI * 2 - t) > .3) n++ }
    return n
  }
  const spin = (p, a) => p.map(([x, y]) => [300 + (x - 300) * Math.cos(a) - (y - 300) * Math.sin(a), 300 + (x - 300) * Math.sin(a) + (y - 300) * Math.cos(a)])
  const box = through([200, 220], [400, 220], [400, 380], [200, 380], [204, 226]), tri = through([300, 200], [400, 380], [200, 380], [296, 206])
  it.each([
    ['line', through([100, 100], [400, 160]), 0], ['circle', ring(60, a => [300 + 100 * Math.cos(a), 300 + 100 * Math.sin(a)]), 0], ['oval', ring(60, a => [300 + 160 * Math.cos(a), 300 + 80 * Math.sin(a)]), 0],
    ['box', box, 3], ['tilted box', spin(box, .5), 3], ['triangle', tri, 2], ['diamond', spin(through([200, 200], [400, 200], [400, 400], [200, 400], [203, 206]), Math.PI / 4), 3],
    ['hexagon', through(...ring(6, a => [300 + 110 * Math.cos(a), 300 + 110 * Math.sin(a)])), 5], ['star', through(...ring(10, a => { const r = Math.round((a + Math.PI / 2) / (Math.PI / 5)) % 2 ? 50 : 120; return [300 + r * Math.cos(a), 300 + r * Math.sin(a)] })), 9],
    ['heart', ring(72, a => { const t = a + Math.PI / 2; return [300 + 96 * Math.sin(t) ** 3, 300 - 6 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))] }), 1],
    ['corner', through([100, 100], [100, 300], [300, 300]), 1]
  ])('%s', (_, pts, bends) => { for (let i = 0; i < 40; i++) expect(name(pts)).toBe(bends) })
  it('keeps handwriting that is no shape', () => expect(name(Array.from({ length: 80 }, (_, i) => [100 + i * 4, 200 + 50 * Math.sin(i / 5)]))).toBe(null))
})

it('a long swipe in the gallery stops at the tree, and the next one leaves it', () => {
  expect(catchTree(1.75, -4.5)).toBeCloseTo(0); expect(catchTree(0, -6)).toBe(-6); expect(catchTree(8, 14)).toBe(10.5); expect(catchTree(10.5, 25)).toBe(21); expect(catchTree(3, 5)).toBe(5)
})
it('a stroke keeps its pen when a backup is restored, and unknown pens are dropped', () => {
  const s = kind => cleanNote({ id: 'abcd1234', type: 'ink', ink: { strokes: [{ pts: [[-900, -40, .5]], color: '#123456', size: 90, tool: 'pen', kind }] } }).ink.strokes[0]
  expect(s('crayon')).toMatchObject({ kind: 'crayon', size: 90, pts: [[-900, -40, .5]] }); expect(s('toString').kind).toBe(undefined)
})
describe('scribbling something out', () => {
  const zig = (x, y, w, h, n) => Array.from({ length: n * 8 + 1 }, (_, i) => { const k = Math.floor(i / 8), t = i % 8 / 8, a = k % 2 ? 1 - t : t; return [x + w * i / (n * 8), y + h * a, .5] })
  const line = (x0, y0, x1, y1) => ({ tool: 'pen', size: 3, pts: Array.from({ length: 30 }, (_, i) => [x0 + (x1 - x0) * i / 29, y0 + (y1 - y0) * i / 29, .5]) })
  it('takes the small things under it and leaves the rest', () => { const a = line(110, 110, 130, 112), b = line(300, 300, 340, 300); expect(scrub([a, b], scribble(zig(90, 90, 80, 40, 9)), true)).toEqual([b]) })
  it('takes a long line whole, or only the part under it', () => {
    const l = line(0, 110, 600, 110), z = scribble(zig(200, 90, 120, 40, 10)); expect(scrub([l], z, true)).toEqual([])
    const cut = scrub([l], z, false); expect(cut.length).toBe(2); expect(cut[0].pts.at(-1)[0]).toBeLessThan(205); expect(cut[1].pts[0][0]).toBeGreaterThan(315)
  })
  it('is not fooled by waves, lines, loops, a "w", or shading that stops at an outline', () => {
    expect(scribble(Array.from({ length: 80 }, (_, i) => [i * 5, 30 * Math.sin(i / 5)]))).toBe(null); expect(scribble(line(0, 0, 200, 90).pts)).toBe(null); expect(scribble(zig(0, 0, 40, 30, 4))).toBe(null)
    expect(scribble(Array.from({ length: 120 }, (_, i) => [i * 2 + 20 * Math.cos(i / 4), 20 * Math.sin(i / 4)]))).toBe(null)
    const outline = line(80, 132, 400, 132); expect(scrub([outline], scribble(zig(100, 90, 120, 43, 12)), true)).toEqual([outline])
  })
})
