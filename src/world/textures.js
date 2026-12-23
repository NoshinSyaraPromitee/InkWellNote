/* Procedural PBR textures. Each material is a tileable height field; albedo, normal, roughness and
   ambient occlusion are all derived from it, so light, gloss and crevices always agree.
   ORM packing: R = ambient occlusion, G = roughness. */
import * as THREE from 'three'

const N = 256
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295 }
const mod = (a, n) => ((a % n) + n) % n
const sm = t => t * t * (3 - 2 * t)
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const mix = (a, b, t) => a + (b - a) * t
export const step2 = (a, b, x) => sm(clamp((x - a) / (b - a)))
export const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }

function vnoise(x, y, px, py, s) {                       // value noise, repeats every px / py cells
  const xi = Math.floor(x), yi = Math.floor(y), u = sm(x - xi), v = sm(y - yi)
  const a = hash(mod(xi, px), mod(yi, py), s), b = hash(mod(xi + 1, px), mod(yi, py), s)
  const c = hash(mod(xi, px), mod(yi + 1, py), s), d = hash(mod(xi + 1, px), mod(yi + 1, py), s)
  return mix(mix(a, b, u), mix(c, d, u), v)
}
export function fbm(u, v, px, py = px, oct = 4, s = 1) {
  let a = .5, r = 0, n = 0
  for (let i = 0; i < oct; i++) { r += a * vnoise(u * px, v * py, px, py, s + i); n += a; a *= .5; px *= 2; py *= 2 }
  return r / n
}
function cells(u, v, p, s) {                             // Worley noise: nearest distance, second nearest, cell id
  const x = u * p, y = v * p, xi = Math.floor(x), yi = Math.floor(y)
  let f1 = 9, f2 = 9, id = 0
  for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
    const cx = mod(xi + i, p), cy = mod(yi + j, p)
    const d = Math.hypot(xi + i + hash(cx, cy, s) - x, yi + j + hash(cx, cy, s + 7) - y)
    if (d < f1) { f2 = f1; f1 = d; id = hash(cx, cy, s + 13) } else if (d < f2) f2 = d
  }
  return [f1, f2, id]
}
const ramp = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
const dim = (c, k) => [c[0] * k, c[1] * k, c[2] * k]
const hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255]

