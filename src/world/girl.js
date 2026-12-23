/* ================= I'm Just a Girl: a sunny pink desk by the window ================= */
import * as THREE from 'three'
import { base } from './base'
import { material } from './material'
import { Kit } from './grammar'
import { tree, scatter, falling, motes } from './plants'
import { rng } from './textures'
import { sheet, bowGeometry, heartGeometry, tulipGeometry, tubeGeometry, leafGeometry, lathe, canvasMap, heartPath, wallpaper, noteMap } from './props'

export const PINKS = [0xf7b3c6, 0xf08fae, 0xfcd3de, 0xe8759b]
export const satin = c => ({ color: c, roughness: .34, metalness: .12, rim: 1.6, side: THREE.DoubleSide, sss: 0xff9ab8 })
/** Heart balloons drifting on their strings. */
export function balloons(U, at, night, facing = () => 0) {
  const g = new THREE.Group(), geo = heartGeometry(.3), str = new THREE.CylinderGeometry(.006, .006, 1.6, 4).translate(0, -1.3, 0)
  at.forEach(([x, y, z, s], i) => {
    const b = new THREE.Group(), m = new THREE.Mesh(geo, material(U, { color: PINKS[i % 4], roughness: .16, metalness: .25, rim: 1.4, emissive: PINKS[i % 4], emissiveIntensity: night ? .22 : .04 })); m.castShadow = true
    b.add(m, new THREE.Mesh(str, material(U, { color: 0xffffff }))); b.scale.setScalar(s); b.userData.p = [x, y, z, facing(x, z)]; g.add(b)
  })
  g.userData.tick = t => g.children.forEach((b, i) => { const [x, y, z, yaw] = b.userData.p; b.position.set(x + Math.sin(t * .31 + i * 2) * .14, y + Math.sin(t * .47 + i * 1.7) * .16, z); b.rotation.set(0, yaw + Math.sin(t * .23 + i) * .45, Math.sin(t * .4 + i * 2) * .07) })
  return g
}

