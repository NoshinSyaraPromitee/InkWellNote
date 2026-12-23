/* Growing things: space-colonisation trees with instanced blossoms, grass, conifers, falling petals. */
import * as THREE from 'three'
import { rng, mix, clamp } from './textures'
import { material } from './material'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

/** Space colonisation (Runions et al.): attraction points fill the crown; the nearest twig grows towards the
    points it "sees" and points that are reached disappear. Gives natural, non-repeating branching. */
export function growTree({ seed, trunk = 2.2, crown = [0, 4.2, 0], radii = [2.6, 1.8, 2.4], points = 420, step = .2, see = 1.5, kill = .42, max = 1500, lean = .15 }) {
  const r = rng(seed), attract = []
  while (attract.length < points) {
    const p = V(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); if (p.lengthSq() > 1 || p.lengthSq() < .12) continue
    p.y = p.y < 0 ? p.y * .7 : p.y; attract.push({ p: V(crown[0] + p.x * radii[0], crown[1] + p.y * radii[1], crown[2] + p.z * radii[2]), n: 0, d: 1e9 })
  }
  const nodes = [{ p: V(), parent: -1, dir: V(0, 1, 0), kids: 0 }]
  const near = i => { for (const a of attract) { const d = a.p.distanceTo(nodes[i].p); if (d < a.d) { a.d = d; a.n = i } } }
  const add = (parent, dir) => {
    const p = nodes[parent].p.clone().addScaledVector(dir, step); nodes[parent].kids++
    nodes.push({ p, parent, dir, kids: 0 }); near(nodes.length - 1)
  }
  near(0)
  let sway = r() * 6
  while (nodes[nodes.length - 1].p.y < trunk) { sway += .4; add(nodes.length - 1, V(Math.sin(sway) * lean + crown[0] / crown[1] * .5, 1, Math.cos(sway * .8) * lean).normalize()) }
  for (let it = 0; it < 90 && nodes.length < max; it++) {
    const pull = new Map()
    for (const a of attract) if (a.d < see * (it < 12 ? 3 : 1)) { if (!pull.has(a.n)) pull.set(a.n, V()); pull.get(a.n).add(a.p.clone().sub(nodes[a.n].p).normalize()) }
    if (!pull.size) break
    for (const [i, d] of pull) if (nodes[i].kids < 3) add(i, d.normalize().add(V((r() - .5) * .3, .06, (r() - .5) * .3)).addScaledVector(nodes[i].dir, .35).normalize())
    for (let k = attract.length - 1; k >= 0; k--) if (attract[k].d < kill) attract.splice(k, 1)
  }
  const E = 2.12                                          // da Vinci's rule: a branch is as thick as its twigs together
  const sum = new Float64Array(nodes.length)
  for (let i = nodes.length - 1; i > 0; i--) { nodes[i].r = nodes[i].kids ? Math.pow(sum[i], 1 / E) : .0125; sum[nodes[i].parent] += Math.pow(nodes[i].r, E) }
  nodes[0].r = Math.pow(sum[0], 1 / E) * 1.5
  return nodes
}

export function treeGeometry(nodes, sides = 7) {
  const pos = [], nor = [], uv = [], idx = [], ring = [], q = new THREE.Quaternion(), up = V(0, 1, 0), v = V(), len = [0]
  nodes.forEach((n, i) => {
    if (i) len[i] = len[n.parent] + n.p.distanceTo(nodes[n.parent].p)
    q.setFromUnitVectors(up, n.dir); ring[i] = pos.length / 3
    const flare = 1 + Math.max(0, .5 - n.p.y) * 1.6
    for (let s = 0; s <= sides; s++) {
      const a = s / sides * Math.PI * 2, lump = 1 + (n.r > .08 ? .12 * Math.sin(a * 3 + n.p.y * 2) : 0)
      v.set(Math.cos(a), 0, Math.sin(a)).applyQuaternion(q)
      nor.push(v.x, v.y, v.z); pos.push(n.p.x + v.x * n.r * lump * flare, n.p.y + v.y * n.r, n.p.z + v.z * n.r * lump * flare); uv.push(s / sides * Math.max(1, Math.round(n.r * 9)), len[i] * .55)
    }
    if (i) for (let s = 0; s < sides; s++) { const a = ring[n.parent] + s, b = ring[i] + s; idx.push(a, b, a + 1, b, b + 1, a + 1) }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx)
  return g
}

function crossCard() {                                    // three crossed cards = one leafy cluster
  const g = new THREE.BufferGeometry(), pos = [], nor = [], uv = [], idx = []
  for (let k = 0; k < 3; k++) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(k * .9, k * 2.1, k * 1.3)), b = pos.length / 3
    for (const [x, y] of [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]) { const p = V(x, y, 0).applyMatrix4(m); pos.push(p.x, p.y, p.z); nor.push(0, 1, 0); uv.push(x + .5, y + .5) }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3)
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx)
  return g
}

