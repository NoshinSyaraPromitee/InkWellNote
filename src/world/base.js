/* What every scene shares: a physically plausible sky (also used as image-based light), one sun or moon with
   soft shadows, and the film settings. */
import * as THREE from 'three'
import { NOISE } from './material'

const SKY = `uniform vec3 uTop,uHor,uGround,uDisc,uSunDir;uniform float uTime,uStars,uCloud,uSize,uEnv;uniform vec3 uCloudCol;varying vec3 vD;${NOISE}
void main(){vec3 d=normalize(vD);float y=max(d.y,0.),g=max(dot(d,uSunDir),0.);
  vec3 c=mix(uHor,uTop,pow(y,.48));c+=uDisc*(pow(g,6.)*.035+pow(g,48.)*.09);
  if(uStars>0.){vec3 q=floor(d*190.);float s=h21(q.xy+q.z*17.);c+=step(.9965,s)*smoothstep(.04,.3,d.y)*(.4+.6*sin(uTime*1.7+s*900.))*uStars;
    float band=fb(d.xz/(y+.35)*2.2);c+=vec3(.05,.06,.11)*smoothstep(.45,.8,band)*uStars*y;}
  if(uCloud>0.&&d.y>.01){vec2 p=d.xz/(d.y+.14)*.75+uTime*.004;float n=fb(p+fb(p*1.8)*.7),k=smoothstep(.62-uCloud*.32,.86,n)*smoothstep(.01,.16,d.y);
    float lit=clamp(.55+(n-fb(p+uSunDir.xz*.18+fb(p*1.8)*.7))*3.2,0.,1.4);vec3 cl=mix(uHor*.75,uCloudCol,lit)+uDisc*pow(g,14.)*.06;c=mix(c,cl,k*.9);}
  c+=uDisc*smoothstep(uSize,uSize*1.0006,g)*(1.-uEnv);
  c=mix(c,uGround,smoothstep(0.,-.12,d.y));gl_FragColor=vec4(c,1.);}`

const C = c => (Array.isArray(c) ? new THREE.Color(...c) : new THREE.Color(c))
export function base(engine, o) {
  const { U, renderer } = engine, scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(o.lens, 1.6, .1, 160)
  const dir = new THREE.Vector3(...o.sun.dir).normalize(), sunCol = C(o.sun.color).multiplyScalar(o.sun.power)
  const su = { uTime: U.uTime, uSunDir: { value: dir }, uTop: { value: C(o.sky.top) }, uHor: { value: C(o.sky.horizon) }, uGround: { value: C(o.sky.ground ?? o.sky.horizon).multiplyScalar(o.sky.ground ? 1 : .35) }, uDisc: { value: C(o.sky.disc ?? o.sun.color).multiplyScalar(o.sky.discPower ?? 24) }, uStars: { value: o.sky.stars || 0 }, uCloud: { value: o.sky.clouds || 0 }, uCloudCol: { value: C(o.sky.cloud ?? 0xffffff) }, uSize: { value: o.sky.size ?? .99965 }, uEnv: { value: 0 } }
  const mk = env => new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { ...su, uEnv: { value: env } }, vertexShader: env ? 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position*20.,1.);}' : 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*20.,1.);gl_Position=p.xyww;}', fragmentShader: SKY }))
  const dome = mk(0); dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome)
  const es = new THREE.Scene(); es.add(mk(1)); if (o.envExtra) es.add(...o.envExtra())
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(es, .02, .1, 100); pm.dispose()
  scene.environment = env.texture; scene.environmentIntensity = o.env ?? .8
  const sun = new THREE.DirectionalLight(sunCol, 1); const [cx, cy, cz] = o.center || [0, 1, -2], ext = o.extent || 13
  sun.position.set(cx, cy, cz).addScaledVector(dir, 40); sun.target.position.set(cx, cy, cz); sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 5, far: 80 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .035; sun.shadow.radius = o.sun.soft ?? 3.5
  scene.add(sun, sun.target)
  const look = { uSunDir: dir, uSunCol: sunCol, uFogCol: C(o.fog.color), uFogSun: C(o.fog.sun), uFog: new THREE.Vector3(...o.fog.shape), uRim: C(o.rim), ...o.film }
  const lamps = [], w = { scene, camera, sun, look, lens: o.lens, mirror: null, mirrorHide: [], envTarget: env }
  w.lamp = (x, y, z, color, power, dist = 9) => { const l = new THREE.PointLight(color, power, dist, 1.9); l.position.set(x, y, z); l.userData.p = power; lamps.push(l); scene.add(l); return l }
  w.float = g => { w.floats = g; scene.add(g) }
  const eye = new THREE.Vector3(...o.eye), look3 = new THREE.Vector3(...o.look), side = new THREE.Vector3().subVectors(look3, eye).cross(new THREE.Vector3(0, 1, 0)).normalize()
  w.update = (t, p) => {                                                // slow crane move + pointer parallax
    camera.position.copy(eye).addScaledVector(side, Math.sin(t * .07) * (o.drift ?? .45) + p.x * .3); camera.position.y += Math.sin(t * .09 + 1) * .1 + p.y * .14
    camera.lookAt(look3.x + p.x * .15, look3.y + p.y * .08, look3.z)
    lamps.forEach((l, i) => { l.intensity = l.userData.p * (.9 + .07 * Math.sin(t * 6.1 + i * 2) * Math.sin(t * 2.3 + i)) }); w.floats?.userData.tick(t, camera); w.tick?.(t, p)
  }
  w.finish = () => { scene.traverse(q => { if (q.isLight) q.layers.enableAll(); if (q.userData.noMirror) w.mirrorHide.push(q) }); return w }
  return w
}

/** Height-field ground: height(x, z), textured in metres. */
export function ground(mat, height, { size = 60, seg = 170, tile = 3, center = [0, 0], keep } = {}) {
  const g = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2), p = g.attributes.position, uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) + center[0], z = p.getZ(i) + center[1]; p.setXYZ(i, x, height(x, z), z); uv.setXY(i, x / tile, z / tile) }
  if (keep) { const id = g.index.array, out = []; for (let i = 0; i < id.length; i += 3) if (keep(p.getX(id[i]), p.getZ(id[i]))) out.push(id[i], id[i + 1], id[i + 2]); g.setIndex(out) }
  g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.frustumCulled = false; return m
}
