/* The places. Each build is a generator: it yields between heavy steps so the page stays responsive. */
import * as THREE from 'three'
import { base, ground } from './base'
import { material } from './material'
import { water } from './water'
import { Kit, cottage, pavilion, lighthouse, bookWall } from './grammar'
import { tree, grass, scatter, conifers, falling, motes } from './plants'
import { girlWorld } from './girl'
import { floats } from './floats'
import { fbm, mix, step2, rng, clamp } from './textures'

const V = (x, y, z) => new THREE.Vector3(x, y, z)
const nz = (x, z, s = 1, k = 1) => fbm(((x * s + 64) % 64) / 64, ((z * s + 64) % 64) / 64, 8, 8, 4, k) - .5
const paper = (c, p) => ({ color: 0x1a0d06, emissive: c, emissiveIntensity: p, roughness: .9, lamp: true, glow: true, rim: 0 })
const glass = (c, p, rough = .12) => ({ color: 0x1a2028, emissive: c, emissiveIntensity: p, roughness: rough, metalness: .2, glow: true })
const gold = { color: 0x9a7030, metalness: 1, roughness: .38, rim: .4 }
const WOODS = { timber: { tex: 'timber', size: 1.4 }, wood: { tex: 'wood', size: 1.6 }, stone: { tex: 'stone', size: 1.5 }, wall: { tex: 'plaster', size: 2.2 }, white: { tex: 'white', size: 2.4 }, red: { tex: 'red', size: 1.8 }, roof: { tex: 'shingle', size: .8 }, gold }

