/* The note gallery: a round arcade. Notes hang on the outer wall under brass picture lamps; the inner side
   opens through arches onto a courtyard with a centrepiece that belongs to the theme. */
import * as THREE from 'three'
import { base, ground } from './base'
import { material, NOISE } from './material'
import { water } from './water'
import { Kit, bookWall } from './grammar'
import { tree, grass, scatter, falling, motes } from './plants'
import { rng } from './textures'
import { wallpaper } from './props'
import { satin } from './girl'
import { floats } from './floats'

export const PRINT = { w: 1.36, h: 1.85, y: 1.95 }
const TAU = Math.PI * 2
const V = (x, y, z) => new THREE.Vector3(x, y, z)
const LOOK = {
  library: { wall: { tex: 'plaster', color: 0x6d8374 }, low: 'timber', beam: 'timber', col: 'timber', floor: 'floor', lamp: 0xffb868, sun: 0xffcf98, court: 'stone', top: 0x86a9cc, hor: 0xf3cf9c, fog: 0x4a3a2c },
  autumn: { wall: { tex: 'wood', color: 0xd8b48c }, low: 'timber', beam: 'timber', col: 'red', floor: 'floor', lamp: 0xffa050, sun: 0xffb46a, court: 'litter', top: 0x6d97c2, hor: 0xffce96, fog: 0xa07a56 },
  ocean: { wall: { tex: 'grey', color: 0xe9f1f4 }, low: 'white', beam: 'grey', col: 'white', floor: 'grey', lamp: 0xffe2b8, sun: 0xfff0d8, court: 'sand', top: 0x2a78c4, hor: 0xbfe0ee, fog: 0x9cc4d6 },
  cottage: { wall: { tex: 'plaster', color: 0xf6eedb }, low: 'stone', beam: 'timber', col: 'white', floor: 'wood', lamp: 0xffcf90, sun: 0xffdcb0, court: 'moss', top: 0x4a8bcb, hor: 0xf4dcc4, fog: 0xc0b8a8 },
  girl: { wall: {}, low: 'white', beam: 'white', col: 'white', floor: 'white', tone: 0xf3b4c6, lamp: 0xffc4b4, sun: 0xffdcd0, court: 'moss', top: 0xe58fb4, hor: 0xffd3d6, fog: 0xe2b0bd }
}

