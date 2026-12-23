/* Architecture by shape grammar (Mueller et al.): a rule takes a box-shaped scope and splits or repeats it
   into smaller scopes until only bricks, posts, panes and shingles are left. Every leaf is an instance of
   a unit shape, so a whole building is a handful of draw calls. */
import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { rng } from './textures'
import { material } from './material'

const V = (x, y, z) => new THREE.Vector3(x, y, z)
const prism = () => { const s = new THREE.Shape([new THREE.Vector2(-.5, -.5), new THREE.Vector2(.5, -.5), new THREE.Vector2(0, .5)]); return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -.5) }
export const SHAPE = {
  box: () => new THREE.BoxGeometry(1, 1, 1), cyl: () => new THREE.CylinderGeometry(.5, .5, 1, 20), cone: () => new THREE.ConeGeometry(.5, 1, 20), taper: () => new THREE.CylinderGeometry(.46, .5, 1, 28),
  ball: () => new THREE.SphereGeometry(.5, 20, 14), rock: () => { const b = new THREE.IcosahedronGeometry(.5, 5); b.deleteAttribute('uv'); b.deleteAttribute('normal'); const g = mergeVertices(b), p = g.attributes.position, v = V(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + .15 * Math.sin(v.x * 9 + v.y * 5) * Math.cos(v.z * 8 - v.y * 4) + .07 * Math.sin(v.y * 15 + v.z * 13) - .12 * Math.abs(Math.sin(v.x * 7 - v.z * 6 + v.y * 3)); p.setXYZ(i, v.x * k, v.y * k, v.z * k) } g.computeVertexNormals(); return g },
  prism, paper: () => { const g = new THREE.SphereGeometry(.5, 24, 32), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 + .035 * Math.cos(y * 95); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k) } g.computeVertexNormals(); return g },
  arch: () => { const s = new THREE.Shape(); s.moveTo(-.5, 0); s.lineTo(-.5, 1); s.lineTo(.5, 1); s.lineTo(.5, 0); s.lineTo(.42, 0); s.absarc(0, 0, .42, 0, Math.PI, false); s.lineTo(-.5, 0); return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, -.5) }
}

export class Kit {
  constructor(U, mats) { this.U = U; this.mats = mats; this.sets = new Map(); this.r = rng(5) }
  /** place a unit shape. rot = Euler angles [x, y, z]; frame = parent matrix */
  put(shape, mat, [x, y, z], [w, h, d], { rot = [0, 0, 0], tint = 1, vary = .12, frame } = {}) {
    const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ')), V(w, h, d)); if (frame) m.premultiply(frame)
    const k = shape + '|' + mat; if (!this.sets.has(k)) this.sets.set(k, [])
    this.sets.get(k).push([m, new THREE.Color(tint === 1 ? 0xffffff : tint).multiplyScalar(1 - vary * this.r())]); return this
  }
  build() {
    const g = new THREE.Group()
    for (const [k, list] of this.sets) {
      const [shape, mat] = k.split('|'), def = this.mats[mat], mesh = new THREE.InstancedMesh(SHAPE[shape](), def.isMaterial ? def : material(this.U, { box: !!def.tex, ...def }), list.length)
      list.forEach(([m, c], i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, c) })
      mesh.castShadow = !def.glow; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = mat; g.add(mesh)
    }
    return g
  }
}

/* ---------- the grammar: scope = { f: frame, o: min corner, s: size } with x along a wall, y up, z out ---------- */
export const scope = (f, o, s) => ({ f, o, s })
export function split(sc, axis, parts, rule) {                          // numbers are metres, '1*' shares what is left
  const fixed = parts.reduce((a, p) => a + (typeof p === 'number' ? p : 0), 0), share = parts.reduce((a, p) => a + (typeof p === 'number' ? 0 : parseFloat(p)), 0)
  let at = 0
  parts.forEach((p, i) => { const L = typeof p === 'number' ? p : (sc.s[axis] - fixed) * parseFloat(p) / share, o = [...sc.o], s = [...sc.s]; o[axis] += at; s[axis] = L; at += L; rule(scope(sc.f, o, s), i, parts.length) })
}
export const repeat = (sc, axis, tile, rule) => { const n = Math.max(1, Math.round(sc.s[axis] / tile)); split(sc, axis, Array(n).fill('1*'), rule) }
const fill = (kit, sc, mat, opt, shape = 'box') => kit.put(shape, mat, [0, 1, 2].map(i => sc.o[i] + sc.s[i] / 2), sc.s, { ...opt, frame: sc.f })