/* ================= Cottage Forest: cherry blossom, pond and a timber cottage ================= */
function* cottageWorld(E, night) {
  const { U } = E
  const w = base(E, {
    lens: 40, eye: [.3, 2.05, 10.2], look: [.55, 1.95, -3], center: [0, 1, -2], extent: 13, env: night ? .55 : .75,
    sun: night ? { dir: [-.55, .62, -.5], color: 0x9dbcff, power: 1.5, soft: 5 } : { dir: [-.74, .5, .2], color: 0xffd2a0, power: 5.6, soft: 3.5 },
    sky: night ? { top: 0x050b1e, horizon: 0x1a2c4e, disc: 0xdfe8ff, discPower: 9, size: .9993, stars: 1.6, clouds: .25, cloud: 0x2a3a5c } : { top: 0x3f7fc4, horizon: 0xf6d9c0, disc: 0xffd9a8, clouds: .75, cloud: [1.5, 1.32, 1.2], discPower: 20 },
    fog: night ? { color: 0x14223c, sun: 0x44608f, shape: [.02, .1, .5] } : { color: 0xc4c6cf, sun: [1.35, 1.02, .78], shape: [.0085, .1, .5] },
    rim: night ? [.1, .16, .32] : [.26, .22, .2], film: { air: night ? 1.4 : .62, exposure: night ? 1.5 : .72, bloom: night ? .2 : .15, focus: [11, .016], tint: [1.04, 1, .95], cool: night ? [.86, .95, 1.16] : [.95, .97, 1.07], sat: 1.12 }
  })
  const S = w.scene, px = .3, pz = 3.1
  const pond = (x, z) => { const a = Math.atan2(z - pz, x - px), r = Math.hypot((x - px) / 4.6, (z - pz) / 2.5); return r / (1 + .1 * Math.sin(a * 3 + 1) + .06 * Math.sin(a * 5)) }
  const h = (x, z) => .12 + nz(x, z, 1.6) * .5 + nz(x, z, 5, 3) * .1 + step2(-7, -24, z) * 2.6 + step2(7, 18, Math.abs(x)) * 1.3 - (1 - step2(.72, 1.22, pond(x, z))) * 1.05
  S.add(ground(material(U, { tex: 'moss', rim: .15 }), h, { tile: 2.4, center: [0, -8] })); yield
  S.add(ground(material(U, { tex: 'pebble', rim: 0 }), (x, z) => h(x, z) + .05 - step2(.9, 1.04, pond(x, z)) * .3, { size: 12, seg: 90, tile: 1.6, center: [px, pz], keep: (x, z) => pond(x, z) < 1.25 })); yield
  w.mirror = -.12; S.add(water(U, { geometry: new THREE.PlaneGeometry(13, 8, 1, 1).rotateX(-Math.PI / 2).translate(px, 0, pz), y: w.mirror, waves: .035, scale: 1.3, clarity: .75, foam: .035, deep: night ? 0x04141c : 0x123c36, shallow: 0x7fb79a, flow: [.05, .03] })); yield
  const k = new Kit(U, { ...WOODS, glass: glass(0xffa64a, night ? 5 : 2.4), trim: { color: 0xf1e7d2, roughness: .7 }, shutter: { tex: 'wood', size: .9, color: 0x8fb09a }, door: { tex: 'wood', size: 1, color: 0x7fa58c }, pot: { color: 0xa85a3a, roughness: .8 }, rock: { tex: 'rock', size: 1.1 } })
  const H = cottage(k, [4.9, .25, -5.2], -.42); yield
  const r = rng(8)
  for (let i = 0; i < 74; i++) { const a = i / 74 * 6.283 + r() * .1, s = .16 + Math.pow(r(), 2.4) * .62; let q = 1.02 + r() * .1; const x = px + Math.cos(a) * 4.6 * q, z = pz + Math.sin(a) * 2.5 * q; k.put('rock', 'rock', [x, h(x, z) + s * .12, z], [s * 1.3, s * .8, s], { rot: [r(), r() * 6, r()], vary: .35 }) }
  for (let i = 0; i < 9; i++) { const t = i / 8, x = mix(2.4, 4.0, t) + Math.sin(i) * .12, z = mix(.55, -2.6, t); k.put('rock', 'stone', [x, h(x, z) + .02, z], [.72, .14, .6], { rot: [0, i, 0] }) }
  const post = (x, z, y = 1.75) => { const g = h(x, z); k.put('cyl', 'timber', [x, g + y / 2, z], [.08, y, .08]); k.put('box', 'timber', [x + .22, g + y - .06, z], [.62, .05, .05]); return [x + .46, g + y - .42, z] }
  const L1 = post(2.75, .3), L2 = post(-3.5, 1.05, 1.6)
  w.lamp(...L1, 0xff9b45, night ? 15 : 5, 8); w.lamp(...L2, 0xff9b45, night ? 13 : 4, 8); w.lamp(3.1, 1.8, -1.9, 0xffa654, night ? 14 : 4, 9)
  S.add(k.build()); yield
  const boxes = []; for (const [f, x, y, z, len] of k.flowers) for (let i = 0; i < 14; i++) boxes.push(V(x + (r() - .5) * len, y + .02 + r() * .12, z + (r() - .5) * .14).applyMatrix4(f))
  let b = 0; S.add(scatter(U, { count: boxes.length, card: 'blossom', size: .13, colors: [0xff8fae, 0xffffff, 0xffc34d, 0xe06a8c], place: () => { const q = boxes[b++ % boxes.length]; return [q.x, q.y, q.z] }, sss: 0xffb0c0 }))
  S.add(tree(U, { seed: 21, trunk: 1.45, crown: [.6, 3.95, .2], radii: [3.2, 1.75, 2.6], points: 520, at: [[-4.3, .1, -1.6, 1, .4]], card: 'blossom', colors: [0xffffff, 0xfff4f7, 0xffe9f0, 0xffdbe6], sss: 0xb98a94, per: 3, size: .36, spread: .3, lean: .32 })); yield
  S.add(tree(U, { seed: 5, trunk: 2.4, crown: [0, 4.6, 0], radii: [2.2, 2, 2.2], points: 300, at: [[9.6, .8, -9, 1.15, 1], [-10.5, 1, -8.5, 1.25, 2], [1, 1.2, -13.5, 1.2, 4]], card: 'leaf', colors: [0x6f9440, 0x86a94c, 0x5c8238, 0x9dbb58], sss: 0xa8cc50, per: 3, size: .55, spread: .34 })); yield
  const at = []; for (let i = 0; i < 80; i++) { const x = (r() - .5) * 52, z = -14 - r() * 18; at.push([x, h(x, z) - .2, z, 6.5 + r() * 5.5]) }
  S.add(conifers(U, { at })); yield
  const inv = H.clone().invert(), free = (x, z) => { const q = V(x, 0, z).applyMatrix4(inv); return pond(x, z) > 1.07 && !(Math.abs(q.x) < 3.1 && q.z > -2.2 && q.z < 4.6) && !(Math.abs(x - mix(2.4, 4, (.55 - z) / 3.15)) < .42 && z < .9 && z > -2.9) }
  S.add(grass(U, { count: 7600, height: .36, width: .0075, blades: 8, colors: [0x5f8a2c, 0x7aa238, 0x4d7526, 0x93b04a, 0xa3a653], place: q => { const z = 8.8 - Math.pow(q(), .72) * 21, x = (q() - .5) * (10 + (9 - z) * 1.15); return free(x, z) && [x, h(x, z) - .02, z, 1 + (z > 5.2 ? .35 : 0)] } })); yield
  S.add(scatter(U, { count: 620, card: 'blossom', size: .085, colors: [0xffffff, 0xffe27a, 0xf4a6c0, 0xb9a4ec, 0xffffff], place: q => { const z = 8 - q() * 13, x = (q() - .5) * (10 + (9 - z)); return free(x, z) && [x, h(x, z) + .2 + q() * .14, z] }, wind: .04, sss: 0xffd0d8 }))
  S.add(scatter(U, { count: 700, card: 'petal', flat: true, size: .075, seed: 4, colors: [0xffd5e0, 0xffc0d2, 0xffecf1], place: q => { const a = q() * 7, d = Math.sqrt(q()) * 4.4, x = -3.6 + Math.cos(a) * d, z = -1.2 + Math.sin(a) * d; return pond(x, z) > 1.05 ? [x, h(x, z) + .05, z] : [x, w.mirror + .015, z] } }))
  S.add(falling(U, { count: 190, card: 'petal', size: .085, colors: [0xffe0e9, 0xffc6d6, 0xffffff], area: [15, 6.2, 13], center: [-1, 0, 2], sss: 0xffb0c6, speed: .42 }))
  S.add(motes(U, night ? { count: 130, color: [1.6, 2.6, .5], area: [15, 2.6, 13], center: [0, .2, 1], size: 9, blink: true } : { count: 150, color: [.5, .4, .24], area: [14, 5, 12], center: [0, 0, 3], size: 3 }))
  w.float(floats(U, 'cottage', [[...L1, .33, true], [...L2, .33, true], [-2.2, 4.3, 1.5, .42], [2.3, 4.7, -.5, .4], [-5.4, 5.2, -3, .5], [5.6, 5.1, 0, .42], [.4, 5.9, -5, .5], [-6.2, 2.7, 2, .34], [7.2, 3.2, 1, .36], [3.4, 3.3, 3.6, .26]], night, { grow: true }))
  return w.finish()
}