/** Fish circling in the air above the pool. */
function school(U, { count, radius, color }) {
  const s = new THREE.Shape(); s.moveTo(.5, 0); s.quadraticCurveTo(.2, .2, -.22, .04); s.lineTo(-.5, .17); s.lineTo(-.43, 0); s.lineTo(-.5, -.17); s.lineTo(-.22, -.04); s.quadraticCurveTo(.2, -.2, .5, 0)
  const g = new THREE.ExtrudeGeometry(s, { depth: .04, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 2 }), r = rng(5), seed = new Float32Array(count * 4), c = new THREE.Color(), m = new THREE.InstancedMesh(g, material(U, { roughness: .28, metalness: .55, sss: 0x88b8c8 }), count)
  for (let i = 0; i < count; i++) { seed.set([r(), r(), r(), r()], i * 4); m.setMatrixAt(i, new THREE.Matrix4()); m.setColorAt(i, c.set(color[i % color.length])) }
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4)); const before = m.material.onBeforeCompile
  m.material.customProgramCacheKey = () => 'fish'
  m.material.onBeforeCompile = q => { before(q); q.uniforms.uRad = { value: radius }
    q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSeed;uniform float uRad;').replace('#include <begin_vertex>', `
      float grp=floor(aSeed.x*3.),dirn=grp==1.?-1.:1.,sp=.16+grp*.03,ang=(grp*2.1+aSeed.y*1.5+uTime*sp)*dirn,rr=uRad*(.66+.13*grp)+(aSeed.z-.5)*1.3;
      vec3 fp=vec3(position.x,position.y,position.z+.07*sin(uTime*7.+aSeed.w*30.-position.x*5.)*(.6-position.x))*(.3+.2*aSeed.w),fw=vec3(-sin(ang),0.,cos(ang))*dirn,fs=vec3(cos(ang),0.,sin(ang));
      vec3 transformed=fs*rr+vec3(0.,1.5+grp*.75+(aSeed.w-.5)*.9+.15*sin(uTime*.7+aSeed.y*9.),0.)+fw*fp.x+vec3(0.,1.,0.)*fp.y+fs*fp.z;`) }
  m.frustumCulled = false; m.castShadow = false; return m
}

/** A lit aquarium pane: light shafts, drifting fish shadows and bubbles. */
const aquarium = (U, night) => new THREE.ShaderMaterial({
  uniforms: { uTime: U.uTime, uK: { value: night ? .55 : 1 } },
  vertexShader: 'varying vec2 vU;varying float vI;void main(){vU=uv;vec4 p=instanceMatrix*vec4(position,1.);vI=atan(p.z,p.x);gl_Position=projectionMatrix*modelViewMatrix*p;}',
  fragmentShader: `uniform float uTime,uK;varying vec2 vU;varying float vI;${NOISE}
    float fish(vec2 p){p.x*=.55;float b=smoothstep(.05,.035,length(p*vec2(1.,2.2)));vec2 t=p+vec2(.07,0.);return max(b,step(abs(t.y),(.03-t.x)*.55)*step(-.025,t.x)*step(t.x,.03));}
    void main(){vec2 u=clamp(vU,0.,1.);float s=vI*4.+uTime*.05,x=u.x+vI*3.;vec3 c=mix(vec3(.004,.06,.12),vec3(.05,.5,.6),pow(u.y,1.4));
      float ray=pow(vn(vec2((u.x+u.y*.35)*7.+vI*20.,uTime*.25)),2.);c+=vec3(.25,.75,.75)*ray*u.y*.7;
      c+=vec3(.2,.6,.6)*pow(1.-abs(vn(u*vec2(9.,14.)+uTime*.4+vI*9.)-vn(u*vec2(8.,11.)-uTime*.3)),14.)*.35;
      for(int i=0;i<5;i++){float f=float(i),d=mod(f,2.)*2.-1.,y=.2+fract(f*.37+vI*2.7)*.65;vec2 q=vec2((fract(vI*5.+f*.41+uTime*(.03+.012*f))*1.5-.25-u.x)*-d,(u.y-y-.02*sin(uTime*2.+f*3.))*2.);if(d<0.)q.x=-(1.-q.x)+1.;c=mix(c,mix(vec3(1.,.45,.12),vec3(1.,.85,.4),fract(f*.61+vI*3.))*.8,fish(q*(1.1+f*.12))*.9);}
      for(int i=0;i<6;i++){float f=float(i);vec2 q=u-vec2(fract(f*.31+vI*7.)*.8+.1+.02*sin(uTime*3.+f),fract(uTime*(.09+.02*f)+f*.27));c+=vec3(.6,.9,1.)*smoothstep(.022,.014,length(q*vec2(1.,2.)))*.5;}
      float kelp=smoothstep(.035,.0,abs(u.x-.2-.05*sin(u.y*8.+uTime)-.0))*step(u.y,.6)+smoothstep(.03,.0,abs(u.x-.78-.05*sin(u.y*9.+uTime*1.2)))*step(u.y,.42);c=mix(c,vec3(.02,.16,.1),kelp);
      gl_FragColor=vec4(c*uK*1.35,1.);}`
})

export function* buildHall(E, theme, night, N) {
  const { U } = E, L = LOOK[theme], R = N / 2, RI = R - 4.6, H = 4.7, STEP = TAU / N, r = rng(17), light = theme === 'ocean' || theme === 'cottage' || theme === 'girl', girl = theme === 'girl'
  const w = base(E, {
    lens: 50, eye: [0, 2, 0], look: [1, 2, 0], center: [0, 1.5, 0], extent: R + 2, env: night ? .42 : light ? .75 : .62,
    sun: night ? { dir: [.5, .62, .35], color: 0x9ab4ff, power: 2.2, soft: 4 } : { dir: [.55, .6, .38], color: L.sun, power: light ? 5.5 : 7, soft: 2.6 },
    sky: night ? { top: 0x060b20, horizon: 0x22345e, disc: 0xe4ebff, discPower: 8, size: .9992, stars: 1.6, clouds: .25, cloud: 0x33456c } : { top: L.top, horizon: L.hor, disc: L.sun, clouds: .65, cloud: [1.5, 1.4, 1.25], discPower: 20 },
    fog: night ? { color: 0x0e1424, sun: 0x3a4c74, shape: [.012, 0, .25] } : { color: L.fog, sun: new THREE.Color(L.sun).multiplyScalar(1.1).toArray(), shape: [.009, 0, .25] },
    rim: night ? [.07, .1, .2] : [.2, .17, .14],
    film: { air: night ? 1.2 : .75, ao: .7, exposure: night ? 1.25 : girl ? .86 : light ? .7 : .85, bloom: .16, focus: [9, 0], tint: [1.03, 1, .96], cool: night ? [.88, .95, 1.14] : [.97, .98, 1.04], sat: 1.08, vignette: .4 }
  })
  const S = w.scene, lamps = { n: N, r: R - .62, y: PRINT.y + PRINT.h / 2 + .62, power: night ? 2.6 : light ? 1.3 : 2.2, color: L.lamp }
  /* shell: wall, ceiling, polished floor */
  const wallG = new THREE.CylinderGeometry(R, R, H, 180, 1, true).translate(0, H / 2, 0), uv = wallG.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * TAU * R / 2.4, uv.getY(i) * H / 2.4)
  const wall = new THREE.Mesh(wallG, material(U, { ...(girl ? { map: wallpaper(), roughness: .85 } : L.wall), side: THREE.BackSide, lamps, rim: 0 })); wall.receiveShadow = wall.castShadow = true; S.add(wall)
  const ring = (a, b, y, up, mat) => { const g = new THREE.RingGeometry(a, b, 160, 6).rotateX(up ? -Math.PI / 2 : Math.PI / 2), p = g.attributes.position, q = g.attributes.uv; for (let i = 0; i < p.count; i++) q.setXY(i, p.getX(i) / 2.4, p.getZ(i) / 2.4); const m = new THREE.Mesh(g, mat); m.position.y = y; m.receiveShadow = true; S.add(m); return m }
  const fl = ring(RI - .5, R, 0, true, material(U, { tex: L.floor, mirror: true, lamps, rim: 0, color: L.tone || 0xffffff, roughness: theme === 'cottage' || girl ? .5 : theme === 'ocean' ? .5 : 1 }))
  w.mirror = 0; w.mirrorHide.push(fl)
  ring(RI - .5, R, H, false, material(U, { ...(girl ? { color: 0xffeef1 } : { tex: L.beam }), lamps, rim: 0 })).castShadow = true; ring(RI - .5, R + .2, H + .2, true, material(U, { tex: 'shingle' })).castShadow = true; yield

  const wood = m => ({ tex: m, size: 1.4, lamps, ...(girl && m === 'white' ? { tex: undefined, color: 0xffe4e9, roughness: .55 } : {}) })
  const k = new Kit(U, {
    timber: wood('timber'), red: wood('red'), white: wood('white'), stone: { tex: 'stone', size: 1.5, lamps }, grey: wood('grey'), wood: wood('wood'), rock: { tex: 'rock', size: 1.2 },
    satin: { ...satin(0xf38fae), lamps }, gold: { color: girl ? 0xe0a08a : 0xb08038, metalness: 1, roughness: .3, lamps }, mat: { color: light ? 0xffffff : 0xefe4cc, roughness: .9, lamps }, bulb: { color: 0, emissive: L.lamp, emissiveIntensity: night ? 14 : 8, glow: true },
    book: { tex: 'leather', size: .22, lamps },
    shoji: { color: 0x3a2a18, emissive: 0xffc27a, emissiveIntensity: night ? 1.5 : .9, roughness: .9, glow: true }, pot: { color: girl ? 0xf3a0b8 : 0xb0603c, roughness: .8, lamps }
  })
  const hung = []                                                        // lanterns on their hooks
  const at = (a, rad, y = 0) => { const f = new THREE.Matrix4(), p = V(rad * Math.cos(a), y, rad * Math.sin(a)); return f.makeBasis(V(-Math.sin(a), 0, Math.cos(a)), V(0, 1, 0), V(-Math.cos(a), 0, -Math.sin(a))).setPosition(p) }   // x along the wall, z into the room
  const green = [], { w: PW, h: PH, y: PY } = PRINT
  for (let s = 0; s < N; s++) {
    const f = at(s * STEP, R - .02), P = (sh, m, p, d, o) => k.put(sh, m, p, d, { ...o, frame: f })
    P('box', 'mat', [0, PY, .03], [PW + .2, PH + .2, .05], { vary: 0 })                       // mount, bevelled frame, picture lamp
    const fm = light && !girl ? 'timber' : 'gold'; for (const [t, d, g] of [[.1, .1, .15], [.17, .05, .06]]) { for (const q of [-1, 1]) { P('box', fm, [q * (PW / 2 + t), PY, d], [g * .7, PH + t * 2 + g * .7, d * 2], { vary: .05 }); P('box', fm, [0, PY + q * (PH / 2 + t), d], [PW + t * 2 + g * .7, g * .7, d * 2], { vary: .05 }) } }
    P('cyl', 'gold', [0, PY + PH / 2 + .42, .2], [.028, .42, .028], { rot: [1.1, 0, 0] }); P('cyl', 'gold', [0, PY + PH / 2 + .5, .4], [.1, .62, .1], { rot: [0, 0, Math.PI / 2] }); P('cyl', 'bulb', [0, PY + PH / 2 + .455, .41], [.045, .54, .045], { rot: [0, 0, Math.PI / 2], vary: 0 })
    const a = (s + .5) * STEP, g = at(a, R - .02), Q = (sh, m, p, d, o) => k.put(sh, m, p, d, { ...o, frame: g })
    Q('box', L.low, [0, .42, .02], [3.2, .84, .36]); Q('box', light ? 'white' : 'gold', [0, .87, .04], [3.2, .06, .4]); Q('box', L.beam, [0, H - .16, .06], [3.2, .32, .4])
    k.put('box', L.beam, [0, H - .16, 0], [.2, .26, 4.9], { frame: at(a, R - 2.3) })             // ceiling beam across the walk
    if (theme === 'library') { bookWall(k, g.clone().multiply(new THREE.Matrix4().makeTranslation(-.56, .02, 0)), 1.12, 3.9, { bay: 1.12, depth: .34 }) }
    else if (theme === 'ocean') { for (const q of [-1, 1]) { Q('box', 'white', [q * .5, 2.05, .1], [.12, 2.3, .2]); Q('box', 'white', [0, 2.05 + q * 1.12, .1], [1.12, .12, .2]) } }
    else if (girl) {                                                      // a big satin bow over a pot of flowers
      Q('bow', 'satin', [0, 3.05, .2], [.78, .78, .78], { tint: s % 2 ? 0xffffff : 0xffd3de, vary: 0 }); Q('box', 'pot', [0, 1.02, .28], [.8, .28, .34]); Q('heart', 'gold', [0, 1.02, .46], [.2, .2, .12])
      for (let i = 0; i < 26; i++) green.push([V((r() - .5) * .8, 1.2 + r() * .32, .2 + r() * .22).applyMatrix4(g), 0])
    } else if (theme === 'autumn') { Q('box', 'shoji', [0, 2.1, .03], [.86, 2.3, .03], { vary: 0 }); for (let i = 0; i < 4; i++) Q('box', 'timber', [-.43 + i * .287, 2.1, .06], [.035, 2.3, .05]); for (let i = 0; i < 6; i++) Q('box', 'timber', [0, .95 + i * .46, .06], [.9, .035, .05]); if (s % 2) { hung.push([...V(0, 3.45, 1.7).applyMatrix4(g).toArray(), .38, true]); Q('cyl', 'timber', [0, 4.1, 1.7], [.014, .8, .014]) } }
    else { for (let i = 0; i < 4; i++) Q('box', 'timber', [-.42 + i * .28, 2.2, .05], [.035, 2.6, .035]); for (let i = 0; i < 6; i++) Q('box', 'timber', [0, 1.1 + i * .46, .07], [.94, .03, .03]); Q('box', 'pot', [0, .98, .3], [1, .24, .32]); for (let i = 0; i < 42; i++) { const h = Math.pow(r(), .8); green.push([V((r() - .5) * (1.05 - h * .25), 1.1 + h * 2.35, .13 + r() * .1).applyMatrix4(g), h]) } }
    if (s % 4 === 3) yield
  }
  /* arcade */
  const NC = Math.max(8, Math.round(TAU * RI / 4.6)), cs = TAU / NC, chord = 2 * RI * Math.sin(cs / 2)
  for (let i = 0; i < NC; i++) {
    const f = at((i + .12) * cs, RI), g = at((i + .62) * cs, RI * Math.cos(cs / 2)), P = (sh, m, p, d, fr = f, o) => k.put(sh, m, p, d, { ...o, frame: fr })
    const foot = light ? 'white' : L.low; P('box', foot, [0, .16, 0], [.72, .32, .72]); P('cyl', L.col, [0, 1.5, 0], [.4, 2.5, .4]); P('cyl', light ? 'white' : 'gold', [0, .37, 0], [.52, .1, .52]); P('cyl', light ? 'white' : 'gold', [0, 2.72, 0], [.52, .1, .52]); P('box', foot, [0, 2.88, 0], [.66, .24, .66])
    P('arch', theme === 'library' ? 'stone' : theme === 'autumn' ? 'timber' : 'white', [0, 3, 0], [chord * 1.03, 1.5, .42], g); P('box', L.beam, [0, H - .1, 0], [chord * 1.03, .24, .56], g)
    P('box', L.low, [0, .1, 0], [chord, .2, .5], g)
  }
  yield
  /* courtyard */
  const c = Math.min(1.5, (RI - 1) / 6.4), leaf = { library: ['leaf', [0xf2b63a, 0xe89a2a, 0xffd36a, 0xd98a24], 0xc08030], girl: ['blossom', [0xffd9e2, 0xffb9ca, 0xffa3bb, 0xfff0f3], 0xb98a94], autumn: ['maple', [0xd9481c, 0xe8702a, 0xc23214, 0xf09a34], 0xb05a24], cottage: ['blossom', [0xffffff, 0xfff4f7, 0xffe9f0, 0xffdbe6], 0xb98a94] }[theme]
  if (theme === 'ocean') {
    const bed = (x, z) => -1.5 + Math.pow(Math.hypot(x, z) / RI, 4) * 1.2
    S.add(ground(material(U, { tex: 'sand' }), bed, { size: RI * 2, seg: 60, tile: 2.2, keep: (x, z) => Math.hypot(x, z) < RI - .2 }))
    S.add(water(U, { geometry: new THREE.CircleGeometry(RI - .25, 72).rotateX(-Math.PI / 2), y: -.06, waves: .05, scale: 1.1, clarity: .5, foam: 0, deep: night ? 0x04182c : 0x06607c, shallow: 0x58d8cc, flow: [.06, .05], caustics: 1.6 }))
    for (let i = 0; i < 34; i++) { const a = r() * TAU, d = Math.sqrt(r()) * (RI - 1.6), s = .3 + Math.pow(r(), 2) * 1.5; k.put('rock', 'rock', [Math.cos(a) * d, -1.35 + s * .2, Math.sin(a) * d], [s * 1.2, s * (.7 + r() * .7), s], { rot: [r(), r() * 6, r()], vary: .4 }) }
    S.add(school(U, { count: 150, radius: RI - 1.2, color: [0xff8a3c, 0xffc45a, 0x7fd4e8, 0xe8f4f8, 0x4aa8d8] }))
    const pane = new THREE.InstancedMesh(new THREE.PlaneGeometry(.92, 2.16), aquarium(U, night), N); for (let s = 0; s < N; s++) pane.setMatrixAt(s, at((s + .5) * STEP, R - .02).multiply(new THREE.Matrix4().makeTranslation(0, 2.05, .06))); pane.frustumCulled = false; S.add(pane)
  } else {
    const gh = (x, z) => .02 + .28 * Math.pow(Math.max(0, 1 - Math.hypot(x, z) / RI), .8)
    S.add(ground(material(U, { tex: L.court }), gh, { size: RI * 2, seg: 50, tile: 2.2, keep: (x, z) => Math.hypot(x, z) < RI - .1 }))
    S.add(tree(U, { seed: theme === 'library' ? 61 : theme === 'autumn' ? 33 : 21, trunk: 1.3, crown: [.2, 3.5, .1], radii: [3, 1.7, 2.8], points: 520, at: [[0, .3, 0, 1.12 * c, .6], ...[0, 1, 2, 3].map(i => { const a = i / 4 * TAU + .75, d = RI * .56; return [Math.cos(a) * d, .1, Math.sin(a) * d, .44 * c + (i % 2) * .07, i * 1.9] })], card: leaf[0], colors: leaf[1], sss: leaf[2], per: 3, size: theme === 'autumn' ? .44 : .34, spread: .3, lean: .22 })); yield
    const free = q => { const a = q() * TAU, d = .5 + Math.sqrt(q()) * (RI - 1.1); return [Math.cos(a) * d, Math.sin(a) * d] }
    if (theme !== 'library') S.add(grass(U, { count: Math.round(RI * RI * (theme === 'autumn' ? 16 : 34)), height: .3, width: .008, blades: 7, colors: theme === 'autumn' ? [0xa8853c, 0xc29a48, 0x8a7a38, 0x6f7a3c] : [0x5f8a2c, 0x7aa238, 0x4d7526, 0x93b04a], sss: theme === 'autumn' ? 0xa88a40 : 0xb8d860, place: q => { const [x, z] = free(q); return [x, gh(x, z), z, 1] } }))
    S.add(scatter(U, { count: 520, card: theme === 'autumn' ? 'maple1' : 'petal', flat: true, size: theme === 'autumn' ? .17 : .1, colors: leaf[1], place: q => { const [x, z] = free(q); return [x, gh(x, z) + .03, z] } }))
    for (let i = 0; i < 16; i++) { const a = r() * TAU, d = RI * (.35 + r() * .5), s = .25 + r() * .6, x = Math.cos(a) * d, z = Math.sin(a) * d; k.put('rock', 'rock', [x, gh(x, z) + s * .1, z], [s * 1.3, s * .8, s], { rot: [r(), r() * 6, r()], vary: .4 }) }
    S.add(falling(U, { count: 90, card: theme === 'autumn' ? 'maple1' : 'petal', size: theme === 'autumn' ? .14 : .09, colors: leaf[1], area: [RI * 2, 5.4, RI * 2], sss: leaf[2], speed: .4 }))
  }
  // lanterns, bubbles or balloons to pop: some over the courtyard, some above the pages
  const ringOf = (n, f) => Array.from({ length: n }, (_, i) => { const [d, y, z] = f(), a = (i + r() * .5) / n * TAU; return [Math.cos(a) * d, y, Math.sin(a) * d, z] }), big = girl ? 1.7 : theme === 'ocean' ? 1.4 : 1
  const open = Array.from({ length: 20 }, (_, i) => { const a = .75 + TAU / 4 * (Math.floor(i / 5) + .2 + .6 * (i % 5) / 4), d = RI * (.7 + r() * .2); return [Math.cos(a) * d, 3 + (i * 7 % 20) / 20 * 3.2, Math.sin(a) * d, (.26 + r() * .12) * big] })      // in the gaps between the four small trees, so none hide in the leaves
  w.float(floats(U, theme, [...open, ...hung, ...ringOf(hung.length ? 0 : Math.round(N / 3), () => [RI + 2.4 + r() * .7, 3.7 + r() * .35, (.24 + r() * .06) * big])], night))
  if (green.length) {
    let i = 0, j = 0; const place = () => { const [p] = green[i++ % green.length]; return [p.x, p.y, p.z] }, bloom = () => { const [p] = green[(j += 3) % green.length]; return [p.x, p.y, p.z, 1] }
    S.add(scatter(U, { count: green.length, card: 'leaf', size: .3, colors: [0x4f7c36, 0x64933f, 0x3f6b2f, 0x7fa84c], place, sss: 0x9cc860, wind: .012 }), scatter(U, { count: Math.round(green.length * .4), card: 'blossom', size: .17, seed: 3, colors: [0xffffff, 0xff9ab4, 0xffc8d6], place: bloom, sss: 0xffc0cc }))
  }
  S.add(k.build()); yield
  w.lamp(0, 3.6, 0, L.lamp, night ? 60 : 16, RI + 4)
  S.add(motes(U, { count: 160, color: theme === 'ocean' ? [.5, .9, 1] : girl ? [1.1, .7, .8] : night ? [1.4, 1.8, .5] : [.9, .7, .45], area: [R * 2, 4, R * 2], center: [0, .2, 0], size: night ? 5 : 3, blink: night }))
  w.fov = a => (a < 1 ? 70 : 54); w.R = R; w.RI = RI; w.STEP = STEP; w.slot = s => at(s * STEP, R - .02)
  return w.finish()
}
