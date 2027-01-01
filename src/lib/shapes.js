/* Turns a rough drawing into the nearest clean shape: line, arrow, corner line, circle, oval, triangle, box,
   diamond, other polygons, star or heart. Gives back points for a 'shape' stroke, or null if nothing is close. */
import { polyPoints } from './ink'

const { PI, hypot, abs, min, max, cos, sin, atan2 } = Math, TAU = PI * 2
const dist = (a, b) => hypot(a[0] - b[0], a[1] - b[1])
const mean = a => a.reduce((s, v) => s + v, 0) / a.length
const toSeg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy) }
const pathLength = p => p.slice(1).reduce((s, q, i) => s + dist(p[i], q), 0)

function resample(pts, n) {
  const step = pathLength(pts) / (n - 1), out = [pts[0]]; let prev = pts[0], left = step
  for (let i = 1; i < pts.length;) {
    const d = dist(prev, pts[i])
    if (d < left) { left -= d; prev = pts[i++]; continue }
    const t = left / d; prev = [prev[0] + (pts[i][0] - prev[0]) * t, prev[1] + (pts[i][1] - prev[1]) * t]; out.push(prev); left = step
  }
  return out
}
/* Keeps only the corners (Douglas-Peucker). */
export function simplify(p, eps) {
  let far = 0, at = 0
  for (let i = 1; i < p.length - 1; i++) { const d = toSeg(p[i], p[0], p.at(-1)); if (d > far) { far = d; at = i } }
  return far <= eps ? [p[0], p.at(-1)] : [...simplify(p.slice(0, at + 1), eps).slice(0, -1), ...simplify(p.slice(at), eps)]
}
const turnAt = (a, b, c) => { const t = abs(atan2(b[1] - a[1], b[0] - a[0]) - atan2(c[1] - b[1], c[0] - b[0])); return min(t, TAU - t) }
const flat = a => { const q = PI / 2, near = Math.round(a / q) * q; return abs(a - near) < .16 ? near : a }                  // almost level or upright becomes exactly that
const ring = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n * TAU))

/* The n corners that matter most, each placed where the two sides beside it meet, so rounded corners become sharp. */
function polygon(p, size, n) {
  const c = [mean(p.map(q => q[0])), mean(p.map(q => q[1]))], i = p.reduce((b, q, k) => dist(q, c) > dist(p[b], c) ? k : b, 0)
  const loop = [...p.slice(i), ...p.slice(0, i)], area = (a, b, d) => abs((b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]))
  let v = simplify([...loop, loop[0]], size * .04).slice(0, -1).map(q => loop.indexOf(q))
  while (v.length > n) { let k = 0, least = Infinity; v.forEach((_, j) => { const a = area(loop[v.at(j - 1)], loop[v[j]], loop[v[(j + 1) % v.length]]); if (a < least) { least = a; k = j } }); v.splice(k, 1) }
  if (v.length < n) return null
  const sides = v.map((a, j) => {                                          // a straight line through the middle part of every side
    const m = (v[(j + 1) % n] - a + loop.length) % loop.length, cut = Math.round(m * .15), q = Array.from({ length: m - 2 * cut + 1 }, (_, t) => loop[(a + cut + t) % loop.length])
    const x = mean(q.map(z => z[0])), y = mean(q.map(z => z[1])), t = atan2(2 * mean(q.map(z => (z[0] - x) * (z[1] - y))), mean(q.map(z => (z[0] - x) ** 2 - (z[1] - y) ** 2))) / 2
    return [x, y, flatter(t)]
  })
  return v.map((a, j) => {
    const [x, y, t] = sides.at(j - 1), [X, Y, T] = sides[j], d = sin(T - t); if (abs(d) < .2) return loop[a]
    const k = ((X - x) * sin(T) - (Y - y) * cos(T)) / d, q = [x + k * cos(t), y + k * sin(t)]; return dist(q, loop[a]) < size * .2 ? q : loop[a]
  })
}
const flatter = t => abs(sin(t)) < .1 ? 0 : abs(cos(t)) < .1 ? PI / 2 : t