/* ================= Autumnal: maples, a stream and a tiered pavilion ================= */
function* autumnWorld(E, night) {
  const { U } = E
  const w = base(E, {
    lens: 40, eye: [-.4, 1.9, 10.4], look: [.1, 2.35, -3], center: [0, 1.5, -2], extent: 13.5, env: night ? .5 : .7,
    sun: night ? { dir: [.5, .58, -.62], color: 0x9fb8ff, power: 1.6, soft: 5 } : { dir: [.42, .34, -.72], color: 0xffb066, power: 6.4, soft: 3 },
    sky: night ? { top: 0x070a1c, horizon: 0x27284a, disc: 0xe6ebff, discPower: 9, size: .9992, stars: 1.4, clouds: .3, cloud: 0x34345a } : { top: 0x5d8fc4, horizon: 0xf6cfa2, disc: 0xffc27a, clouds: .7, cloud: [1.6, 1.24, .95], discPower: 22 },
    fog: night ? { color: 0x1c1e38, sun: 0x55618f, shape: [.024, .1, .45] } : { color: 0xb5a08c, sun: [1.7, .98, .48], shape: [.0125, .1, .42] },
    rim: night ? [.12, .14, .3] : [.32, .2, .11], film: { air: night ? 1.5 : .72, exposure: night ? 1.5 : .74, bloom: night ? .2 : .17, focus: [12, .016], tint: [1.06, 1, .92], cool: night ? [.88, .94, 1.15] : [.97, .97, 1.05], sat: 1.1 }
  })
  const S = w.scene, cx = z => -.9 + Math.sin(z * .34 + .4) * 1.5 + z * .12
  const bed = (x, z) => Math.abs(x - cx(z)) / (1.05 + .25 * Math.sin(z * .9))
  const h = (x, z) => .15 + nz(x, z, 1.6, 2) * .55 + nz(x, z, 5, 4) * .12 + step2(-8, -24, z) * 3 + step2(6, 17, Math.abs(x)) * 1.8 - (1 - step2(.55, 1.5, bed(x, z))) * .8
  S.add(ground(material(U, { tex: 'litter', rim: .2 }), h, { tile: 2, center: [0, -8] })); yield
  S.add(ground(material(U, { tex: 'pebble', rim: 0 }), (x, z) => h(x, z) + .05 - step2(.8, 1.05, bed(x, z)) * .3, { size: 26, seg: 120, tile: 1.5, center: [0, -2], keep: (x, z) => bed(x, z) < 1.7 })); yield
  w.mirror = -.14; S.add(water(U, { geometry: new THREE.PlaneGeometry(9, 26, 1, 1).rotateX(-Math.PI / 2).translate(-1, 0, -2), y: w.mirror, waves: .06, scale: 1.7, clarity: .8, foam: .06, deep: night ? 0x0a1420 : 0x2a2f22, shallow: 0xa58f5c, flow: [.05, .5] })); yield
  const k = new Kit(U, { ...WOODS, glass: glass(0xff9a3c, night ? 4.5 : 2.2, .6), rock: { tex: 'rock', size: 1.2 } })
  k.hang = []; pavilion(k, [4, .35, -4.6], -.5, { size: 3.5, tiers: 2 }); yield
  const hung = k.hang.map(q => [q.x, q.y - .45, q.z, .3, true])
  const r = rng(14)
  for (let i = 0; i < 90; i++) { const z = 9 - r() * 20, sd = r() < .5 ? -1 : 1, x = cx(z) + sd * (1.05 + .25 * Math.sin(z * .9)) * (1.05 + r() * .35), s = .15 + Math.pow(r(), 2.6) * .8; k.put('rock', 'rock', [x, h(x, z) + s * .1, z], [s * 1.3, s * .8, s], { rot: [r(), r() * 6, r()], vary: .4 }) }
  for (let i = 0; i < 6; i++) { const z = 1.6 + Math.sin(i) * .15, x = cx(z) + (i - 2.5) * .62; k.put('rock', 'stone', [x, -.12, z], [.66, .3, .6], { rot: [0, i * 1.3, 0] }) }
  for (let i = 0; i < 10; i++) { const t = i / 9, x = mix(1.3, 3.1, t) + Math.sin(i * 1.7) * .1, z = mix(1.5, -1.8, t); k.put('rock', 'stone', [x, h(x, z) + .03, z], [.78, .16, .6], { rot: [0, i * .8, 0] }) }
  const A = [-4.4, 3.9, .6], Bp = [2.6, 4.2, -1.6]                       // a string of lanterns between the trees
  for (let i = 1; i < 6; i++) { const t = i / 6; hung.push([mix(A[0], Bp[0], t), mix(A[1], Bp[1], t) - Math.sin(t * Math.PI) * .95, mix(A[2], Bp[2], t), .33, true]) }
  for (let i = 0; i < 24; i++) { const t = (i + .5) / 24, y = mix(A[1], Bp[1], t) - Math.sin(t * Math.PI) * .95 + .52; k.put('cyl', 'timber', [mix(A[0], Bp[0], t), y, mix(A[2], Bp[2], t)], [.014, .33, .014], { rot: [0, Math.atan2(-(Bp[2] - A[2]), Bp[0] - A[0]), Math.PI / 2 - Math.cos(t * Math.PI) * .4 + .04] }) }
  w.lamp(-1.2, 2.7, -.3, 0xff8a34, night ? 20 : 7, 9); w.lamp(4, 1.9, -4.4, 0xff9a40, night ? 24 : 9, 8); w.lamp(2, 2.2, -2.2, 0xff8a34, night ? 12 : 4, 7)
  S.add(k.build()); yield
  const reds = [0xd9481c, 0xe8702a, 0xc23214, 0xf09a34], golds = [0xf0a832, 0xe88a26, 0xf4c552, 0xd9691f]
  S.add(tree(U, { seed: 33, trunk: 1.9, crown: [.5, 4.35, .2], radii: [3, 1.8, 2.5], points: 520, at: [[-5, .1, -.8, 1.08, .2]], card: 'maple', colors: reds, sss: 0xb05a24, per: 3, size: .5, spread: .28, lean: .28 })); yield
  S.add(tree(U, { seed: 47, trunk: 2.5, crown: [0, 5, 0], radii: [2.5, 2.1, 2.4], points: 330, at: [[7.6, .7, -1.8, 1.05, 0], [-9.5, 1.4, -8, 1.3, 2], [.4, 1.3, -11.5, 1.25, 4], [10.5, 2.2, -10.5, 1.3, 1], [-4, 1.8, -14.5, 1.35, 5]], card: 'maple', colors: golds, sss: 0xb07a2c, per: 3, size: .5, spread: .34 })); yield
  const at = []; for (let i = 0; i < 70; i++) { const x = (r() - .5) * 52, z = -16 - r() * 17; at.push([x, h(x, z) - .2, z, 7 + r() * 5.5]) }
  S.add(conifers(U, { at, colors: [0x4d4a2a, 0x5c5230, 0x3b4128] })); yield
  const free = (x, z) => bed(x, z) > 1.55 && Math.hypot(x - 4, z + 4.6) > 3.4
  S.add(grass(U, { count: 5200, height: .34, width: .0075, blades: 7, colors: [0xa8853c, 0xc29a48, 0x8a7a38, 0xb56f30, 0x7c7a3a, 0x6f7a3c], sss: 0xa88a40, place: q => { const z = 9 - Math.pow(q(), .75) * 16, x = (q() - .5) * (10 + (9 - z) * 1.1); return free(x, z) && nz(x, z, 4, 7) > -.06 && [x, h(x, z) - .02, z, 1.05] } })); yield
  S.add(scatter(U, { count: 2300, card: 'maple1', flat: true, size: .17, colors: [...reds, ...golds], place: q => { const z = 9.4 - Math.pow(q(), .8) * 15, x = (q() - .5) * (9 + (9 - z)); return bed(x, z) > 1.1 ? [x, h(x, z) + .035 + q() * .03, z] : q() < .12 && [x, w.mirror + .012, z] } }))
  S.add(falling(U, { count: 170, card: 'maple1', size: .15, colors: [...reds, ...golds], area: [16, 7, 14], center: [0, 0, 1.5], sss: 0xff8a30, speed: .55 }))
  S.add(motes(U, night ? { count: 80, color: [2.4, 1.5, .3], area: [14, 2.6, 12], center: [0, .2, 1], size: 8, blink: true } : { count: 170, color: [.8, .45, .16], area: [14, 5.5, 13], center: [0, 0, 2], size: 3 }))
  w.float(floats(U, 'autumn', [...hung, [-2.6, 5.2, .5, .42], [1.6, 5.6, -3, .5], [-5.6, 4.1, 1.5, .4], [5.8, 4.9, .4, .42], [-.4, 6.5, -6, .55], [6.6, 2.9, 2, .34], [-6.4, 2.5, 2.6, .34], [3.2, 3.6, 3.4, .26]], night, { grow: true }))
  return w.finish()
}