/** A tree: bark mesh + instanced leaf/blossom clusters on the thin twigs. at = [[x, y, z, scale, turn], ...] */
export function tree(U, { at, card, colors, sss, per = 3, size = .42, spread = .3, twig = .05, ...grow }) {
  const nodes = growTree(grow), r = rng(grow.seed + 5), out = new THREE.Group()
  const bark = new THREE.InstancedMesh(treeGeometry(nodes), material(U, { tex: 'bark', rim: .6 }), at.length)
  const tips = nodes.filter((n, i) => i && n.r < twig && n.p.y > (grow.trunk || 2.2) * .8), c = V(...(grow.crown || [0, 4.2, 0])), R = grow.radii || [2.6, 1.8, 2.4]
  const leaves = new THREE.InstancedMesh(crossCard(), material(U, { card, leaf: true, wind: .045, sss, roughness: .75, rim: .25, alphaToCoverage: true }), tips.length * per * at.length)
  const aOut = new Float32Array(leaves.count * 3), m = new THREE.Matrix4(), T = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color(), o = V(); let i = 0
  at.forEach(([x, y, z, s = 1, turn = 0], k) => {
    T.compose(V(x, y, z), q.setFromEuler(new THREE.Euler(0, turn, 0)), V(s, s, s)); bark.setMatrixAt(k, T)
    for (const n of tips) for (let j = 0; j < per; j++, i++) {
      const p = n.p.clone().add(V((r() - .5) * spread * 2, (r() - .5) * spread * 1.6, (r() - .5) * spread * 2)), e = size * (.65 + r() * .7)
      o.set((p.x - c.x) / R[0], (p.y - c.y) / R[1], (p.z - c.z) / R[2])
      const depth = clamp(o.length()), ao = mix(.38, 1, depth * depth) * mix(.72, 1.08, clamp(o.y * .5 + .5))   // inside and underside of the crown are occluded
      m.compose(p, q.setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)), V(e, e, e)).premultiply(T); leaves.setMatrixAt(i, m)
      o.normalize().applyAxisAngle(V(0, 1, 0), turn).add(V(0, .25, 0)).normalize().toArray(aOut, i * 3)
      leaves.setColorAt(i, col.set(colors[Math.floor(r() * colors.length)]).multiplyScalar(ao * (.88 + r() * .24)))
    }
  })
  leaves.geometry.setAttribute('aOut', new THREE.InstancedBufferAttribute(aOut, 3))
  for (const o3 of [bark, leaves]) { o3.castShadow = o3.receiveShadow = true; o3.frustumCulled = false }
  out.add(bark, leaves); return out
}