export function* girlWorld(E, night) {
  const { U } = E, r = rng(23), Z = -5
  const w = base(E, {
    lens: 36, eye: [0, 4.1, 12.6], look: [0, 2.6, 0], center: [0, 2, -1], extent: 10, env: night ? .36 : .62, drift: .4,
    sun: night ? { dir: [.3, .5, -.75], color: 0xc4a8ff, power: 4, soft: 4 } : { dir: [.36, .5, -.72], color: 0xffd8c4, power: 13, soft: 2.4 },
    sky: night ? { top: 0x1c1038, horizon: 0x7a3f78, disc: 0xffe4f4, discPower: 7, size: .9991, stars: 1.6, clouds: .45, cloud: 0x8a5088 } : { top: 0xe88fb4, horizon: [1.6, 1, 1.12], ground: [1.15, .68, .8], disc: 0xffe0d0, clouds: .75, cloud: [1.9, 1.55, 1.6], discPower: 14 },
    fog: night ? { color: 0x2a1430, sun: 0x6a3a6c, shape: [.006, 0, .2] } : { color: 0xe0a0b4, sun: [1, .66, .7], shape: [.0022, 0, .2] },
    rim: night ? [.2, .09, .2] : [.2, .11, .14], film: { air: night ? .8 : .22, ao: .85, exposure: night ? 1.25 : .84, bloom: .13, focus: [13, .02], tint: [1.03, .99, 1], cool: night ? [1, .92, 1.1] : [1.02, .98, 1.02], sat: 1.16, vignette: .34 }
  })
  const S = w.scene, add = (g, m, p = [0, 0, 0], s = 1, rot) => { const q = new THREE.Mesh(g, m.isMaterial ? m : material(U, m)); q.position.set(...p); Array.isArray(s) ? q.scale.set(...s) : q.scale.setScalar(s); if (rot) q.rotation.set(...rot); q.castShadow = q.receiveShadow = true; S.add(q); return q }
  const k = new Kit(U, {
    white: { tex: 'white', color: 0xfff3f4, size: 2.4 }, pink: { color: 0xf3a5bb, roughness: .55 }, rose: { color: 0xe27a9c, roughness: .5 }, cream: { color: 0xfff1ea, roughness: .7 }, gold: { color: 0xe3a98c, metalness: 1, roughness: .28 },
    dark: { color: 0x2c2026, roughness: .35 }, lens: { color: 0x1a1420, roughness: .06, metalness: .8 }, satin: satin(0xf59ab6), bulb: { color: 0, emissive: 0xffc9a0, emissiveIntensity: night ? 9 : 3.6, glow: true }, wax: { color: 0xffe3e6, emissive: 0xff9a80, emissiveIntensity: night ? .5 : .12, roughness: .5 }, flame: { color: 0, emissive: 0xffa858, emissiveIntensity: 20, glow: true }, tape: { color: 0xf7b9c8, roughness: .7, transparent: true, opacity: .8 }, pearl: { color: 0xfff4f0, roughness: .18, metalness: .2 }
  })
  /* wall with an arched window */
  const WW = 2.25, y0 = 1, spring = 4.5, wall = new THREE.Shape([[-13, -1], [13, -1], [13, 11], [-13, 11]].map(p => new THREE.Vector2(...p))), hole = new THREE.Path(); hole.moveTo(-WW, y0); hole.lineTo(WW, y0); hole.lineTo(WW, spring); hole.absarc(0, spring, WW, 0, Math.PI, false); hole.lineTo(-WW, y0); wall.holes.push(hole)
  const paper = wallpaper(); paper.repeat.set(1 / 1.9, 1 / 1.9); add(new THREE.ExtrudeGeometry(wall, { depth: .4, bevelEnabled: false, curveSegments: 40 }), { map: paper, roughness: .85, rim: .3 }, [0, 0, Z - .4])
  const arc = (rad, t, d) => add(new THREE.TorusGeometry(rad, t, 10, 48, Math.PI), { color: 0xfff5f4, roughness: .5 }, [0, spring, Z + d])
  arc(WW + .08, .13, .04); arc(WW * .5, .04, -.2)
  for (const s of [-1, 1]) { k.put('box', 'white', [s * (WW + .08), (y0 + spring) / 2, Z + .04], [.26, spring - y0, .24]); k.put('box', 'white', [s * WW / 3, (y0 + spring) / 2 + .4, Z - .2], [.06, spring - y0 + .8, .06]); k.put('box', 'white', [s * 1.12, spring + .95, Z - .2], [.05, 1.6, .05], { rot: [0, 0, -s * .75] }) }
  for (const y of [2.15, 3.3, spring]) k.put('box', 'white', [0, y, Z - .2], [WW * 2, .07, .07])
  k.put('round', 'white', [0, y0 - .06, Z + .25], [WW * 2 + .9, .2, .8])
  yield
  /* sheer curtains, breathing in the breeze */
  const cloth = material(U, { color: 0xfff0f2, roughness: .8, sss: 0xffc4d0, side: THREE.DoubleSide, wind: .035, transparent: true, opacity: .86, rim: .3 })
  for (const s of [-1, 1]) { const c = add(sheet((u, v) => { const y = 6.6 - v * 6.4, tie = Math.exp(-Math.pow((y - 2.5) / .75, 2)), wide = 1.9 - 1.15 * tie; return [s * (3.5 - u * wide + .25 * tie), y, Z + .84 + .13 * Math.sin(u * 34) * (1 - .4 * tie) + .05 * Math.sin(u * 13 + v * 4)] }, 90, 40), cloth); c.receiveShadow = false; k.put('bow', 'satin', [s * 3.32, 2.55, Z + 1.14], [.62, .62, .62], { rot: [0, 0, s * .08], tint: 0xffd9e2 }) }
  k.put('cyl', 'gold', [0, 6.72, Z + .84], [.09, 8.2, .09], { rot: [0, 0, Math.PI / 2] }); for (const s of [-1, 1]) k.put('heart', 'gold', [s * 4.2, 6.72, Z + .84], [.42, .42, .42])
  k.put('bow', 'satin', [0, 6.85, Z + 1.05], [1.5, 1.5, 1.5], { vary: 0 })
  yield
  /* notes, garland of hearts and fairy lights on the wall */
  const notes = [[['pretty busy', 'dreaming', 'big'], '#f9b6ca'], [['little wins', 'count too'], '#fff0ee'], [['soft heart', 'strong mind'], '#fbd0da'], [['be your own', 'main', 'character'], '#fff0ee'], [['bloom at', 'your own', 'pace'], '#f9b6ca'], [['today:', 'be gentle', 'with you'], '#fde1e6']]
  notes.forEach(([lines, bg], i) => {
    const s = i < 3 ? -1 : 1, x = s * [5.2, 6.9, 5.7][i % 3], y = [5.35, 4.5, 3.05][i % 3], a = [.07, -.06, -.04][i % 3] * s, sz = 1.35
    add(sheet((u, v) => [(u - .5) * sz, (v - .5) * sz * 1.08, .03 + .1 * Math.pow(1 - v, 3) + .02 * Math.sin(u * 3)], 10, 10), { map: noteMap(lines, bg, i + 3), roughness: .9, side: THREE.DoubleSide, rim: .1 }, [x, y, Z + .02], 1, [0, 0, a])
    i % 2 ? k.put('box', 'tape', [x, y + .72, Z + .09], [.62, .2, .01], { rot: [0, 0, a + .1] }) : k.put('ball', 'rose', [x, y + .62, Z + .14], [.15, .15, .15])
  })
  for (const s of [-1, 1]) for (let i = 0; i <= 16; i++) { const u = i / 16, x = s * (4.3 + u * 5.2), y = 7.1 - Math.sin(u * Math.PI * 2 % Math.PI) * .5; i % 4 === 2 ? k.put('heart', 'pink', [x, y - .16, Z + .16], [.3, .3, .3], { tint: PINKS[i % 3] }) : k.put('ball', 'bulb', [x, y - .06, Z + .14], [.09, .12, .09], { vary: 0 }) }
  /* desk */
  k.put('round', 'white', [0, -.16, .6], [17, .32, 9.6]); k.put('box', 'gold', [0, -.16, 5.41], [17, .05, .03])
  const gingham = canvasMap(256, 256, (x, a) => { x.fillStyle = '#fff4f5'; x.fillRect(0, 0, a, a); x.fillStyle = 'rgba(236,120,155,.42)'; for (let i = 0; i < 4; i++) { x.fillRect(i * 64, 0, 32, a); x.fillRect(0, i * 64, a, 32) } }, true); gingham.repeat.set(9, 3.4)
  add(new THREE.PlaneGeometry(10.5, 4).rotateX(-Math.PI / 2), { map: gingham, roughness: .95, rim: 0 }, [0, .012, 2.6], 1, [0, .03, 0])
  yield
  /* tulips in a glass vase with a bow */
  const vx = -4.35, vz = -.5, bloom = tulipGeometry(), stems = [], heads = [], leaves = []
  for (let i = 0; i < 15; i++) { const a = i * 2.4, d = Math.sqrt(i / 15), x = Math.cos(a) * d * 1.15, z = Math.sin(a) * d * .8, y = 3.75 - d * .75 + r() * .35; stems.push([[x * .12, .25, z * .12], [x * .2, 1.7, z * .2], [x, y, z]]); heads.push([x, y - .06, z, a, d]); if (i % 2) leaves.push([x * .25, 1.4 + r() * .5, z * .25, -a, 1.5 + r() * .5]) }
  stems.forEach(s => add(tubeGeometry(s, .045), { color: 0x7fa860, roughness: .5, sss: 0x9cc860 }, [vx, 0, vz]))
  const inst = (geo, mat, list) => { const m = new THREE.InstancedMesh(geo, material(U, mat), list.length), q = new THREE.Object3D(), c = new THREE.Color(); list.forEach(([p, rot, s, col], i) => { q.position.set(...p); q.rotation.set(...rot, 'YXZ'); q.scale.setScalar(s); q.updateMatrix(); m.setMatrixAt(i, q.matrix); m.setColorAt(i, c.set(col)) }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; S.add(m) }
  inst(bloom, { color: 0xffffff, roughness: .5, sss: 0xff9fb4, side: THREE.DoubleSide, rim: .8 }, heads.map(([x, y, z, a, d], i) => [[vx + x, y, vz + z], [0, a, -.0 + 0], .78 + r() * .16, [0xf58aa8, 0xffb3c4, 0xf9a0b8, 0xffd0d8][i % 4]]))
  inst(leafGeometry(), { color: 0xffffff, roughness: .5, sss: 0xa8d070, side: THREE.DoubleSide }, leaves.map(([x, y, z, a, s]) => [[vx + x, y - .5, vz + z], [0, a, 0], s, 0x86b066]))
  const glass = material(U, { color: 0xffe8ee, roughness: .06, metalness: .1, transparent: true, opacity: .3, side: THREE.DoubleSide, rim: 2, depthWrite: false })
  add(lathe([[0, .04], [.5, .04], [.62, .4], [.56, 1.1], [.42, 1.7], [.56, 2.1]]), glass, [vx, 0, vz]).castShadow = false
  add(lathe([[0, .08], [.46, .08], [.58, .42], [.53, 1.05], [0, 1.05]]), { color: 0xf7ccd6, roughness: .1, transparent: true, opacity: .45 }, [vx, 0, vz]).castShadow = false
  k.put('bow', 'satin', [vx + .1, 1.62, vz + .55], [.72, .72, .72], { vary: 0 }); yield
  /* iced strawberry drink */
  const dx = -2.45, dz = 1.5, milk = canvasMap(64, 256, (x, a, b) => { const g = x.createLinearGradient(0, 0, 0, b); g.addColorStop(0, '#fbd5dc'); g.addColorStop(.35, '#f7a9bb'); g.addColorStop(1, '#ec6f92'); x.fillStyle = g; x.fillRect(0, 0, a, b) })
  add(lathe([[0, .06], [.5, .06], [.68, 1.72], [0, 1.72]]), { map: milk, roughness: .25, rim: 1.4, sss: 0xffa0b4 }, [dx, 0, dz]); add(lathe([[0, .02], [.55, .02], [.76, 1.98], [.8, 2]]), glass, [dx, 0, dz]).castShadow = false
  add(new THREE.SphereGeometry(.79, 36, 12, 0, 7, 0, Math.PI / 2), glass, [dx, 1.98, dz], [1, .62, 1]).castShadow = false; add(new THREE.TorusGeometry(.79, .035, 8, 48).rotateX(Math.PI / 2), { color: 0xffeef2, roughness: .2 }, [dx, 1.99, dz])
  for (let i = 0; i < 7; i++) k.put('round', 'pearl', [dx + Math.cos(i * 2.4) * .36, 1.7 + (i % 3) * .07, dz + Math.sin(i * 2.4) * .36], [.3, .3, .3], { rot: [i, i * 2, i], tint: 0xffe6ec })
  k.put('cyl', 'rose', [dx + .2, 2.1, dz - .05], [.11, 2.7, .11], { rot: [0, 0, -.2], tint: 0xffa9c4 }); k.put('bow', 'satin', [dx, 1.05, dz + .68], [.36, .36, .36], { tint: 0xd98aa4 })
  /* coffee to go */
  const cx = 3.95, cz = 1.1, label = canvasMap(1024, 512, (x, a, b) => { x.fillStyle = '#ee94ad'; x.fillRect(0, 0, a, b); x.fillStyle = '#7a3048'; x.textAlign = 'center'; for (const q of [.25, .75]) { x.font = '600 62px Caveat, cursive'; ['one sip', 'one step', 'at a time'].forEach((l, i) => x.fillText(l, a * q, 190 + i * 66)); x.strokeStyle = '#7a3048'; x.lineWidth = 4; heartPath(x, a * q, 385, 34); x.stroke() } })
  add(lathe([[.52, 0], [.8, 2.3]]), { map: label, roughness: .7, rim: .7 }, [cx, .02, cz], 1, [0, -1.95, 0]); add(lathe([[0, 2.3], [.86, 2.3], [.88, 2.42], [.8, 2.46], [.76, 2.68], [.68, 2.74], [.62, 2.68], [0, 2.68]]), { color: 0xf8c9d4, roughness: .35 }, [cx, 0, cz])
  /* little camera, books with a bow, heart box, candle, pearls */
  const cam = new THREE.Matrix4().makeRotationY(-.32).setPosition(1.95, 0, 2.35), P = (s, m, p, d, o) => k.put(s, m, p, d, { ...o, frame: cam })
  P('round', 'pink', [0, .52, 0], [1.75, 1, .5], { vary: 0 }); P('round', 'cream', [0, .52, .02], [1.77, .42, .5], { tint: 0xffdfe6 }); P('round', 'pink', [-.42, 1.06, 0], [.6, .16, .36]); P('cyl', 'gold', [.55, 1.06, 0], [.2, .12, .2])
  for (const [m, d, z] of [['cream', .84, .3], ['gold', .74, .38], ['dark', .64, .44], ['lens', .44, .49]]) P('cyl', m, [.2, .5, z], [d, .2, d], { rot: [Math.PI / 2, 0, 0], vary: 0 }); P('round', 'lens', [-.55, .82, .26], [.3, .16, .03]); P('ball', 'bulb', [.72, .84, .26], [.12, .12, .06])
  let by = 0; [[2.5, .34, 1.7, 0xf6b2c4, .1], [2.25, .28, 1.55, 0xfff0ee, -.12], [2.05, .3, 1.4, 0xe889a6, .05]].forEach(([a, h, d, c, q]) => { k.put('round', 'cream', [5.7, by + h / 2, -1.3], [a, h, d], { rot: [0, q, 0], tint: c, vary: 0 }); k.put('box', 'cream', [5.7, by + h / 2, -1.24], [a * .97, h * .7, d * .98], { rot: [0, q, 0], vary: 0 }); by += h })
  k.put('heart', 'rose', [5.7, by + .52, -1.2], [1.15, 1.1, 1.15], { rot: [-.12, -.2, .05], tint: 0xffb0c6, vary: 0 })
  k.put('cyl', 'pearl', [2.45, .45, -1.3], [.8, .9, .8], { tint: 0xffdbe3 }); k.put('cyl', 'wax', [2.45, .8, -1.3], [.7, .24, .7]); k.put('ball', 'flame', [2.45, 1.06, -1.3], [.06, .2, .06], { vary: 0 })
  for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283; k.put('ball', 'pearl', [-.35 + Math.cos(a) * (.95 + .12 * Math.sin(a * 3)), .06, 3.7 + Math.sin(a) * .42], [.12, .12, .12], { vary: .05 }) }
  /* open diary */
  for (const s of [-1, 1]) add(sheet((u, v) => [s * u * 1.15, .1 + .12 * Math.sin(u * Math.PI * .9) * (1 - u * .3), (v - .5) * -1.55], 16, 2), { color: 0xfff8f4, roughness: .9, side: THREE.DoubleSide }, [-.35, .02, 1.65], 1, [0, .12, 0])
  k.put('round', 'rose', [-.35, .06, 1.65], [2.45, .08, 1.7], { rot: [0, .12, 0] }); k.put('cyl', 'gold', [.35, .3, 1.75], [.07, 1.3, .07], { rot: [Math.PI / 2 - .06, .5, 0] }); k.put('heart', 'rose', [-.95, .27, 1.7], [.3, .3, .1], { rot: [-Math.PI / 2, 0, .1] })
  S.add(k.build()); yield
  const bl = balloons(U, [[-6.9, 5.7, -2.2, .85], [-6.1, 6.7, -2.8, .7], [6.7, 6.2, -2, .9], [7.5, 5.2, -2.6, .75], [1.1, 4.7, -9, .7], [-1.2, 5.6, -10, .6]], night); S.add(bl); w.tick = t => bl.userData.tick(t)
  S.add(tree(U, { seed: 21, trunk: 1.3, crown: [.2, 3.6, .1], radii: [3, 1.8, 2.8], points: 420, at: [[-2.6, -1.6, -13, 1.5, 0], [4.2, -2, -16, 1.6, 2]], card: 'blossom', colors: [0xffffff, 0xffe4ec, 0xffcfdd], sss: 0xc88a9c, per: 3, size: .34, spread: .3, lean: .22 })); yield
  S.add(scatter(U, { count: 90, card: 'petal', flat: true, size: .16, colors: PINKS, place: q => [(q() - .5) * 13, .035, -2.5 + q() * 7] }))
  S.add(falling(U, { count: 50, card: 'petal', size: .13, colors: PINKS, area: [15, 9, 9], center: [0, 0, 0], sss: 0xff9ab4, speed: .3 }))
  S.add(motes(U, { count: 130, color: night ? [1.1, .6, .9] : [1, .75, .7], area: [16, 8, 10], center: [0, .3, 0], size: 3, blink: night }))
  w.lamp(-6, 5.6, -2, 0xffb8a0, night ? 26 : 9, 12); w.lamp(6, 5.6, -2, 0xffb8a0, night ? 26 : 9, 12); w.lamp(0, 5.5, 7, 0xffd8dc, night ? 40 : 42, 20); w.lamp(2.45, 1.5, -1, 0xff9a70, night ? 9 : 3, 6)
  return w.finish()
}
