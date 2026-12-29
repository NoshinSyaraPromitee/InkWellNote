/* The floating things you can pop: paper lanterns, bubbles or heart balloons, depending on the theme.
   Each one bobs in place; a tap pops it, and a new one grows back a few seconds later. */
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { material } from './material'
import { SHAPE } from './grammar'
import { heartGeometry } from './props'

export const PINKS = [0xf7b3c6, 0xf08fae, 0xfcd3de, 0xe8759b]
const PAPER = { library: [0xff9a3c, 0xffb050], autumn: [0xff7a24, 0xff5a1e, 0xffa030], cottage: [0xff9ab0, 0xffc27a, 0xffd8b0] }
const AWAY = 5, GROW = 1.4                                               // seconds until a popped one starts to return, and to reach full size

/** at: [x, y, z, size, hangs] for each float; hanging ones barely move. grow: start small, for scenes whose still picture doesn't show them. */
export function floats(U, theme, at, night, { grow } = {}) {
  const g = new THREE.Group(), hearts = theme === 'girl', sea = theme === 'ocean', colors = hearts ? PINKS : sea ? [0xbfeaff] : PAPER[theme]
  const body = hearts ? heartGeometry(.3) : sea ? new THREE.SphereGeometry(.5, 28, 20) : SHAPE.paper().scale(1, 1.3, 1), r = .55
  const extra = hearts ? new THREE.CylinderGeometry(.006, .006, 1.6, 4).translate(0, -1.3, 0) : sea ? null : mergeGeometries([-1, 1].map(s => new THREE.CylinderGeometry(.2, .2, .04, 16).translate(0, s * .64, 0)))
  const skins = colors.map(c => material(U, hearts ? { color: c, roughness: .16, metalness: .25, rim: 1.4, emissive: c, emissiveIntensity: night ? .22 : .04 }
    : sea ? { color: c, roughness: .04, metalness: .15, transparent: true, opacity: night ? .3 : .34, rim: 5, depthWrite: false, emissive: 0x7fd8ff, emissiveIntensity: night ? .12 : .05 }
      : { color: 0x1a0d06, emissive: c, emissiveIntensity: night ? 5 : 2.6, roughness: .9, lamp: true, glow: true, rim: 0 }))
  const trim = extra && material(U, { color: hearts ? 0xffffff : 0x3a2415, roughness: .8 })
  at.forEach(([x, y, z, s = 1, hangs], i) => {
    const b = new THREE.Group(); b.add(new THREE.Mesh(body, skins[i % skins.length])); if (extra) b.add(new THREE.Mesh(extra, trim))
    b.userData = { p: [x, y, z], s, r: r * s, color: colors[i % colors.length], back: grow && !hangs ? i * .25 : -9, sway: hangs ? .12 : 1 }; g.add(b)     // back: when it starts to grow
  })
  let now = 0, born = 0
  g.userData.tick = (t, cam) => {
    born ||= t; now = t - born
    g.children.forEach((b, i) => {
      const { p: [x, y, z], s, back, hit, sway } = b.userData, yaw = hearts ? Math.atan2(cam.position.x - x, cam.position.z - z) : 0, k = Math.min(1, (now - back) / GROW), puff = now - hit
      b.position.set(x + Math.sin(t * .31 + i * 2) * .16 * sway, y + Math.sin(t * .47 + i * 1.7) * .18 * sway, z)
      b.rotation.set(0, yaw + Math.sin(t * .23 + i) * .35, Math.sin(t * .4 + i * 2) * .07)
      const size = puff < .1 ? 1 + puff * 4 : k > 0 ? 1 - Math.pow(1 - k, 3) : 0                       // a quick swell, then gone
      b.visible = size > 0; b.scale.setScalar(s * Math.max(size, .001))
    })
  }
  const v = new THREE.Vector3()
  /** The float under a point on the screen, or null. Small ones get 32 px of leeway, unless the tap also hits something `behind` it. */
  g.userData.find = (cam, rect, x, y, behind = Infinity) => {
    const f = rect.height / 2 / Math.tan(cam.fov * Math.PI / 360); let best = null
    for (const b of g.children) {
      if (!b.visible || now - b.userData.hit < .1 || now < b.userData.back + GROW * .5) continue
      v.copy(b.position).applyMatrix4(cam.matrixWorldInverse); const d = -v.z; if (d < .3 || d > behind) continue
      const px = b.userData.r * f / d, far = Math.hypot(rect.left + rect.width / 2 + v.x * f / d - x, rect.top + rect.height / 2 - v.y * f / d - y)
      if (far < (behind < Infinity ? px : Math.max(px * 1.2, 32)) && (!best || d < best.d)) best = { b, d, px }
    }
    return best
  }
  /** Pops it and tells the score board. Small and far away is worth more. */
  g.userData.pop = ({ b, px }, x, y) => {
    b.userData.hit = now; b.userData.back = now + AWAY
    dispatchEvent(new CustomEvent('inkwell-pop', { detail: { x, y, points: px < 16 ? 3 : px < 32 ? 2 : 1, color: '#' + new THREE.Color(b.userData.color).getHexString() } }))
  }
  return g
}
