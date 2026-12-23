import { getStroke } from 'perfect-freehand'

/* ---------- shapes: kept as strokes, so they can be coloured, moved, erased and exported like ink ---------- */
export function shapePoints(kind, [x0, y0], [x1, y1]) {
  const L = (...c) => c.slice(1).flatMap((b, i) => { const a = c[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8)); return Array.from({ length: n + (i === 0 ? 1 : 0) }, (_, k) => { const t = (i === 0 ? k : k + 1) / n; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] }) })
  let p
  if (kind === 'rect') p = L([x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0])
  else if (kind === 'triangle') p = L([(x0 + x1) / 2, y0], [x1, y1], [x0, y1], [(x0 + x1) / 2, y0])
  else if (kind === 'ellipse') p = Array.from({ length: 65 }, (_, i) => { const a = i / 64 * Math.PI * 2; return [(x0 + x1) / 2 + Math.cos(a) * (x1 - x0) / 2, (y0 + y1) / 2 + Math.sin(a) * (y1 - y0) / 2] })
  else if (kind === 'arrow') { const a = Math.atan2(y1 - y0, x1 - x0), h = Math.min(26, Math.hypot(x1 - x0, y1 - y0) * .4), w = q => [x1 - Math.cos(a + q) * h, y1 - Math.sin(a + q) * h]; p = L([x0, y0], [x1, y1], w(.5), [x1, y1], w(-.5)) }
  else p = L([x0, y0], [x1, y1])
  return p.map(([x, y]) => [+x.toFixed(1), +y.toFixed(1), .5])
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
  const opts = {
    size: s.size, thinning: s.tool === 'highlighter' ? 0 : 0.6, smoothing: 0.5, streamline: 0.45,
    simulatePressure: !s.pressure, last: true
  }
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

/** Render strokes into a black-on-white canvas (for OCR / export) */
export function strokesToCanvas(strokes, pad = 30) {
  const b = strokesBBox(strokes.filter(s => s.tool !== 'highlighter'))
  if (!b) return null
  const scale = Math.min(2, 1800 / Math.max(1, b.x1 - b.x0))
  const c = document.createElement('canvas')
  c.width = (b.x1 - b.x0 + pad * 2) * scale
  c.height = (b.y1 - b.y0 + pad * 2) * scale
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
  ctx.scale(scale, scale); ctx.translate(pad - b.x0, pad - b.y0)
  ctx.fillStyle = '#000'
  for (const s of strokes) {
    if (s.tool === 'highlighter') continue
    ctx.fill(new Path2D(strokePath({ ...s, size: Math.max(s.size, 3) })))
  }
  return c
}