const G = {
  window(k, sc) {                                                       // frame -> panes, sill, shutters, flower box
    split(sc, 0, ['1*', .95, '1*'], (a, i) => {
      if (i !== 1) return fill(k, a, 'wall')
      split(a, 1, ['.7*', 1.15, '.6*'], (b, j) => {
        if (j !== 1) return fill(k, b, 'wall')
        fill(k, scope(b.f, [b.o[0], b.o[1], b.o[2]], [b.s[0], b.s[1], .05]), 'glass', { vary: .5 })
        for (const [x, w] of [[0, .08], [b.s[0] / 2 - .02, .04], [b.s[0] - .08, .08]]) fill(k, scope(b.f, [b.o[0] + x, b.o[1], b.o[2] + .02], [w, b.s[1], .16]), 'trim')
        for (const [y, h] of [[0, .08], [b.s[1] * .5 - .02, .04], [b.s[1] - .08, .08]]) fill(k, scope(b.f, [b.o[0], b.o[1] + y, b.o[2] + .02], [b.s[0], h, .15]), 'trim')
        fill(k, scope(b.f, [b.o[0] - .12, b.o[1] - .1, b.o[2]], [b.s[0] + .24, .08, .34]), 'trim')
        for (const x of [-.36, b.s[0] + .04]) repeat(scope(b.f, [b.o[0] + x, b.o[1], b.o[2] + .12], [.32, b.s[1], .05]), 1, .09, c => fill(k, scope(c.f, [c.o[0], c.o[1], c.o[2]], [c.s[0], c.s[1] * .8, .05]), 'shutter'))
        fill(k, scope(b.f, [b.o[0] + .02, b.o[1] - .28, b.o[2] + .12], [b.s[0] - .04, .2, .22]), 'timber'); k.flowers?.push([b.f, b.o[0] + b.s[0] / 2, b.o[1] - .02, b.o[2] + .25, b.s[0]])
      })
    })
  },
  door(k, sc) {
    split(sc, 0, ['1*', 1.05, '1*'], (a, i) => {
      if (i !== 1) return fill(k, a, 'wall')
      split(a, 1, [2.05, '1*'], (b, j) => {
        if (j) return fill(k, b, 'wall')
        repeat(scope(b.f, [b.o[0], b.o[1], b.o[2] + .02], [b.s[0], b.s[1], .08]), 0, .21, c => fill(k, scope(c.f, c.o, [c.s[0] * .94, c.s[1], c.s[2]]), 'door'))
        for (const x of [-.12, b.s[0]]) fill(k, scope(b.f, [b.o[0] + x, b.o[1], b.o[2]], [.12, b.s[1] + .12, .26]), 'timber')
        fill(k, scope(b.f, [b.o[0] - .2, b.o[1] + b.s[1], b.o[2]], [b.s[0] + .4, .14, .3]), 'timber')
        fill(k, scope(b.f, [b.o[0] - .3, b.o[1] - .12, b.o[2]], [b.s[0] + .6, .16, .8]), 'stone')
      })
    })
  },
  facade(k, sc, door) {                                                 // floors -> bays between posts -> tiles
    const n = Math.max(1, Math.round(sc.s[0] / 1.9))
    split(sc, 0, Array(n).fill('1*'), (bay, i) => {
      if (door === i) G.door(k, bay); else if (bay.s[0] > 1.5) G.window(k, bay); else fill(k, bay, 'wall')
      if (bay.s[0] > 1.5 && door !== i && i % 2) { const [x, y, z] = bay.o; k.put('box', 'timber', [x + .32, y + .42, z + bay.s[2] + .02], [.1, 1.05, .07], { rot: [0, 0, -.62], frame: bay.f }) }
    })
    for (let i = 0; i <= n; i++) fill(k, scope(sc.f, [sc.o[0] + sc.s[0] * i / n - .08, sc.o[1], sc.o[2] + .03], [.16, sc.s[1], sc.s[2] + .03]), 'timber')
    for (const y of [0, sc.s[1] - .16]) fill(k, scope(sc.f, [sc.o[0], sc.o[1] + y, sc.o[2] + .03], [sc.s[0], .16, sc.s[2] + .035]), 'timber')
  },
  gable(k, f, w, h, d, over, mat = 'roof') {                            // two slopes of overlapping shingle courses
    const run = w / 2 + over, len = Math.hypot(run, h + over * h / (w / 2)), ang = Math.atan2(h, w / 2), rows = Math.ceil(len / .26)
    for (const s of [-1, 1]) for (let i = 0; i < rows; i++) {
      const t = (i + .5) / rows, x = s * (run - t * run), y = -over * h / (w / 2) + t * (h + over * h / (w / 2)), n = Math.ceil((d + over * 2) / .34)
      for (let j = 0; j < n; j++) k.put('box', mat, [x, y + .05 + k.r() * .02, (j + .5 - n / 2) * (d + over * 2) / n + (i % 2) * .08], [len / rows * 1.5, .055, .33 - k.r() * .03], { rot: [0, 0, s > 0 ? -ang + .06 : ang - .06], frame: f, vary: .45 })
    }
    for (const z of [-d / 2 - over + .05, d / 2 + over - .05]) for (const s of [-1, 1]) k.put('box', 'timber', [s * run / 2, h / 2 - over * h / w - .06, z], [len, .17, .09], { rot: [0, 0, -s * ang], frame: f })
    k.put('box', 'timber', [0, h + .08, 0], [.2, .14, d + over * 2], { frame: f })
  }
}

