/* Soft, pretty things for "I'm Just a Girl": satin bows, hearts, tulips, drinks, notes. All built from curves. */
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { SHAPE } from './grammar'
import { rng } from './textures'

/** A surface from a function f(u, v) -> [x, y, z], u and v in 0..1. */
export function sheet(f, nu, nv) {
  const pos = [], uv = [], idx = []
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { pos.push(...f(i / nu, j / nv)); uv.push(i / nu, j / nv) }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g
}

/** Satin bow, about 2 wide, facing +z: two puffed loops gathered at the knot and two tails with a swallow-tail cut. */
export function bowGeometry(tail = 1.7) {
  const parts = []
  for (const s of [-1, 1]) {
    parts.push(sheet((u, v) => {                                          // loop: out along the back, round, and home along the front
      const a = u * Math.PI * 2, open = Math.pow(Math.sin(a / 2), .75), q = v * 2 - 1, h = .1 + .46 * open, gather = 1 - open
      const x = .08 + .98 * (1 - Math.cos(a)) / 2 * (1 - .1 * q * q), fold = .055 * Math.sin(q * 8 + s) * gather + .03 * Math.sin(q * 5 + a * 2) * open
      return [s * x, q * h + x * .2 - .02 * Math.abs(q), -.24 * Math.sin(a) * (1 - .25 * q * q) + fold + .02]
    }, 44, 18))
    parts.push(sheet((u, v) => {
      const q = v * 2 - 1, len = tail * (1 - .13 * (1 - Math.abs(q))), y = u * len, wide = .09 + .2 * Math.pow(u, .7)
      return [s * (.05 + y * .34 + .06 * Math.sin(u * 5)) + q * wide * .95, -.04 - y * .93 - q * s * .06, -.02 + .09 * Math.sin(u * 6.5 + s) * u + .05 * Math.sin(q * 5) * (1 - u * .6)]
    }, 30, 10))
  }
  parts.push(sheet((u, v) => { const a = u * Math.PI * 2, b = (v - .5) * Math.PI, r = .17 * Math.pow(Math.max(0, Math.cos(b)), .35) * (1 + .06 * Math.sin(b * 9)); return [Math.cos(a) * r * .85, Math.sin(b) * .2, Math.sin(a) * r * .85 + .03] }, 24, 14))
  return mergeGeometries(parts)
}

const heartShape = () => { const s = new THREE.Shape(); s.moveTo(0, -.52); s.bezierCurveTo(-.2, -.3, -.56, -.08, -.54, .2); s.bezierCurveTo(-.52, .5, -.12, .54, 0, .24); s.bezierCurveTo(.12, .54, .52, .5, .54, .2); s.bezierCurveTo(.56, -.08, .2, -.3, 0, -.52); return s }
/** Puffy heart, about 1 wide. */
export const heartGeometry = (puff = .2) => { const g = new THREE.ExtrudeGeometry(heartShape(), { depth: .02, bevelEnabled: true, bevelSize: puff * .75, bevelOffset: -puff * .75, bevelThickness: puff, bevelSegments: 12, curveSegments: 22 }); g.center(); return g }
SHAPE.bow = () => bowGeometry()
SHAPE.heart = () => heartGeometry()
SHAPE.round = () => new RoundedBoxGeometry(1, 1, 1, 4, .09)

/** Tulip head: six overlapping petals in a closed cup, 1 high. */
export function tulipGeometry() {
  return mergeGeometries([0, 1, 2, 3, 4, 5].map(i => {
    const a0 = i * Math.PI / 3, inner = i % 2 ? .86 : 1
    return sheet((u, v) => {
      const q = v * 2 - 1, half = .72 * Math.pow(Math.sin(Math.PI * Math.min(.985, .1 + u * .9)), .6), a = a0 + q * half
      const r = inner * (.36 * Math.pow(Math.sin(Math.PI * (.12 + u * .62)), .8) * (1 - .1 * q * q)) + .02 * u
      return [Math.cos(a) * r, u * (1 - .1 * q * q) * (.94 + .06 * inner), Math.sin(a) * r]
    }, 14, 8)
  }))
}
export const tubeGeometry = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), 18, r, 7)
/** Long tulip leaf from the origin, bending towards +x. */
export const leafGeometry = () => sheet((u, v) => { const q = v * 2 - 1, w = .16 * Math.sin(Math.PI * Math.pow(u, .75)); return [.55 * u * u + Math.abs(q) * .03, u * 1.0 - .18 * u * u, q * w] }, 16, 6)
export const lathe = (pts, n = 48) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n)

export function canvasMap(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t
}
export const heartPath = (x, cx, cy, s) => { x.beginPath(); x.moveTo(cx, cy + s * .5); x.bezierCurveTo(cx - s * .2, cy + s * .3, cx - s * .56, cy + s * .08, cx - s * .54, cy - s * .2); x.bezierCurveTo(cx - s * .52, cy - s * .5, cx - s * .12, cy - s * .54, cx, cy - s * .24); x.bezierCurveTo(cx + s * .12, cy - s * .54, cx + s * .52, cy - s * .5, cx + s * .54, cy - s * .2); x.bezierCurveTo(cx + s * .56, cy + s * .08, cx + s * .2, cy + s * .3, cx, cy + s * .5) }
/** Wallpaper: soft stripes with little hearts and bows. */
export const wallpaper = () => canvasMap(512, 512, (x, w, h) => {
  x.fillStyle = '#f3b9c9'; x.fillRect(0, 0, w, h); x.fillStyle = '#f9cfda'; for (let i = 0; i < 4; i++) x.fillRect(i * 128, 0, 64, h)
  x.fillStyle = 'rgba(214,92,130,.6)'; x.strokeStyle = 'rgba(206,84,122,.6)'; x.lineWidth = 3
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const cx = i * 128 + 32, cy = j * 128 + (i % 2) * 64 + 32; if ((i + j) % 2) { heartPath(x, cx, cy, 20); x.fill() } else { x.beginPath(); x.ellipse(cx - 9, cy, 9, 6, .4, 0, 7); x.stroke(); x.beginPath(); x.ellipse(cx + 9, cy, 9, 6, -.4, 0, 7); x.stroke(); x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx - 8, cy + 16); x.moveTo(cx, cy); x.lineTo(cx + 8, cy + 16); x.stroke() } }
}, true)
/** A handwritten paper note. */
export const noteMap = (lines, bg, seed = 1) => canvasMap(384, 416, (x, w, h) => {
  const r = rng(seed); x.fillStyle = bg; x.fillRect(0, 0, w, h)
  for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(${r() < .5 ? '255,255,255' : '190,90,120'},${r() * .05})`; x.fillRect(r() * w, r() * h, 2 + r() * 26, 1 + r() * 3) }
  x.fillStyle = '#6b2f42'; x.textAlign = 'center'; x.font = '600 62px Caveat, cursive'; const y0 = h / 2 - (lines.length - 1) * 33
  lines.forEach((l, i) => x.fillText(l, w / 2, y0 + i * 66 - 6)); x.strokeStyle = '#c94f7c'; x.lineWidth = 4; heartPath(x, w / 2, y0 + lines.length * 66 - 26, 32); x.stroke()
})