export function nearestShape(raw) {
  const src = raw.filter((p, i) => !i || dist(p, raw[i - 1]) > .01); if (src.length < 2) return null
  const xs = src.map(p => p[0]), ys = src.map(p => p[1]), x0 = min(...xs), x1 = max(...xs), y0 = min(...ys), y1 = max(...ys), w = x1 - x0, h = y1 - y0, size = hypot(w, h)
  if (size < 12) return null
  const p = resample(src, 96), len = pathLength(p), a = p[0], b = p.at(-1), gap = dist(a, b)

  if (gap > len * .2) {                                                    // open: a line, an arrow or a line with corners
    if (gap > len * .93 || max(...p.map(q => toSeg(q, a, b))) < gap * .07) {
      const t = flat(atan2(b[1] - a[1], b[0] - a[0])), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], r = gap / 2
      return polyPoints([m[0] - cos(t) * r, m[1] - sin(t) * r], [m[0] + cos(t) * r, m[1] + sin(t) * r])
    }
    const tip = p.reduce((m, q) => dist(q, a) > dist(m, a) ? q : m, a), k = p.indexOf(tip), shaft = dist(a, tip), head = p.slice(k)
    if (k < 90 && k > 30 && pathLength(p.slice(0, k + 1)) < shaft * 1.15 && pathLength(head) > shaft * .25 && head.every(q => dist(q, tip) < shaft * .5) && max(...head.map(q => toSeg(q, a, tip))) > shaft * .05) return polyPoints.arrow(a, tip)
    const v = simplify(p, size * .075), err = mean(p.map(q => min(...v.slice(1).map((c, i) => toSeg(q, v[i], c)))))
    return v.length < 7 && err < size * (v.length > 3 ? .013 : .021) && v.slice(1, -1).every((c, i) => turnAt(v[i], c, v[i + 2]) > .7) ? polyPoints(...v) : null
  }

  const mx = mean(p.map(q => q[0])), my = mean(p.map(q => q[1])), c = [mx, my], R = mean(p.map(q => dist(q, c))), all = []
  const err = v => { const s = resample(v, 72); return (mean(p.map(q => min(...s.map(z => dist(q, z))))) + mean(s.map(z => min(...p.map(q => dist(q, z)))))) / 2 }
  const add = (v, handicap = 1) => all.push([err(v) * handicap, v])
  const spinning = (n, make, handicap) => {                                // regular shapes: try every turn, and prefer standing upright
    let best = null
    for (let i = -6; i < 6; i++) { const v = make(-PI / 2 + i / 12 * TAU / n), e = err(v) * (i && i !== -6 ? 1 : .85); if (!best || e < best[0]) best = [e, v] }
    all.push([best[0] * handicap, best[1]])
  }
  const boxed = t => {                                                     // centre and half sizes, measured along the direction t
    const u = p.map(q => (q[0] - mx) * cos(t) + (q[1] - my) * sin(t)).sort((m, n) => m - n), v = p.map(q => (q[1] - my) * cos(t) - (q[0] - mx) * sin(t)).sort((m, n) => m - n)
    const [u0, u1, v0, v1] = [u[2], u.at(-3), v[2], v.at(-3)], U = (u0 + u1) / 2, V = (v0 + v1) / 2; let ru = (u1 - u0) / 2, rv = (v1 - v0) / 2
    if (min(ru, rv) / max(ru, rv) > .84) ru = rv = (ru + rv) / 2           // nearly equal: a true circle or square
    return (x, y) => [mx + (U + x * ru) * cos(t) - (V + y * rv) * sin(t), my + (U + x * ru) * sin(t) + (V + y * rv) * cos(t)]
  }
  const turning = p.slice(2).reduce((s, q, i) => { const t = atan2(q[1] - p[i + 1][1], q[0] - p[i + 1][0]) - atan2(p[i + 1][1] - p[i][1], p[i + 1][0] - p[i][0]); return s + atan2(sin(t), cos(t)) }, 0)
  if (abs(turning) > 9) spinning(5, t => Array.from({ length: 6 }, (_, i) => [mx + cos(t + i * TAU * .4) * R * 1.55, my + sin(t + i * TAU * .4) * R * 1.55]), .8)      // a star drawn in one go, lines crossing

  const lean = flat(atan2(2 * mean(p.map(q => (q[0] - mx) * (q[1] - my))), mean(p.map(q => (q[0] - mx) ** 2 - (q[1] - my) ** 2))) / 2)
  const oval = boxed(lean); add(ring(72, t => oval(cos(t), sin(t))))
  const heart = boxed(0); add(ring(72, t => heart(sin(t) ** 3, (11.95 - (13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t))) / 14.475 - 1)))
  const three = polygon(p, size, 3), four = polygon(p, size, 4)
  if (three) add([...three, three[0]])
  if (four) {
    const side = four.map((q, i) => [q, four[(i + 1) % 4]]).sort((s, t) => dist(...t) - dist(...s))[0], box = boxed(flat(atan2(side[1][1] - side[0][1], side[1][0] - side[0][0])))
    add([[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(q => box(...q)))
    const dia = boxed(0); add([[0, -1], [1, 0], [0, 1], [-1, 0], [0, -1]].map(q => dia(...q)))
    if (four.some((q, i) => abs(turnAt(four.at(i - 1), q, four[(i + 1) % 4]) - PI / 2) > .3)) add([...four, four[0]], 1.5)      // slanted on purpose, not just a wobbly box
  }
  for (const n of [5, 6]) spinning(n, t => ring(n, i => [mx + cos(t + i) * R * 1.1, my + sin(t + i) * R * 1.1]), n === 5 ? 1.1 : 1.2)
  spinning(5, t => Array.from({ length: 11 }, (_, i) => { const r = R * (i % 2 ? .6 : 1.4); return [mx + cos(t + i * PI / 5) * r, my + sin(t + i * PI / 5) * r] }), 1)
  const [e, v] = all.sort((m, n) => m[0] - n[0])[0]
  return e < size * .05 ? polyPoints(...v) : null
}