/** Timber-framed cottage with a cross wing: the axiom is a mass, the rules add plinth, facades, gables, chimney. */
export function cottage(k, [x, y, z], turn, { w = 5.6, h = 2.7, d = 3.9, roof = 2.3, wing = true } = {}) {
  k.flowers = []
  const base = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, 0)), V(1, 1, 1))
  const at = (px, py, pz, ry = 0) => base.clone().multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(px, py, pz))
  const mass = (f, w, h, d, roof, door) => {
    k.put('box', 'stone', [0, .1, 0], [w + .16, .6, d + .16], { frame: f })
    for (const [ry, len, off, dr] of [[0, w, d / 2, door], [Math.PI, w, d / 2], [Math.PI / 2, d, w / 2], [-Math.PI / 2, d, w / 2]]) G.facade(k, scope(f.clone().multiply(new THREE.Matrix4().makeRotationY(ry)), [-len / 2, .4, off - .14], [len, h - .4, .14]), dr)
    for (const s of [-1, 1]) { k.put('prism', 'wall', [0, h + roof / 2 - .02, s * (d / 2 - .07)], [w, roof, .14], { frame: f }); k.put('box', 'timber', [0, h + roof / 2 - .1, s * (d / 2 + .02)], [.14, roof - .1, .08], { frame: f }) }
    G.gable(k, f.clone().multiply(new THREE.Matrix4().makeTranslation(0, h, 0)), w, roof, d, .42)
  }
  mass(at(0, 0, 0, Math.PI / 2), d, h, w, roof)
  if (wing) mass(at(-.9, 0, d / 2 - .1), 2.7, h - .15, 2.6, roof * .78, 0)
  const c = at(w * .32, 0, -.3)                                          // chimney
  k.put('box', 'stone', [0, h + roof * .75, 0], [.75, roof * 1.5, .75], { frame: c }); k.put('box', 'stone', [0, h + roof * 1.5, 0], [.92, .16, .92], { frame: c })
  for (const s of [-.17, .17]) k.put('cyl', 'pot', [s, h + roof * 1.5 + .25, 0], [.22, .4, .22], { frame: c })
  return base
}