/** Thin grass: each instance is a tuft of narrow curved blades. place(r) -> [x, y, z, scale] or null */
export function grass(U, { count, place, colors, height = .42, blades = 7, seed = 3, width = .011, sss = 0xb8d860 }) {
  const r = rng(seed), pos = [], nor = [], uv = [], idx = []
  for (let b = 0; b < blades; b++) {
    const a = r() * 7, d = Math.sqrt(r()) * .17, h = height * (.55 + r() * .65), bend = .1 + r() * .22, ba = r() * 7, x0 = Math.cos(a) * d, z0 = Math.sin(a) * d, wx = Math.cos(ba + 1.57), wz = Math.sin(ba + 1.57), base = pos.length / 3
    for (let s = 0; s <= 4; s++) {
      const t = s / 4, w = width * (1 - t * t * .96), cx = x0 + Math.cos(ba) * bend * t * t, cz = z0 + Math.sin(ba) * bend * t * t, y = h * (t - .12 * t * t)
      for (const sd of [-1, 1]) { pos.push(cx + wx * w * sd, y, cz + wz * w * sd); nor.push(Math.cos(ba) * .4 + wx * sd * .5, .8, Math.sin(ba) * .4 + wz * sd * .5); uv.push(sd * .5 + .5, t) }
      if (s < 4) { const k = base + s * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx)
  count = Math.round(count * (U.density || 1))
  const mesh = new THREE.InstancedMesh(g, material(U, { root: true, wind: .07, sss, roughness: .6, side: THREE.DoubleSide, rim: .25 }), count)
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color(); let n = 0
  for (let tries = 0; n < count && tries < count * 6; tries++) {
    const p = place(r); if (!p) continue
    const s = (p[3] || 1) * (.7 + r() * .6)
    m.compose(V(p[0], p[1], p[2]), q.setFromEuler(new THREE.Euler(0, r() * 7, 0)), V(s, s * (.8 + r() * .5), s)); mesh.setMatrixAt(n, m)
    mesh.setColorAt(n++, col.set(colors[Math.floor(r() * colors.length)]).multiplyScalar(.75 + r() * .45))
  }
  mesh.count = n; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.userData.noMirror = true
  return mesh
}

/** Small instanced clusters lying on or standing in something (flowers, lily pads, fallen leaves). */
export function scatter(U, { count, place, card, colors, size = .2, flat = false, seed = 9, sss, wind = 0 }) {
  const geo = flat ? new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2) : crossCard()
  const mesh = new THREE.InstancedMesh(geo, material(U, { card, leaf: true, sss, wind, roughness: .7, rim: .3, alphaToCoverage: true }), count)
  const aOut = new Float32Array(count * 3), r = rng(seed), m = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color(); let n = 0
  for (let tries = 0; n < count && tries < count * 6; tries++) {
    const p = place(r); if (!p) continue
    const s = size * (p[3] || 1) * (.7 + r() * .6)
    m.compose(V(p[0], p[1], p[2]), q.setFromEuler(new THREE.Euler(flat ? (r() - .5) * .35 : 0, r() * 7, flat ? (r() - .5) * .35 : 0)), V(s, s, s)); mesh.setMatrixAt(n, m); aOut.set([0, 1, 0], n * 3)
    mesh.setColorAt(n++, col.set(colors[Math.floor(r() * colors.length)]).multiplyScalar(.8 + r() * .35))
  }
  geo.setAttribute('aOut', new THREE.InstancedBufferAttribute(aOut, 3)); mesh.count = n; mesh.receiveShadow = true; mesh.frustumCulled = false
  return mesh
}

/** Background conifers: layered, ragged skirts of branches. */
export function conifers(U, { at, colors = [0x2f4a2c, 0x3a5733, 0x27402b], seed = 4 }) {
  const r = rng(seed), pos = [], uv = [], idx = [], L = 13, S = 15
  for (let l = 0; l < L; l++) {
    const t = l / L, y = .1 + t * .9, R = .27 * Math.pow(1 - t, .85) + .015, base = pos.length / 3
    pos.push(0, y + .14, 0); uv.push(.5, 1)
    for (let s = 0; s <= S; s++) { const a = s / S * 6.2832 + l, k = s % 2 ? 1 : .52 + r() * .15, rr = R * k * (.85 + r() * .3); pos.push(Math.cos(a) * rr, y - (s % 2 ? .035 : 0) - r() * .02, Math.sin(a) * rr); uv.push(s / S, s % 2 ? .75 : .2) }
    for (let s = 0; s < S; s++) idx.push(base, base + 2 + s, base + 1 + s)
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals()
  const mesh = new THREE.InstancedMesh(g, material(U, { root: true, side: THREE.DoubleSide, sss: 0x6f8a3a, roughness: .9, rim: .5 }), at.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color()
  at.forEach(([x, y, z, h], i) => { m.compose(V(x, y, z), q.setFromEuler(new THREE.Euler(0, r() * 7, (r() - .5) * .05)), V(h * (.85 + r() * .3), h, h * (.85 + r() * .3))); mesh.setMatrixAt(i, m); mesh.setColorAt(i, c.set(colors[i % colors.length]).multiplyScalar(.8 + r() * .4)) })
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; return mesh
}

/** Petals / leaves tumbling through the air. Fully animated on the GPU. */
export function falling(U, { count, card, colors, size = .07, area = [16, 7, 14], center = [0, 0, 0], sss, speed = .45 }) {
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), material(U, { card, sss, roughness: .8, rim: 0 }), count), r = rng(31), m = new THREE.Matrix4(), c = new THREE.Color()
  const seed = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) { mesh.setMatrixAt(i, m); mesh.setColorAt(i, c.set(colors[i % colors.length])); seed.set([r(), r(), r(), r()], i * 4) }
  mesh.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4))
  const before = mesh.material.onBeforeCompile
  mesh.material.customProgramCacheKey = () => 'fall' + card
  mesh.material.onBeforeCompile = s => {
    before(s); Object.assign(s.uniforms, { uArea: { value: V(...area) }, uCen: { value: V(...center) }, uSz: { value: size }, uSp: { value: speed } })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSeed;uniform vec3 uArea,uCen;uniform float uSz,uSp;')
      .replace('#include <begin_vertex>', `
        float ft=uTime*uSp*(.6+aSeed.w*.8);vec3 a3=vec3(ft*2.1+aSeed.x*6.,ft*1.3+aSeed.y*6.,ft*1.7+aSeed.z*6.),cs=cos(a3),sn=sin(a3);
        vec3 lp=position*uSz*(.7+aSeed.w*.7);lp=vec3(lp.x*cs.z-lp.y*sn.z,lp.x*sn.z+lp.y*cs.z,0.);lp=vec3(lp.x,lp.y*cs.x,lp.y*sn.x);lp=vec3(lp.x*cs.y+lp.z*sn.y,lp.y,-lp.x*sn.y+lp.z*cs.y);
        vec3 fp=vec3(fract(aSeed.x+ft*.05+.04*sin(ft*1.3+aSeed.y*9.)),1.-fract(aSeed.y+ft*.11),fract(aSeed.z+.05*sin(ft+aSeed.x*8.)))-vec3(.5,0.,.5);
        vec3 transformed=fp*uArea+uCen+lp;`)
  }
  mesh.frustumCulled = false; mesh.layers.set(1); return mesh
}

