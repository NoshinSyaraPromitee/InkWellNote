/* Scribbling something out: a quick zigzag drawn over ink, text or a picture rubs it out.
   Over empty paper it stays what it is, so letters like "w" are never lost. */
import { simplify } from './shapes'

const turn = (a, b, c) => { const t = Math.abs(Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.atan2(c[1] - b[1], c[0] - b[0])); return Math.min(t, Math.PI * 2 - t) }
const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
function hullOf(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = l => { const h = []; for (const q of l) { while (h.length > 1 && side(h.at(-2), h.at(-1), q) <= 0) h.pop(); h.push(q) } h.pop(); return h }
  return [...half(p), ...half(p.reverse())]
}
export const inside = (poly, x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [p, q] = poly[j]; if ((b > y) !== (q > y) && x < (p - a) * (y - b) / (q - b) + a) c = !c } return c }

/** The zigzag's corners and the area it covers, or null when the stroke is not a scribble. */
export function scribble(pts) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), size = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)); if (size < 18 || pts.length < 12) return null
  const line = simplify(pts, size * .05), back = line.slice(1, -1).filter((p, i) => turn(line[i], p, line[i + 2]) > 1.9).length
  const length = pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0)
  return back >= 5 && back >= (line.length - 2) * .6 && length > size * 2.4 ? { line, hull: hullOf(pts) } : null
}
/* How often the zigzag really runs across a stroke. Touching it only with its tips is shading, not scribbling out. */
function crossings(line, pts) {
  let n = 0
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i]
    if (pts.some((d, k) => { if (!k) return false; const c = pts[k - 1], s = side(a, b, c), t = side(a, b, d); if (s * t > 0 || side(c, d, a) * side(c, d, b) > 0 || s === t) return false; const u = s / (s - t), x = c[0] + (d[0] - c[0]) * u, y = c[1] + (d[1] - c[1]) * u, at = Math.hypot(x - a[0], y - a[1]) / Math.hypot(b[0] - a[0], b[1] - a[1]); return at > .14 && at < .86 })) n++
  }
  return n
}
/** The strokes that are left. whole: a long stroke goes entirely, otherwise only the part under the scribble. */
export function scrub(strokes, { line, hull }, whole) {
  let hit = false
  const next = strokes.flatMap(s => {
    const out = s.pts.map(p => !inside(hull, p[0], p[1])), covered = out.filter(o => !o).length / out.length
    if (covered > .6) { hit = true; return [] }
    if (!covered || s.tool === 'highlighter' || crossings(line, s.pts) < 3) return [s]
    hit = true; if (whole) return []
    const runs = []; let run = []
    s.pts.forEach((p, i) => { if (out[i]) run.push(p); else { if (run.length > 1) runs.push(run); run = [] } }); if (run.length > 1) runs.push(run)
    return runs.map(pts => ({ ...s, pts }))
  })
  return hit ? next : strokes
}
/** Is most of this rectangle under the scribble? */
export const covers = (hull, x, y, w, h, part = .55) => { let n = 0; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) n += inside(hull, x + w * (i + .5) / 5, y + h * (j + .5) / 5); return n / 25 >= part }