/** Tiered pavilion: tier(n) = columns + brackets + curved hip roof, then tier(n - 1) on top. */
export function pavilion(k, [x, y, z], turn, { size = 3.6, tiers = 2 } = {}) {
  const f = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, 0)), V(1, 1, 1)), P = (s, m, p, d, o) => k.put(s, m, p, d, { ...o, frame: f })
  for (let i = 0; i < 3; i++) P('box', 'stone', [0, .1 + i * .18, 0], [size + 1.7 - i * .42, .18, size + 1.7 - i * .42])
  const tier = (n, y0, s) => {
    const h = n === tiers ? 2.3 : 1, c = s / 2 - .15
    for (const i of [-1, -.34, .34, 1]) for (const j of [-1, -.34, .34, 1]) if (Math.abs(i) === 1 || Math.abs(j) === 1) {
      P('cyl', 'red', [i * c, y0 + h / 2, j * c], [.19, h, .19]); P('cyl', 'stone', [i * c, y0 + .06, j * c], [.3, .12, .3])
      for (let b = 0; b < 3; b++) P('box', 'timber', [i * c, y0 + h - .24 + b * .1, j * c], [.22 + b * .2, .08, .22 + b * .2])
    }
    for (const a of [0, 1]) for (const s2 of [-1, 1]) for (const [yy, t] of [[h - .34, .16], [h + .05, .14], ...(n === tiers ? [[.62, .07], [.3, .06]] : [])]) {
      if (yy < 1 && !a && s2 > 0) continue                              // open front
      P('box', 'red', a ? [s2 * c, y0 + yy, 0] : [0, y0 + yy, s2 * c], a ? [.09, t, s - .3] : [s - .3, t, .09])
    }
    if (n < tiers) for (const a of [0, 1]) for (const s2 of [-1, 1]) P('box', 'glass', a ? [s2 * (c - .06), y0 + h * .45, 0] : [0, y0 + h * .45, s2 * (c - .06)], a ? [.03, h * .7, s - .5] : [s - .5, h * .7, .03])
    const over = .95, rows = 9, rh = n === 1 ? 1.5 : .95, top = n === 1 ? .12 : (s * .72) / 2 + .1   // eaves sweep upwards: height follows a power curve
    for (let i = 0; i < rows; i++) {
      const t = i / (rows - 1), half = (s / 2 + over) * (1 - t) + top * t, yy = y0 + h + .12 + rh * Math.pow(t, 1.75), nx = Math.max(1, Math.round(half * 2 / .24))
      for (const a of [0, 1, 2, 3]) for (let j = 0; j < nx; j++) { const o = (j + .5 - nx / 2) * half * 2 / nx, lift = .16 * Math.pow(Math.abs(o) / Math.max(half, .01), 5) * (1 - t); const an = a * Math.PI / 2; P('box', 'roof', [Math.cos(an) * o + Math.sin(an) * half, yy + lift, -Math.sin(an) * o + Math.cos(an) * half], [half * 2 / nx * .92, .07, .42], { rot: [.2 + t * .55, an, 0], vary: .3 }) }
    }
    for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2 + Math.PI / 4, L = (s / 2 + over) * 1.414; k.put('box', 'gold', [Math.sin(a) * L * .985, y0 + h + .4, Math.cos(a) * L * .985], [.1, .1, .5], { rot: [-.45, a, 0], frame: f }); k.hang?.push(V(Math.sin(a) * L * .93, y0 + h - .06, Math.cos(a) * L * .93).applyMatrix4(f)) }
    if (n > 1) tier(n - 1, y0 + h + rh + .12, s * .72)
    else { P('cyl', 'gold', [0, y0 + h + rh + .4, 0], [.09, .8, .09]); for (let b = 0; b < 4; b++) P('ball', 'gold', [0, y0 + h + rh + .2 + b * .17, 0], [.32 - b * .06, .1, .32 - b * .06]) }
  }
  tier(tiers, .55, size)
}