function planks(u, v, n, a, b, gap = .03) {
  const y = v * n, i = Math.floor(y), f = y - i, off = hash(i, 3, 5)
  const grain = fbm(mod(u + off, 1), v, 3, 48, 3, 20 + i), wave = fbm(u, v, 4, 8, 3, 9)
  const edge = step2(0, gap * n / 4, Math.min(f, 1 - f))
  const joint = step2(0, .006, Math.abs(mod(u + off, 1) - .5))
  return { h: (.55 + .3 * grain + .15 * wave) * edge * joint, c: dim(ramp(a, b, clamp(grain * .8 + (hash(i, 1, 2) - .3) * .5)), .45 + .55 * edge * joint), r: .62 + .25 * (1 - grain) }
}
/* material(u, v) -> { h: height 0..1, c: sRGB albedo, r: roughness } ; bump = normal strength */
const DEF = {
  plaster: { bump: 1.6, f: (u, v) => { const n = fbm(u, v, 6, 6, 5, 1), st = fbm(u, v, 2, 2, 3, 8); return { h: n, c: ramp(hex(0xd8c7a6), hex(0xf4ead4), clamp(n * .7 + st * .5)), r: .9 } } },
  white: { bump: 1.4, f: (u, v) => { const n = fbm(u, v, 5, 5, 5, 2), rust = step2(.62, .8, fbm(u, v, 3, 3, 4, 30)); return { h: n, c: ramp(ramp(hex(0xe2e4e0), hex(0xffffff), n), hex(0xb9a48a), rust * .35), r: .7 } } },
  red: { bump: 1.2, f: (u, v) => { const n = fbm(u, v, 5, 5, 5, 3); return { h: n, c: ramp(hex(0x8d1d17), hex(0xc93a2b), n), r: .55 } } },
  timber: { bump: 3, f: (u, v) => planks(u, v, 2, hex(0x2c1a10), hex(0x5b3a22)) },
  wood: { bump: 3, f: (u, v) => planks(u, v, 4, hex(0x4a2c17), hex(0x8a5a32)) },
  grey: { bump: 3.4, f: (u, v) => planks(u, v, 4, hex(0x6e6458), hex(0xb4a894)) },
  floor: { bump: 1.2, f: (u, v) => { const p = planks(u, v, 6, hex(0x3a1f10), hex(0x7a4826), .02); return { ...p, r: .22 + .25 * (1 - p.h) } } },
  shingle: { bump: 4, f: (u, v) => { const n = fbm(u, v, 5, 24, 4, 4); return { h: n, c: ramp(hex(0x3b2f2a), hex(0x7d6650), n), r: .85 } } },
  stone: { bump: 5, f: (u, v) => { const [a, b, id] = cells(u, v, 6, 5), e = step2(.02, .22, b - a), n = fbm(u, v, 12, 12, 4, 6); return { h: e * (.7 + .2 * id) + .12 * n, c: dim(ramp(hex(0x6c675f), hex(0xaba394), id * .6 + n * .4), .35 + .65 * e), r: .82 } } },
  rock: { bump: 4.5, f: (u, v) => { const n = fbm(u, v, 4, 4, 6, 16), k = Math.abs(fbm(u, v, 3, 3, 4, 17) - .5) * 2, moss = step2(.5, .7, fbm(u, v, 3, 3, 4, 18)); return { h: n * .6 + k * .4, c: ramp(ramp(hex(0x4a4742), hex(0x9a938a), n), hex(0x55642f), moss * .6), r: .85 } } },
  bark: { bump: 6, f: (u, v) => { const w = fbm(u, v, 4, 4, 3, 41) * .16, n = 1 - Math.abs(fbm(mod(u + w, 1), v, 14, 5, 4, 7) - .5) * 2.4; return { h: clamp(n), c: ramp(hex(0x2a1c14), hex(0x7b604b), clamp(n)), r: .92 } } },
  moss: { bump: 4, f: (u, v) => { const n = fbm(u, v, 10, 10, 5, 11), b = fbm(u, v, 3, 3, 3, 12); return { h: n, c: ramp(ramp(hex(0x2c3a14), hex(0x6f8236), n), hex(0x5c4a30), step2(.55, .75, b) * .7), r: .95 } } },
  litter: { bump: 5, f: (u, v) => { const [a, b, id] = cells(u, v, 22, 21), e = step2(0, .25, b - a), n = fbm(u, v, 5, 5, 4, 22); const P = [0x9c3d14, 0xc7702a, 0x7a2c12, 0xd19a3c, 0x5b3a20, 0xb0521c]; return { h: e * (.4 + .6 * id), c: dim(hex(P[Math.floor(id * 5.99)]), (.35 + .65 * e) * (.55 + .7 * n)), r: .8 } } },
  sand: { bump: 2.4, f: (u, v) => { const w = fbm(u, v, 3, 3, 3, 31), rip = .5 + .5 * Math.sin((v * 14 + w * 2.5) * Math.PI * 2), n = fbm(u, v, 40, 40, 3, 32); return { h: rip * .5 + n * .5, c: ramp(hex(0xa98f66), hex(0xe9d8b0), n * .6 + rip * .3), r: .95 } } },
  pebble: { bump: 5, f: (u, v) => { const [a, b, id] = cells(u, v, 12, 51), e = step2(.02, .3, b - a), n = fbm(u, v, 16, 16, 3, 52); return { h: e, c: dim(ramp(hex(0x4d5246), hex(0xb9ae93), id), (.3 + .7 * e) * (.8 + .3 * n)), r: .6 } } },
  leather: { bump: 1.8, f: (u, v) => { const [a, b] = cells(u, v, 26, 61), n = fbm(u, v, 4, 4, 4, 62); return { h: step2(0, .3, b - a), c: dim([1, 1, 1], .62 + .38 * n), r: .5 + .2 * n } } }
}

