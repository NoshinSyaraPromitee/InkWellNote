import { getStroke } from 'perfect-freehand'

/* ---------- pens: [name, usual size, how the line behaves]. A stroke remembers its pen in `kind`. ---------- */
export const PENS = {
  pen: ['Ink pen', 4, { thinning: .6, smoothing: .5, streamline: .45 }],
  ball: ['Ballpoint', 3, { thinning: .12, smoothing: .5, streamline: .4 }],
  pencil: ['Pencil', 5, { thinning: .35, smoothing: .4, streamline: .35 }],
  marker: ['Marker', 14, { thinning: 0, smoothing: .6, streamline: .5 }],
  brush: ['Brush', 18, { thinning: .92, smoothing: .7, streamline: .55, taper: 3 }],
  nib: ['Calligraphy', 12, {}],
  crayon: ['Crayon', 12, { thinning: .15, smoothing: .3, streamline: .35 }],
  highlighter: ['Highlighter', 20, { thinning: 0, smoothing: .5, streamline: .45 }]
}
const GRAIN = { pencil: [56, 330, .7, 1.9, .42], crayon: [88, 1500, 1, 4.2, .34] }                  // tile, grains, smallest, largest, colour between the grains
const HEX = /^#[0-9a-f]{3,8}$/i
export const inkAlpha = s => (s.tool === 'highlighter' ? .35 : s.kind === 'marker' ? .86 : 1)
/** The everyday black turns light on a dark canvas, so it can always be read. Files that leave the app keep the real colour. */
export const penColor = c => (c === '#1d1a16' || c === '#f3efe6' ? 'var(--pen,#1d1a16)' : c)
const grainy = s => GRAIN[s.kind] && HEX.test(s.color)
export const inkFill = (s, file) => (grainy(s) ? `url(#ink-${s.kind}-${s.color.slice(1)})` : file ? s.color : penColor(s.color))
/* Pencil and crayon are filled with small grains, drawn as vectors so they stay sharp at any zoom. */
const tiles = {}
function tile(kind) {
  if (tiles[kind]) return tiles[kind]
  const [w, n, lo, hi] = GRAIN[kind]; let seed = 7, d = ''
  const r = () => (seed = seed * 16807 % 2147483647) / 2147483647, f = v => v.toFixed(1)
  for (let i = 0; i < n; i++) { const x = r() * w, y = r() * w, a = lo + r() * (hi - lo), b = lo + r() * (hi - lo) * .6; for (const X of x + a > w ? [x, x - w] : [x]) for (const Y of y + b > w ? [y, y - w] : [y]) d += `M${f(X)} ${f(Y)}l${f(a)} ${f(b * .3)}l${f(-a * .3)} ${f(b * .7)}l${f(-a * .6)} ${f(-b * .2)}z` }
  return (tiles[kind] = d)
}
export function inkDefs(strokes, file) {
  const seen = new Map(); for (const s of strokes) if (grainy(s)) seen.set(inkFill(s), s)
  return [...seen.values()].map(({ kind, color }) => { const [w, , , , base] = GRAIN[kind], c = file ? color : penColor(color); return `<pattern id="ink-${kind}-${color.slice(1)}" width="${w}" height="${w}" patternUnits="userSpaceOnUse"><rect width="${w}" height="${w}" style="fill:${c}" opacity="${base}"/><path d="${tile(kind)}" style="fill:${c}" opacity=".8"/></pattern>` }).join('')
}
/* A flat nib held at an angle: broad one way, thin the other. */
function nibPath(s) {
  const p = s.pts.reduce((o, q) => { const l = o.at(-1); o.push(l ? [l[0] + (q[0] - l[0]) * .5, l[1] + (q[1] - l[1]) * .5] : [q[0], q[1]]); return o }, []); p.push(s.pts.at(-1))
  const nx = Math.cos(-.7) * s.size / 2, ny = Math.sin(-.7) * s.size / 2, f = v => v.toFixed(1); let d = shapePath({ pts: p, size: Math.max(1, s.size * .2) })
  p.forEach(([x, y], i) => {
    if (!i) return
    const [a, b] = p[i - 1], q = [[a - nx, b - ny], [x - nx, y - ny], [x + nx, y + ny], [a + nx, b + ny]]
    if ((x - a) * ny - (y - b) * nx < 0) q.reverse()                       // all pieces turn the same way, or overlaps would cut holes
    d += 'M' + q.map(c => f(c[0]) + ' ' + f(c[1])).join('L') + 'Z'
  })
  return d
}