/** Lighthouse: tower -> banded drums, gallery, lamp room, cupola; plus keeper's windows. */
export function lighthouse(k, [x, y, z], h = 8.5) {
  const P = (s, m, p, d, o) => k.put(s, m, [x + p[0], y + p[1], z + p[2]], d, o), n = 8, rad = t => 2.5 - 1.05 * t
  P('cyl', 'stone', [0, .25, 0], [3.4, .8, 3.4])
  for (let i = 0; i < n; i++) P('taper', i % 2 ? 'red' : 'white', [0, .6 + (i + .5) * h / n, 0], [rad(i / n), h / n + .02, rad(i / n)], { vary: 0 })
  for (const [t, a] of [[.2, .5], [.45, .9], [.7, .4]]) { const q = rad(t) / 2; P('box', 'glass', [Math.sin(a) * q, .6 + t * h, Math.cos(a) * q], [.36, .62, .1], { rot: [0, a, 0] }); P('box', 'timber', [Math.sin(a) * q, .6 + t * h - .36, Math.cos(a) * q], [.52, .08, .2], { rot: [0, a, 0] }) }
  P('box', 'door', [Math.sin(.6) * 1.2, 1.5, Math.cos(.6) * 1.2], [.8, 1.7, .2], { rot: [0, .6, 0] })
  const T = .6 + h
  P('cyl', 'white', [0, T + .06, 0], [2.3, .18, 2.3]); P('cyl', 'timber', [0, T + .18, 0], [2.5, .08, 2.5])
  for (let i = 0; i < 18; i++) { const a = i / 18 * 6.2832; P('cyl', 'timber', [Math.sin(a) * 1.18, T + .55, Math.cos(a) * 1.18], [.045, .7, .045]); for (const yy of [.6, .88]) P('box', 'timber', [Math.sin(a + .175) * 1.16, T + yy, Math.cos(a + .175) * 1.16], [.42, .035, .035], { rot: [0, a + .175, 0] }) }
  P('cyl', 'lamp', [0, T + .85, 0], [.95, 1.15, .95]); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; P('box', 'timber', [Math.sin(a) * .52, T + .85, Math.cos(a) * .52], [.06, 1.25, .06], { rot: [0, a, 0] }) }
  P('cyl', 'red', [0, T + 1.5, 0], [1.4, .14, 1.4]); P('cone', 'red', [0, T + 1.95, 0], [1.3, .85, 1.3]); P('ball', 'gold', [0, T + 2.45, 0], [.22, .22, .22])
}

/** Bookcase wall: wall -> bays between pilasters -> shelves -> books of random width, height and lean. */
export function bookWall(k, f, len, h, { bay = 2.2, depth = .42, gap } = {}) {
  repeat(scope(f, [0, 0, 0], [len, h, depth]), 0, bay, (b, i) => {
    fill(k, scope(f, [b.o[0] - .11, 0, .04], [.22, h, depth + .08]), 'timber'); fill(k, scope(f, [b.o[0] - .15, 0, .04], [.3, .3, depth + .14]), 'timber'); fill(k, scope(f, [b.o[0] - .15, h - .22, .04], [.3, .22, depth + .14]), 'gold')
    if (gap?.(i)) return
    fill(k, scope(f, [b.o[0], 0, 0], [b.s[0], h, .05]), 'timber')
    split(b, 1, [.34, ...Array(Math.round((h - .5) / .43)).fill('1*'), .16], (s, j, n) => {
      if (j === 0 || j === n - 1) return fill(k, scope(f, s.o, [s.s[0], s.s[1], depth]), 'timber')
      fill(k, scope(f, [s.o[0], s.o[1], .04], [s.s[0], .035, depth - .06]), 'timber')
      let x = s.o[0] + .13; const end = s.o[0] + s.s[0] - .13
      while (x < end - .03) {
        if (k.r() < .05) { x += .06 + k.r() * .25; continue }
        const w = .028 + k.r() * .045, bh = (s.s[1] - .06) * (.62 + k.r() * .33), bd = .2 + k.r() * .08, tint = BOOK[Math.floor(k.r() * BOOK.length)], lean = k.r() < .06 ? .14 : 0
        k.put('box', 'book', [x + w / 2, s.o[1] + .035 + bh / 2, .08 + bd / 2 + .06], [w * .94, bh, bd], { tint, vary: .4, rot: [0, 0, lean], frame: f })
        if (k.r() < .4) for (const t of [.2, .8]) k.put('box', 'gold', [x + w / 2, s.o[1] + .035 + bh * t, .08 + bd + .061], [w * .95, .012, .004], { rot: [0, 0, lean], frame: f })
        x += w + lean * bh
      }
    })
  })
}
const BOOK = [0x6b1f1a, 0x1f3d2b, 0x23345c, 0x7a5a2e, 0x3d2417, 0x8b6f45, 0x51243f, 0x2a4a52, 0x94432a, 0xb09a6a]