/* ================= Ocean: a lighthouse cove with clear shallows ================= */
function* oceanWorld(E, night) {
  const { U } = E
  const w = base(E, {
    lens: 44, eye: [-1, 2.6, 11.8], look: [.7, 2.75, -6], center: [1, 1, -2], extent: 17, env: night ? .55 : .85, drift: .6,
    sun: night ? { dir: [-.36, .4, -.8], color: 0xa9c4ff, power: 2, soft: 5 } : { dir: [-.55, .46, -.56], color: 0xfff0d6, power: 5, soft: 2.6 },
    sky: night ? { top: 0x040a1a, horizon: 0x18305a, disc: 0xeaf0ff, discPower: 10, size: .9991, stars: 1.7, clouds: .35, cloud: 0x30466e } : { top: 0x1c62b4, horizon: 0xb4d6ea, disc: 0xffeccd, clouds: .5, cloud: [1.45, 1.42, 1.38], discPower: 24 },
    fog: night ? { color: 0x12243f, sun: 0x4c6b9c, shape: [.012, 0, .22] } : { color: 0xa3c8de, sun: [1.15, 1.08, .96], shape: [.0048, 0, .2] },
    rim: night ? [.1, .17, .34] : [.3, .36, .42], film: { air: night ? .12 : .16, exposure: night ? 1.5 : .7, bloom: night ? .2 : .12, focus: [14, .009], tint: [1.02, 1, .97], cool: night ? [.84, .95, 1.18] : [.94, 1, 1.06], sat: 1.12 }
  })
  const S = w.scene, HX = 6.4, HZ = -10.5
  const h = (x, z) => {                                                 // beach on the right, cove on the left, rocky headland behind
    const shore = x * .32 + (z - 3.6) * .3 + nz(x, z, 1.1, 2) * 1.8, beach = clamp(shore * .3 - .1, -2.6, 1.5), hd = Math.hypot((x - HX) / 5.4, (z - HZ) / 4.4) + nz(x, z, 2.2, 5) * .5
    return Math.max(beach, mix(2.7 + nz(x, z, 3, 6) * .9, -3, step2(.45, 1.15, hd))) + nz(x, z, 6, 3) * .06
  }
  S.add(ground(material(U, { tex: 'sand', rim: .1 }), h, { size: 44, seg: 170, tile: 2.6, center: [0, -4] })); yield
  S.add(ground(material(U, { tex: 'rock', rim: .3 }), (x, z) => h(x, z) + step2(.5, 1.3, h(x, z)) * .12 - .06, { size: 18, seg: 120, tile: 2.4, center: [HX, HZ], keep: (x, z) => h(x, z) > .1 || Math.hypot(x - HX, z - HZ) < 6.5 })); yield
  const sea = new THREE.PlaneGeometry(1, 1, 200, 200), sp = sea.attributes.position   // vertices crowd towards the camera
  for (let i = 0; i < sp.count; i++) { const a = sp.getX(i) * 2, b = sp.getY(i) + .5; sp.setXYZ(i, a * (9 + Math.pow(b, 2.6) * 130), 0, 12 - Math.pow(b, 2.6) * 140) }
  w.mirror = 0; S.add(water(U, { geometry: sea, y: 0, waves: .11, scale: .85, swell: .09, clarity: .32, foam: .3, deep: night ? 0x05172e : 0x06506e, shallow: night ? 0x2f6f86 : 0x4fd0c8, flow: [.12, .22], caustics: 1.4 })); yield
  const k = new Kit(U, { ...WOODS, grey: { tex: 'grey', size: 1.6 }, glass: glass(0xffb45c, night ? 5 : 1.2), door: { tex: 'wood', size: 1, color: 0x7f9db8 }, rock: { tex: 'rock', size: 1.5 }, lamp: { color: 0x443322, emissive: 0xffd08a, emissiveIntensity: night ? 16 : 5, glow: true, roughness: .2 }, lampion: paper(0xffa04a, night ? 6 : 2) })
  const top = h(HX, HZ); lighthouse(k, [HX, top - .15, HZ], 4.9)
  const r = rng(6)
  for (let i = 0; i < 26; i++) { const z = 1.6 - i * .27, x = 3.4 - i * .3; k.put('box', 'grey', [x, .72 + r() * .015, z], [1.75, .06, .36], { rot: [0, .83, 0], vary: .35 }) }
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const t = i / 6 * 6.6, x = 3.4 - t * 1.11 + s * .6, z = 1.6 - t + s * .55; k.put('cyl', 'grey', [x, -.35, z], [.15, 2.5 + (i % 2) * .5, .15], { vary: .3 }) }
  for (const [x, z] of [[-3.55, -4.2], [.05, -1.9]]) { k.put('cyl', 'timber', [x, 1.55, z], [.07, 1.7, .07]); k.put('paper', 'lampion', [x, 2.32, z], [.28, .34, .28], { vary: 0 }) }
  w.lamp(-3.5, 2.2, -4.1, 0xffa04a, night ? 12 : 3, 7); w.lamp(.1, 2.2, -1.8, 0xffa04a, night ? 12 : 3, 7); w.lamp(HX - .8, top + 6.2, HZ + 1.6, 0xffc070, night ? 26 : 5, 12)
  for (let i = 0; i < 70; i++) { const a = r() * 6.28, d = .82 + r() * .4, x = HX + Math.cos(a) * 5.4 * d, z = HZ + Math.sin(a) * 4.4 * d, s = .5 + Math.pow(r(), 2) * 1.8; if (z > HZ - 3) k.put('rock', 'rock', [x, Math.max(-.3, h(x, z)) + s * .05, z], [s * 1.2, s * .9, s], { rot: [r(), r() * 6, r()], vary: .4 }) }
  for (let i = 0; i < 40; i++) { const x = -7 + r() * 13, z = 9 - r() * 8, s = .1 + Math.pow(r(), 4) * .9; if (h(x, z) < .35) k.put('rock', 'rock', [x, h(x, z) + s * .1, z], [s * 1.4, s * .7, s], { rot: [r(), r() * 6, r()], vary: .4 }) }
  S.add(k.build()); yield
  S.add(grass(U, { count: 2600, height: .62, width: .007, blades: 9, colors: [0x9aa35a, 0xb8b06a, 0x7f9150, 0xcdbf7e], sss: 0xd8d880, place: q => { const x = 1 + q() * 11, z = 9 - q() * 13; return h(x, z) > .55 && nz(x, z, 4, 9) > -.03 && [x, h(x, z) - .03, z, .9] } }))
  S.add(grass(U, { count: 1500, height: .3, width: .009, blades: 9, seed: 7, colors: [0x6d8c3e, 0x86a04a, 0x5a7a36], place: q => { const a = q() * 7, d = Math.sqrt(q()), x = HX + Math.cos(a) * 3.2 * d, z = HZ + Math.sin(a) * 2.8 * d; return h(x, z) > 1.7 && [x, h(x, z) + .06, z] } })); yield
  S.add(motes(U, night ? { count: 90, color: [.5, 1.5, 1.8], area: [15, .5, 14], center: [-3, .05, 0], size: 6, blink: true } : { count: 60, color: [.35, .36, .36], area: [16, 5, 12], center: [0, 0, 3], size: 2 }))
  if (night) {                                                          // the light sweeps round
    const beam = new THREE.Mesh(new THREE.ConeGeometry(2.6, 26, 28, 1, true).translate(0, -13, 0).rotateZ(Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vU;varying vec3 vN,vP;void main(){vU=uv;vN=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);vP=p.xyz;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec2 vU;varying vec3 vN,vP;void main(){float f=pow(abs(dot(normalize(vN),normalize(vP))),2.);gl_FragColor=vec4(vec3(1.,.82,.5)*f*pow(vU.y,2.5)*.5,1.);}' }))
    beam.position.set(HX, top + 6.2, HZ); beam.layers.set(1); beam.frustumCulled = false; S.add(beam); w.tick = t => { beam.rotation.y = t * .25 }
  }
  w.float(floats(U, 'ocean', [[-3.6, 3.3, 3, .5], [-1.4, 4.7, .5, .62], [2.2, 4.1, 2.6, .44], [-6.4, 4.4, 0, .7], [4.8, 3.3, 3.8, .36], [-5.2, 2.2, 5, .34], [.6, 5.9, -2, .8], [-8.4, 5.8, -3, .9], [3.4, 5.4, .4, .5], [.8, 2.6, 6, .24]], night, { grow: true }))
  return w.finish()
}

/* ================= Grand Library: book-lined hall, window light and a golden tree ================= */
function* libraryWorld(E, night) {
  const { U } = E, W2 = 5.2, H = 8, Z0 = -13, Z1 = 11
  const w = base(E, {
    lens: 46, eye: [0, 2.15, 9.6], look: [0, 3.05, -6], center: [0, 2, -4], extent: 13, env: night ? .3 : .42, drift: .35,
    sun: night ? { dir: [.27, .38, -.75], color: 0x8fb0ff, power: 7, soft: 3 } : { dir: [.27, .36, -.75], color: 0xffc98a, power: 22, soft: 2 },
    sky: night ? { top: 0x0a1430, horizon: 0x2b4478, disc: 0xe6ecff, discPower: 6, size: .9992, stars: 1.5, clouds: .3, cloud: 0x3d5484 } : { top: 0x9fc0dc, horizon: [2.6, 2.1, 1.5], ground: [.9, .7, .5], disc: 0xffd9a0, clouds: .6, cloud: [2.6, 2.3, 1.9], discPower: 20 },
    fog: night ? { color: 0x0c0e18, sun: 0x2c3a5c, shape: [.012, 0, .12] } : { color: 0x3a2718, sun: [.7, .45, .24], shape: [.012, 0, .12] },
    rim: night ? [.05, .08, .17] : [.2, .13, .07], film: { air: night ? 2.4 : 1.25, ao: .8, exposure: night ? 1.35 : .95, bloom: .2, focus: [12, .012], tint: [1.05, 1, .93], cool: night ? [.86, .95, 1.16] : [1, .97, 1.02], sat: 1.06, vignette: .55 }
  })
  const S = w.scene, L = Z1 - Z0
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(W2 * 2, L).rotateX(-Math.PI / 2), material(U, { tex: 'floor', mirror: true, rim: 0 })); fl.position.z = (Z0 + Z1) / 2; fl.receiveShadow = true
  const uv = fl.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * L / 2.6, uv.getX(i) * W2 * 2 / 2.6)
  S.add(fl); w.mirror = 0; w.mirrorHide.push(fl); yield
  const k = new Kit(U, { ...WOODS, timber: { tex: 'timber', size: 1.8 }, book: { tex: 'leather', size: .22, rim: .5 }, pane: { color: 0x111111, metalness: .6, roughness: .5 }, globe: { color: 0x3d5a5c, roughness: .35 }, rug: { tex: 'leather', size: .5, color: 0x7a1f1c }, flame: { color: 0, emissive: 0xffa040, emissiveIntensity: 26, glow: true }, wax: { color: 0xf0e2c4, emissive: 0xff9a40, emissiveIntensity: .35, roughness: .5, glow: true } })
  for (const s of [-1, 1]) {
    const side = y => new THREE.Matrix4().makeRotationY(-s * Math.PI / 2).setPosition(s * W2, y, s > 0 ? Z0 : Z1)
    bookWall(k, side(0), L, 3.7); yield
    bookWall(k, side(4.05), L, 3.4); yield
    k.put('box', 'timber', [s * (W2 - .75), 3.9, (Z0 + Z1) / 2], [1.5, .22, L]); k.put('box', 'gold', [s * (W2 - 1.5), 3.9, (Z0 + Z1) / 2], [.03, .1, L])     // balcony
    for (let z = Z0 + .4; z < Z1; z += .22) k.put('taper', 'timber', [s * (W2 - 1.42), 4.42, z], [.06, .82, .06])
    k.put('box', 'timber', [s * (W2 - 1.42), 4.86, (Z0 + Z1) / 2], [.14, .09, L])
    for (let z = Z0 + 2; z < Z1; z += 4.4) { k.put('cyl', 'timber', [s * (W2 - 1.4), 1.9, z], [.26, 3.8, .26]); k.put('box', 'timber', [s * (W2 - 1.4), .2, z], [.46, .4, .46]); k.put('box', 'gold', [s * (W2 - 1.4), 3.66, z], [.44, .14, .44]) }
  }
  for (let z = Z0 + 2; z < Z1; z += 4.4) { k.put('box', 'timber', [0, H - .2, z], [W2 * 2, .4, .34]); for (const s of [-1, 1]) k.put('box', 'timber', [s * (W2 - .9), H - .95, z], [2, .2, .24], { rot: [0, 0, s * .7] }) }
  k.put('box', 'timber', [0, H + .1, (Z0 + Z1) / 2], [W2 * 2, .2, L])
  const wall = (x, y, a, b) => k.put('box', 'stone', [x, y, Z0], [a, b, .6])       // end wall: three lancets with leaded panes
  for (const [x, ww, hh] of [[0, 2.5, 6.9], [-3.1, 1.5, 5.7], [3.1, 1.5, 5.7]]) {
    const y0 = 1.1, spring = hh - ww / 2
    k.put('arch', 'stone', [x, spring, Z0], [ww * 1.19, ww * .95, .6]); wall(x, y0 / 2, ww * 1.2, y0); wall(x, (H + spring + ww * .95) / 2, ww * 1.19, H - spring - ww * .95)
    for (let i = 1; i < ww / .42; i++) k.put('box', 'pane', [x - ww / 2 + i * .42, (y0 + hh) / 2, Z0], [.035, hh - y0, .06])
    for (let y = y0 + .55; y < hh; y += .55) k.put('box', 'pane', [x, y, Z0], [ww, .035, .06])
    k.put('box', 'stone', [x, y0, Z0 + .2], [ww + .3, .14, .7])
  }
  for (const s of [-1, 1]) { wall(s * 1.93, H / 2, .88, H); wall(s * 4.6, H / 2, 1.3, H); for (let i = 0; i < 5; i++) k.put('cyl', 'stone', [s * (1.62 + (i % 2) * .6), H / 2, Z0 + .3], [.12, H, .12]) }
  yield
  k.put('cyl', 'stone', [0, .22, -6.2], [4, .44, 4]); k.put('cyl', 'stone', [0, .46, -6.2], [3.6, .1, 3.6])                  // planter of the golden tree
  const r = rng(3)
  for (const [x, z, a] of [[-2.35, 1.2, .25], [2.5, -.6, -.2]]) {                                                            // reading desks
    const f = new THREE.Matrix4().makeRotationY(a).setPosition(x, 0, z), P = (s, m, p, d, o) => k.put(s, m, p, d, { ...o, frame: f })
    P('box', 'wood', [0, .8, 0], [1.9, .07, .95]); P('box', 'timber', [0, .7, 0], [1.75, .14, .82]); for (const i of [-1, 1]) for (const j of [-1, 1]) P('taper', 'timber', [i * .8, .35, j * .36], [.1, .7, .1])
    let y = .835; for (let i = 0; i < 5; i++) { const t = .05 + r() * .035; P('box', 'book', [.62, y + t / 2, .1], [.34, t, .25], { rot: [0, r() - .5, 0], tint: [0x6b1f1a, 0x23345c, 0x7a5a2e, 0x1f3d2b, 0x51243f][i], vary: .3 }); y += t }
    P('box', 'book', [-.12, .85, .08], [.3, .03, .42], { rot: [0, .1, .07], tint: 0xe8d9b8 }); P('box', 'book', [.18, .85, .05], [.3, .03, .42], { rot: [0, .1, -.07], tint: 0xe8d9b8 })
    for (const [cx, ch] of [[-.7, .3], [-.58, .2]]) { P('cyl', 'gold', [cx, .85, -.2], [.15, .03, .15]); P('cyl', 'wax', [cx, .86 + ch / 2, -.2], [.055, ch, .055]); P('ball', 'flame', [cx, .9 + ch, -.2], [.022, .06, .022], { vary: 0 }) }
  }
  const gx = -2.7, gz = -3.2; k.put('ball', 'globe', [gx, 1.2, gz], [1, 1, 1]); k.put('cyl', 'timber', [gx, .35, gz], [.12, .7, .12]); k.put('cyl', 'timber', [gx, .05, gz], [.7, .1, .7]); k.put('cyl', 'gold', [gx, 1.2, gz], [1.16, .035, 1.16], { rot: [.4, 0, 0] })
  k.put('box', 'rug', [0, .012, 2.2], [2.5, .02, 14]); for (const s of [-1, 1]) k.put('box', 'gold', [s * 1.13, .024, 2.2], [.05, .004, 14])
  w.float(floats(U, 'library', Array.from({ length: 15 }, () => { const x = (r() - .5) * 6.4, z = 5 - r() * 15, y = 3.7 + r() * 2.8; return [x, y, z, .24 + r() * .12] }), night))
  w.lamp(-3, 1.5, 1, 0xff9a44, 13, 7); w.lamp(1.9, 1.5, -.8, 0xff9a44, 13, 7); w.lamp(0, 4.6, -1.5, 0xffa656, 34, 13); w.lamp(0, 3.4, 5.5, 0xffa656, 18, 10)
  S.add(k.build()); yield
  S.add(tree(U, { seed: 61, trunk: 1.3, crown: [.1, 3.5, .2], radii: [2.5, 1.5, 2.1], points: 480, at: [[0, .45, -6.2, 1, 0]], card: 'leaf', colors: [0xf2b63a, 0xe89a2a, 0xffd36a, 0xd98a24], sss: 0xc08030, per: 3, size: .3, spread: .26, lean: .2 })); yield
  S.add(scatter(U, { count: 420, card: 'petal', flat: true, size: .11, colors: [0xf2b63a, 0xe89a2a, 0xffd36a], place: q => { const a = q() * 7, d = Math.sqrt(q()) * 4.3; return Math.abs(Math.cos(a) * d) < 4 && [Math.cos(a) * d, d < 1.85 ? .53 : .035, -6 + Math.sin(a) * d] } }))
  S.add(falling(U, { count: 46, card: 'petal', size: .1, colors: [0xf2b63a, 0xffd36a], area: [6, 6, 8], center: [0, 0, -4.5], sss: 0xffb040, speed: .3 }))
  S.add(motes(U, { count: 260, color: night ? [.5, .6, 1] : [1.1, .75, .4], area: [8.5, 6.5, 18], center: [0, .2, -1], size: 2.6 }))
  return w.finish()
}

const BUILD = { library: libraryWorld, autumn: autumnWorld, ocean: oceanWorld, cottage: cottageWorld, girl: girlWorld }
/** Builds a world a slice at a time. */
export async function buildWorld(engine, theme, night, alive = () => true) {
  if (theme === 'girl') await document.fonts.load('600 62px Caveat').catch(() => {})      // its notes are handwritten
  const g = BUILD[theme](engine, night)
  for (;;) { const s = g.next(); if (s.done) return s.value; await new Promise(r => setTimeout(r)); if (!alive()) return null }
}