const cache = new Map()
/** -> { map, normalMap, orm } as repeating textures (painted once, then shared by every scene) */
export function pbr(name) {
  if (cache.has(name)) return cache.get(name)
  const { f, bump } = DEF[name], H = new Float32Array(N * N)
  const col = new Uint8Array(N * N * 4), nor = new Uint8Array(N * N * 4), orm = new Uint8Array(N * N * 4), R = new Float32Array(N * N)
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
    const m = f(x / N, y / N); H[i] = m.h; R[i] = m.r
    for (let k = 0; k < 3; k++) col[i * 4 + k] = clamp(m.c[k]) * 255
    col[i * 4 + 3] = 255
  }
  const at = (x, y) => H[mod(y, N) * N + mod(x, N)]
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
    const dx = (at(x - 1, y) - at(x + 1, y)) * bump, dy = (at(x, y - 1) - at(x, y + 1)) * bump, l = 1 / Math.hypot(dx, dy, 1)
    nor[i * 4] = (dx * l * .5 + .5) * 255; nor[i * 4 + 1] = (dy * l * .5 + .5) * 255; nor[i * 4 + 2] = (l * .5 + .5) * 255; nor[i * 4 + 3] = 255
    let occ = 0                                              // how much higher the surroundings are = occlusion
    for (const [ox, oy] of [[4, 0], [-4, 0], [0, 4], [0, -4], [9, 9], [-9, 9], [9, -9], [-9, -9]]) occ += Math.max(0, at(x + ox, y + oy) - H[i])
    orm[i * 4] = clamp(1 - occ * .22) * 255; orm[i * 4 + 1] = clamp(R[i]) * 255; orm[i * 4 + 3] = 255
  }
  const tex = (d, srgb) => { const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t }
  const out = { map: tex(col, true), normalMap: tex(nor), orm: tex(orm) }
  cache.set(name, out); return out
}

/* leaf / blossom clusters painted on a transparent card */
export function card(kind) {
  if (cache.has(kind)) return cache.get(kind)
  const c = document.createElement('canvas'); c.width = c.height = 256
  const x = c.getContext('2d'), r = rng(kind.length * 77)
  const blossom = s => {
    for (let p = 0; p < 5; p++) {
      x.save(); x.rotate(p * Math.PI * 2 / 5)
      const g = x.createRadialGradient(0, 0, 0, 0, -s * .6, s); g.addColorStop(0, '#e58aa6'); g.addColorStop(.35, '#ffd9e4'); g.addColorStop(1, '#fff6f8'); x.fillStyle = g
      x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(-s * .62, -s * .35, -s * .45, -s, -s * .06, -s * .9); x.lineTo(0, -s * .78); x.lineTo(s * .06, -s * .9); x.bezierCurveTo(s * .45, -s, s * .62, -s * .35, 0, 0); x.fill(); x.restore()
    }
    x.fillStyle = '#c8506f'; x.beginPath(); x.arc(0, 0, s * .13, 0, 7); x.fill()
    x.fillStyle = '#ffe08a'; for (let k = 0; k < 7; k++) { x.beginPath(); x.arc(Math.cos(k * .9) * s * .27, Math.sin(k * .9) * s * .27, s * .05, 0, 7); x.fill() }
  }
  const maple = s => {
    x.fillStyle = `hsl(0 0% ${72 + r() * 28}%)`; x.beginPath()
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * .62, L = s * [.55, .8, .95, 1.05, .95, .8, .55][i]
      x.lineTo(Math.cos(a - .27) * s * .34, Math.sin(a - .27) * s * .34); x.lineTo(Math.cos(a - .1) * L * .7, Math.sin(a - .1) * L * .7); x.lineTo(Math.cos(a) * L, Math.sin(a) * L); x.lineTo(Math.cos(a + .1) * L * .7, Math.sin(a + .1) * L * .7)
    }
    x.lineTo(0, s * .15); x.fill()
    x.strokeStyle = 'rgba(70,20,0,.4)'; x.lineWidth = 1.4; x.beginPath(); for (let i = 1; i < 6; i++) { const a = -Math.PI / 2 + (i - 3) * .62; x.moveTo(0, 0); x.lineTo(Math.cos(a) * s * .8, Math.sin(a) * s * .8) } x.moveTo(0, 0); x.lineTo(0, s * .7); x.stroke()
  }
  const leaf = s => { x.fillStyle = `hsl(0 0% ${70 + r() * 30}%)`; x.beginPath(); x.moveTo(0, s); x.bezierCurveTo(s * .7, s * .3, s * .45, -s * .6, 0, -s); x.bezierCurveTo(-s * .45, -s * .6, -s * .7, s * .3, 0, s); x.fill(); x.strokeStyle = 'rgba(0,30,0,.35)'; x.beginPath(); x.moveTo(0, s); x.lineTo(0, -s); x.stroke() }
  const [draw, n, size] = { blossom: [blossom, 17, 30], maple: [maple, 15, 36], leaf: [leaf, 24, 26], petal: [leaf, 1, 110], maple1: [maple, 1, 116] }[kind]
  for (let i = 0; i < n; i++) {
    const a = r() * 7, d = n === 1 ? 0 : Math.sqrt(r()) * 96, s = size * (n === 1 ? 1 : .75 + r() * .5)
    x.save(); x.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); x.rotate(n === 1 ? 0 : r() * 7); draw(s); x.restore()
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  cache.set(kind, t); return t
}