/** Glowing specks: fireflies at night, dust or pollen in the light by day. */
export function motes(U, { count, color, area, center = [0, 0, 0], size = 3, blink = false }) {
  const r = rng(12), p = new Float32Array(count * 3), s = new Float32Array(count); for (let i = 0; i < count; i++) { p.set([r() - .5, r(), r() - .5], i * 3); s[i] = r() }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1))
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { ...U, uCol: { value: new THREE.Color(...color) }, uArea: { value: V(...area) }, uCen: { value: V(...center) }, uSz: { value: size }, uPx: { value: 1 } },
    vertexShader: `attribute float aS;uniform float uTime,uSz,uPx;uniform vec3 uArea,uCen;varying float vA;
      void main(){float t=uTime*(.15+aS*.2)+aS*40.;vec3 q=position*uArea+uCen+vec3(sin(t),sin(t*1.3)*.5,cos(t*.9))*.7;vec4 mv=viewMatrix*vec4(q,1.);
      vA=${blink ? 'smoothstep(.1,.9,sin(uTime*(.8+aS)+aS*50.))' : '.35+.65*sin(t*2.)*sin(t*2.)'};gl_PointSize=uSz*uPx*(.6+aS)*8./max(-mv.z,1.);gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `uniform vec3 uCol;varying float vA;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(uCol*vA*smoothstep(.5,0.,d)*smoothstep(.5,.0,d),1.);}`
  }))
  pts.frustumCulled = false; pts.layers.set(1); return pts
}