/* ---------- shapes: kept as strokes, so they can be coloured, moved, erased and exported like ink ---------- */
const L = (...c) => c.slice(1).flatMap((b, i) => { const a = c[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8)); return Array.from({ length: n + (i === 0 ? 1 : 0) }, (_, k) => { const t = (i === 0 ? k : k + 1) / n; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] }) })
const round = p => p.map(([x, y]) => [+x.toFixed(1), +y.toFixed(1), .5])
/** A clean line through these corners, with points close enough together to be erased bit by bit. */
export const polyPoints = (...c) => round(L(...c))
polyPoints.arrow = (a, b) => shapePoints('arrow', a, b)
export function shapePoints(kind, [x0, y0], [x1, y1]) {
  let p
  if (kind === 'rect') p = L([x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0])
  else if (kind === 'triangle') p = L([(x0 + x1) / 2, y0], [x1, y1], [x0, y1], [(x0 + x1) / 2, y0])
  else if (kind === 'ellipse') p = Array.from({ length: 65 }, (_, i) => { const a = i / 64 * Math.PI * 2; return [(x0 + x1) / 2 + Math.cos(a) * (x1 - x0) / 2, (y0 + y1) / 2 + Math.sin(a) * (y1 - y0) / 2] })
  else if (kind === 'arrow') { const a = Math.atan2(y1 - y0, x1 - x0), h = Math.min(26, Math.hypot(x1 - x0, y1 - y0) * .4), w = q => [x1 - Math.cos(a + q) * h, y1 - Math.sin(a + q) * h]; p = L([x0, y0], [x1, y1], w(.5), [x1, y1], w(-.5)) }
  else p = L([x0, y0], [x1, y1])
  return round(p)
}
/* an even line with round joints: every segment is a box, every corner a dot */
function shapePath({ pts, size }) {
  const r = size / 2, f = v => v.toFixed(1); let d = ''
  pts.forEach(([x, y], i) => {
    d += `M${f(x - r)} ${f(y)}A${r} ${r} 0 1 1 ${f(x + r)} ${f(y)}A${r} ${r} 0 1 1 ${f(x - r)} ${f(y)}Z`
    if (!i) return
    const [a, b] = pts[i - 1], l = Math.hypot(x - a, y - b) || 1, nx = -(y - b) / l * r, ny = (x - a) / l * r
    d += `M${f(a - nx)} ${f(b - ny)}L${f(x - nx)} ${f(y - ny)}L${f(x + nx)} ${f(y + ny)}L${f(a + nx)} ${f(b + ny)}Z`
  })
  return d
}
const paths = new WeakMap()                                               // finished strokes never change, so draw each one once
export const strokePathOnce = s => { let d = paths.get(s); if (d === undefined) paths.set(s, d = strokePath(s)); return d }

export function strokePath(s) {
  if (s.tool === 'shape') return shapePath(s)
  if (s.kind === 'nib') return nibPath(s)
  const { taper = 0, ...line } = PENS[s.tool === 'highlighter' ? 'highlighter' : s.kind]?.[2] || PENS.pen[2], end = { taper: taper * s.size, cap: true }
  const opts = { ...line, size: s.size, simulatePressure: !s.pressure, last: true, start: end, end }
  const pts = getStroke(s.pts, opts)
  if (!pts.length) return ''
  const d = pts.reduce((acc, [x0, y0], i, arr) => {
    const [x1, y1] = arr[(i + 1) % arr.length]
    acc.push(x0.toFixed(1), y0.toFixed(1), ((x0 + x1) / 2).toFixed(1), ((y0 + y1) / 2).toFixed(1))
    return acc
  }, ['M', ...pts[0].map(v => v.toFixed(1)), 'Q'])
  d.push('Z')
  return d.join(' ')
}

export function strokesBBox(strokes) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const s of strokes) for (const [x, y] of s.pts) {
    if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y
  }
  return x0 === Infinity ? null : { x0, y0, x1, y1 }
}

/* What is left of a stroke after rubbing a circle over it: null = not touched, otherwise the remaining pieces. */
function cutStroke(s, x, y, r) {
  const R = r + s.size / 4, out = p => (p[0] - x) ** 2 + (p[1] - y) ** 2 > R * R, runs = []
  let run = out(s.pts[0]) ? [s.pts[0]] : [], hit = !run.length
  const end = () => { if (run.length > 1) runs.push(run); run = [] }
  for (let i = 1; i < s.pts.length; i++) {
    const a = s.pts[i - 1], b = s.pts[i], dx = b[0] - a[0], dy = b[1] - a[1], fx = a[0] - x, fy = a[1] - y
    const A = dx * dx + dy * dy, B = fx * dx + fy * dy, D = B * B - A * (fx * fx + fy * fy - R * R)
    if (!A) { if (out(b)) run.push(b); continue }
    const q = Math.sqrt(Math.max(0, D)), t1 = (-B - q) / A, t2 = (-B + q) / A
    if (D <= 0 || t2 <= 0 || t1 >= 1) { run.push(b); continue }
    const at = t => [+(a[0] + dx * t).toFixed(1), +(a[1] + dy * t).toFixed(1), a[2] + (b[2] - a[2]) * t]
    hit = true; if (t1 > 0) run.push(at(t1)); end(); if (t2 < 1) run = [at(t2), b]
  }
  end(); return hit ? runs.map(pts => ({ ...s, pts })) : null
}
/* Rub out at one spot. kinds: which ink may go; whole: take the full stroke, or only the part under the eraser. */
export function eraseInk(strokes, x, y, r, { kinds, whole }) {
  let hit = false
  const next = strokes.flatMap(s => { const left = kinds[s.tool] ? cutStroke(s, x, y, r) : null; if (!left) return [s]; hit = true; return whole ? [] : left })
  return hit ? next : strokes
}
