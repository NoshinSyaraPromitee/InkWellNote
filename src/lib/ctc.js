/* Turns the handwriting model's output into text. The model gives, for every thin slice of the line, how likely
   each character is. Taking the likeliest one each time gives "surews"; keeping several readings alive and
   preferring real English words gives "screws". Names and made-up words still pass when the ink is clear. */

const FOLD = { '\uff0c': ',', '\u3002': '.', '\uff0e': '.', '\uff1a': ':', '\uff1b': ';', '\uff1f': '?', '\uff01': '!', '\uff08': '(', '\uff09': ')', '\u201c': '"', '\u201d': '"', '\u2018': "'", '\u2019': "'", '\u2014': '-', '\u2013': '-', '\uff0d': '-', '\u03b1': 'a', '\uff0b': '+', '\uff1d': '=', '\u2026': '...' }
const KEEP = /^([ -~]|[\u00b0\u00d7\u00f7\u00b1\u00a3\u20ac])$/

/** For every model class: the character it writes, or null when this app never needs it. */
export const charTable = list => ['', ...list, ' '].map(c => FOLD[c] ?? (c === '' || KEEP.test(c) ? c : null))

/** Common words -> how much to favour them. `tiers` is [[weight, words], ...], commonest first. */
export function makeWords(tiers) {
  const m = new Map([['a', 2.4], ['i', 2.4]])
  for (const [w, list] of tiers) for (const x of list) if (x.length > 1 && !m.has(x.toLowerCase())) m.set(x.toLowerCase(), w)
  return m
}

const LETTER = /[A-Za-z']/
const tail = s => { let i = s.length; while (i && LETTER.test(s[i - 1])) i--; return s.slice(i) }
const favour = (w, words) => /^([A-Z]?[a-z']+|[A-Z']+)$/.test(w) ? words.get(w.toLowerCase()) || 0 : 0

export function decode(probs, steps, classes, chars, words, width = 24) {
  let beams = new Map([['', { b: 1, n: 0, lm: 0 }]])
  for (let t = 0; t < steps; t++) {
    const o = t * classes, seen = new Map()
    for (let c = 0; c < classes; c++) {
      const p = probs[o + c]
      if (p > 0.0015 && c < chars.length && chars[c] !== null) seen.set(chars[c], (seen.get(chars[c]) || 0) + p)
    }
    const blank = (seen.get('') || 0) + 1e-6, next = new Map()
    seen.delete('')
    const at = (s, lm) => { let x = next.get(s); if (!x) next.set(s, x = { b: 0, n: 0, lm }); return x }
    for (const [s, { b, n, lm }] of beams) {
      const last = s.at(-1), same = at(s, lm)
      same.b += (b + n) * blank
      for (const [ch, p] of seen) {
        if (ch === last) same.n += n * p
        const from = ch === last ? b : b + n
        if (!from || (ch === ' ' && (!s || last === ' '))) continue
        at(s + ch, lm - (ch === ' ' ? 1 : 0) + (LETTER.test(ch) || !last || !LETTER.test(last) ? 0 : favour(tail(s), words))).n += from * p
      }
    }
    const ranked = [...next].map(([s, x]) => [s, x, Math.log(x.b + x.n + 1e-300) + x.lm]).sort((a, z) => z[2] - a[2]).slice(0, width)
    const sum = ranked.reduce((a, [, x]) => a + x.b + x.n, 0) || 1      // keep the numbers away from zero on long lines
    beams = new Map(ranked.map(([s, x]) => [s, { b: x.b / sum, n: x.n / sum, lm: x.lm }]))
  }
  let best = '', score = -Infinity
  for (const [s, x] of beams) {
    const v = Math.log(x.b + x.n + 1e-300) + x.lm + favour(tail(s), words)
    if (v > score) { score = v; best = s }
  }
  return best.trim()
}
