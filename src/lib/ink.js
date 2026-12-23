import { getStroke } from 'perfect-freehand'

export function strokePath(s) {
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

export function hitStroke(s, x, y, r) {
  const r2 = (r + s.size / 2) ** 2
  return s.pts.some(([px, py]) => (px - x) ** 2 + (py - y) ** 2 < r2)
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
