/* The film camera. Per frame: soft directional shadow map -> mirrored view for planar reflections ->
   HDR scene -> refractive water + falling petals -> half-size ambient occlusion and volumetric light
   (ray-marched through the shadow map) -> bloom -> lens, ACES filmic tone mapping, colour grade ->
   sharpening upscale to the screen's own pixels.
   Layers: 0 = solid world, 1 = petals / glowing specks, 2 = water. */
import * as THREE from 'three'
import { sharedUniforms, NOISE } from './material'

const VERT = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}'
const pass = (uniforms, fragmentShader, extra) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, ...extra })
const u = v => ({ value: v })
const HALF = { type: THREE.HalfFloatType, depthBuffer: false }

export function createEngine(canvas, { budget = 1100000, fps = 30, still = false, onReady, onLost, rest } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false
  renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false
  const U = sharedUniforms()
  const A = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) })
  const B = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })
  const R = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })
  const F = new THREE.WebGLRenderTarget(4, 4, HALF)
  const G = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false })                                  // the finished picture, before it is fitted to the screen
  const mips = [0, 1, 2, 3, 4].map(() => new THREE.WebGLRenderTarget(4, 4, HALF)), ups = [0, 1, 2, 3].map(() => new THREE.WebGLRenderTarget(4, 4, HALF))
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true
  U.uRefl.value = R.texture; Object.assign(U, { uScene: u(A.texture), uDepth: u(A.depthTexture), uRes: u(new THREE.Vector2()), uIP: u(new THREE.Matrix4()), uCW: u(new THREE.Matrix4()) })

  const copy = pass({ t: u(A.texture), d: u(A.depthTexture) }, 'uniform sampler2D t,d;varying vec2 vUv;void main(){vec4 c=texture2D(t,vUv);gl_FragColor=c.r>=0.&&c.g>=0.&&c.b>=0.?min(c,vec4(64.)):vec4(0.,0.,0.,1.);gl_FragDepth=texture2D(d,vUv).r;}', { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth })
  const air = pass({ d: U.uDepth, uIP: U.uIP, uCW: U.uCW, uTime: U.uTime, uSunDir: U.uSunDir, uSunCol: U.uSunCol, uFog: U.uFog, uSh: u(null), uShM: u(new THREE.Matrix4()), uEye: u(new THREE.Vector3()), uAir: u(1), uRes: U.uRes, uAo: u(.5) }, `
    uniform sampler2D d;uniform highp sampler2DShadow uSh;uniform mat4 uIP,uCW,uShM;uniform float uTime,uAir,uAo;uniform vec3 uSunDir,uSunCol,uFog,uEye;uniform vec2 uRes;varying vec2 vUv;${NOISE}
    vec3 vp(vec2 q){vec4 p=uIP*vec4(vec3(q,texture2D(d,q).r)*2.-1.,1.);return p.xyz/p.w;}
    void main(){
      float dz=texture2D(d,vUv).r;vec3 p=vp(vUv);float ign=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
      float ao=0.;
      if(dz<.99999){                                                    // ambient occlusion in the creases
        vec3 n=normalize(cross(dFdx(p),dFdy(p)));float rad=uAo/max(-p.z,.5);
        for(int i=0;i<10;i++){float a=(float(i)+ign)*2.4,k=(float(i)+.5)/10.;vec2 o=vec2(cos(a),sin(a)*uRes.x/uRes.y)*k*rad;
          vec3 v=vp(vUv+o)-p;float l=length(v);ao+=max(dot(v/l,n)-.12,0.)*smoothstep(uAo*2.4,0.,l);}
        ao=clamp(ao*.22,0.,.85);}
      vec3 w=(uCW*vec4(p,1.)).xyz,rd=w-uEye;float L=min(length(rd),34.);rd=normalize(rd);
      float s=0.,st=L/16.;                                               // sunbeams: fog that the sun actually reaches
      for(int i=0;i<16;i++){vec3 q=uEye+rd*st*(float(i)+ign);vec4 c=uShM*vec4(q,1.);c.xyz/=c.w;
        float lit=all(greaterThan(c.xyz,vec3(0.)))&&all(lessThan(c.xyz,vec3(1.)))?texture(uSh,c.xyz):1.;
        s+=lit*(exp(-max(q.y-uFog.y,0.)*uFog.z*.6)*.8+.2)*(.55+.9*vn(q.xz*.45+q.y*.3+uTime*.06));}
      float g=dot(rd,uSunDir),ph=.12+.9*pow(max(g,0.),6.)+.25*pow(max(g*.5+.5,0.),3.);
      gl_FragColor=vec4(uSunCol*s*st*ph*uAir*.012,1.-ao);}`)
  const down = pass({ t: u(null), px: u(new THREE.Vector2()) }, `uniform sampler2D t;uniform vec2 px;varying vec2 vUv;
    void main(){vec3 c=texture2D(t,vUv).rgb*.25;for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,mod(float(i),2.)<.5?-1.:1.);c+=texture2D(t,vUv+o*px).rgb*.125+texture2D(t,vUv+o*px*2.).rgb*.0625;}gl_FragColor=vec4(min(c,vec3(40.)),1.);}`)
  const up = pass({ t: u(null), b: u(null), px: u(new THREE.Vector2()) }, `uniform sampler2D t,b;uniform vec2 px;varying vec2 vUv;
    void main(){vec3 c=texture2D(t,vUv).rgb*.25;for(int i=0;i<8;i++){float a=float(i)*.7854;c+=texture2D(t,vUv+vec2(cos(a),sin(a))*px*1.4).rgb*.09375;}gl_FragColor=vec4(mix(texture2D(b,vUv).rgb,c,.62),1.);}`)
  const film = pass({ t: u(B.texture), d: U.uDepth, f: u(F.texture), g: u(ups[0].texture), b1: u(mips[0].texture), uTime: U.uTime, uRes: U.uRes, uIP: U.uIP, uExp: u(1), uBloom: u(.14), uFocus: u(new THREE.Vector2(9, .02)), uTint: u(new THREE.Vector3(1, 1, 1)), uCool: u(new THREE.Vector3(1, 1, 1)), uSat: u(1.08), uVig: u(.42) }, `
    uniform sampler2D t,d,f,g,b1;uniform float uTime,uExp,uBloom,uSat,uVig;uniform vec2 uRes,uFocus;uniform mat4 uIP;uniform vec3 uTint,uCool;varying vec2 vUv;
    vec3 aces(vec3 v){                                                   // ACES (RRT + ODT fit by Stephen Hill)
      v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;
      v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.432951)+.238081);
      return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.);}
    void main(){
      vec2 c=vUv-.5;float r2=dot(c,c);vec2 ca=c*r2*.0015;
      float z=texture2D(d,vUv).r;vec4 e=uIP*vec4(c*2.,z*2.-1.,1.);float dist=-e.z/e.w;
      vec3 col=vec3(texture2D(t,vUv-ca).r,texture2D(t,vUv).g,texture2D(t,vUv+ca).b);
      col=mix(col,texture2D(b1,vUv).rgb,clamp((abs(dist-uFocus.x)-uFocus.x*.6)*uFocus.y*.45,0.,.3));   // a hint of depth of field, far away only
      vec2 h=.75/uRes;vec4 a=vec4(0.);for(int i=0;i<4;i++)a+=texture2D(f,vUv+h*vec2(i<2?-1.5:1.5,mod(float(i),2.)<.5?-1.5:1.5))*.25;
      col=col*mix(1.,a.a,smoothstep(45.,8.,dist))+a.rgb;
      col=mix(col,texture2D(g,vUv).rgb,uBloom);
      col=aces(col*uExp*1.7);
      float l=dot(col,vec3(.2126,.7152,.0722));
      col=mix(vec3(l),col,uSat)*mix(uCool,uTint,smoothstep(.05,.75,l));                            // cool shadows, warm lights
      col*=1.-uVig*smoothstep(.12,.62,r2);
      col=mix(12.92*col,1.055*pow(max(col,1e-4),vec3(1./2.4))-.055,step(.0031308,col));
      gl_FragColor=vec4(col,1.);}`)
  /* Catmull-Rom upscale + contrast-adaptive sharpening: crisp edges without halos, on the screen's real pixels */
  const crisp = pass({ t: u(G.texture), uRes: U.uRes, uTime: U.uTime }, `
    uniform sampler2D t;uniform vec2 uRes;uniform float uTime;varying vec2 vUv;
    vec3 T(vec2 p){return texture2D(t,p/uRes).rgb;}
    void main(){
      vec2 p=vUv*uRes,c=floor(p-.5)+.5,f=p-c,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2,m=c+w2/w;
      vec3 up=T(vec2(m.x,c.y-1.))*w.x*w0.y+T(vec2(c.x-1.,m.y))*w0.x*w.y+T(m)*w.x*w.y+T(vec2(c.x+2.,m.y))*w3.x*w.y+T(vec2(m.x,c.y+2.))*w.x*w3.y;
      up/=w.x*w0.y+w0.x*w.y+w.x*w.y+w3.x*w.y+w.x*w3.y;
      vec3 a=T(p+vec2(0.,-1.)),b=T(p+vec2(-1.,0.)),d=T(p+vec2(1.,0.)),e=T(p+vec2(0.,1.)),lo=min(min(a,b),min(d,e)),hi=max(max(a,b),max(d,e));
      lo=min(lo,up);hi=max(hi,up);
      vec3 k=sqrt(clamp(min(lo,1.-hi)/max(hi,1e-3),0.,1.))*.9+.12;                              // less where contrast is already high
      vec3 col=clamp(up+(up-(a+b+d+e)*.25)*k,lo-.04,hi+.04);
      float n=fract(sin(dot(gl_FragCoord.xy+fract(uTime)*61.,vec2(12.9898,78.233)))*43758.5453);
      gl_FragColor=vec4(col+(n-.5)*.01,1.);}`)

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copy), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false
  const draw = (m, rt) => { quad.material = m; renderer.setRenderTarget(rt); renderer.render(quad, flat) }

  const mir = new THREE.PerspectiveCamera(), refM = new THREE.Matrix4(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4()
  let W = null, size = [4, 4], q1 = 1, frame = 0
  const ptr = { x: 0, y: 0, tx: 0, ty: 0 }

  function mirror() {                                                    // planar reflection: the world seen from below the water / floor
    const cam = W.camera, y = W.mirror
    refM.set(1, 0, 0, 0, 0, -1, 0, 2 * y, 0, 0, 1, 0, 0, 0, 0, 1)
    mir.matrixAutoUpdate = false; mir.matrixWorldAutoUpdate = false
    mir.matrixWorld.multiplyMatrices(refM, cam.matrixWorld).multiply(new THREE.Matrix4().makeScale(1, -1, 1)); mir.matrixWorldInverse.copy(mir.matrixWorld).invert()
    mir.projectionMatrix.copy(cam.projectionMatrix)
    U.uReflM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(mir.projectionMatrix).multiply(mir.matrixWorldInverse)
    plane.set(new THREE.Vector3(0, 1, 0), -y - .01).applyMatrix4(mir.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    const P = mir.projectionMatrix, e = P.elements                       // oblique near plane so nothing below the surface leaks in
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clip.multiplyScalar(2 / clip.dot(q))
    e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w; mir.projectionMatrixInverse.copy(P).invert()
    mir.layers.set(0); W.mirrorHide.forEach(o => { o.visible = false }); U.uRefl.value = black
    renderer.setRenderTarget(R); renderer.clear(); renderer.render(W.scene, mir)
    U.uRefl.value = R.texture; W.mirrorHide.forEach(o => { o.visible = true })
  }

  function render(time) {
    if (!W) return
    renderer.info.reset(); U.uTime.value = time
    W.update?.(time, ptr)
    const cam = W.camera; cam.updateMatrixWorld()
    U.uIP.value.copy(cam.projectionMatrixInverse); U.uCW.value.copy(cam.matrixWorld)
    if (!W.shadowed) { renderer.shadowMap.needsUpdate = true; W.shadowed = true }
    if (W.mirror != null && (still || frame % (q1 < .75 ? 3 : 2) === 0)) mirror()
    cam.layers.set(0); renderer.setRenderTarget(A); renderer.clear(); renderer.render(W.scene, cam)
    renderer.autoClear = false
    draw(copy, B)
    cam.layers.set(1); cam.layers.enable(2)
    const bg = W.scene.background; W.scene.background = null; renderer.render(W.scene, cam); W.scene.background = bg
    air.uniforms.uSh.value = W.sun.shadow.map.depthTexture; air.uniforms.uShM.value.copy(W.sun.shadow.matrix); air.uniforms.uEye.value.copy(cam.position)
    draw(air, F)
    let src = B.texture, w = B.width, h = B.height
    for (const m of mips) { down.uniforms.t.value = src; down.uniforms.px.value.set(1 / w, 1 / h); draw(down, m); src = m.texture; w = m.width; h = m.height }
    for (let i = 3; i >= 0; i--) { up.uniforms.t.value = src; up.uniforms.b.value = mips[i].texture; up.uniforms.px.value.set(1 / mips[i + 1].width, 1 / mips[i + 1].height); draw(up, ups[i]); src = ups[i].texture }
    draw(film, G); draw(crisp, null); renderer.autoClear = true; frame++
  }

  function resize(force) {
    const r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return
    const full = Math.min(Math.max(1, Math.min(2, devicePixelRatio || 1)), Math.sqrt(3.6e6 / (r.width * r.height)))      // the canvas matches the screen; the scene inside may be smaller
    const s = Math.min(full, Math.sqrt(budget / (r.width * r.height))) * q1, fw = Math.max(8, Math.round(r.width * full)), fh = Math.max(8, Math.round(r.height * full))
    const w = Math.max(8, Math.round(r.width * s)), h = Math.max(8, Math.round(r.height * s))
    if (!force && w === size[0] && h === size[1] && canvas.width === fw && canvas.height === fh) return
    size = [w, h]; renderer.setPixelRatio(1); renderer.setSize(fw, fh, false); G.setSize(w, h)
    A.setSize(w, h); B.setSize(w, h); R.setSize(w >> 1, h >> 1); F.setSize(w >> 1, h >> 1); U.uRes.value.set(w, h)
    mips.forEach((m, i) => m.setSize(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1))); ups.forEach((m, i) => m.setSize(mips[i].width, mips[i].height))
    if (W) aim()
  }
  function aim() {
    const c = W.camera, a = size[0] / size[1]; c.aspect = a
    c.fov = W.fov ? W.fov(a) : a < 1.3 ? Math.min(68, 2 * Math.atan(Math.tan(W.lens * Math.PI / 360) * Math.min(1.9, 1.3 / a)) * 180 / Math.PI) : W.lens
    c.updateProjectionMatrix()
  }
  function setWorld(w) {
    W = w; frame = 0; w.shadowed = false
    const k = w.look; for (const n of ['uSunDir', 'uSunCol', 'uFogCol', 'uFogSun', 'uFog', 'uRim']) U[n].value.copy(k[n])
    air.uniforms.uAir.value = k.air ?? 1; air.uniforms.uAo.value = k.ao ?? .5
    film.uniforms.uExp.value = k.exposure ?? 1; film.uniforms.uBloom.value = k.bloom ?? .14; film.uniforms.uSat.value = k.sat ?? 1.08; film.uniforms.uVig.value = k.vignette ?? .42
    film.uniforms.uFocus.value.set(...(k.focus || [9, .02])); film.uniforms.uTint.value.set(...(k.tint || [1.02, 1, .97])); film.uniforms.uCool.value.set(...(k.cool || [.94, .98, 1.08]))
    aim()
  }

  /* ---------- clock: caps the frame rate and trades resolution for smoothness on slower tablets ---------- */
  let raf = 0, on = true, last = 0, prev = 0, ema = 16, slow = 0, fast = 0, dead = false, shown = null
  const t0 = performance.now()
  const move = e => { ptr.tx = e.clientX / innerWidth * 2 - 1; ptr.ty = 1 - e.clientY / innerHeight * 2 }
  addEventListener('pointermove', move, { passive: true })
  const lost = e => { e.preventDefault(); dead = true; onLost?.() }                   // Android drops graphics memory of apps in the background
  canvas.addEventListener('webglcontextlost', lost)
  function tick(now) {
    raf = requestAnimationFrame(tick)
    if (prev) ema += (Math.min(now - prev, 400) - ema) * .08
    prev = now
    if (!W || dead || document.hidden || now - last < 1000 / fps - 3) return
    if (ema > 40) {                                                       // under 24 pictures a second
      if (q1 > .55) { if (++slow > 20) { q1 = Math.max(.55, q1 * .86); slow = 0; ema = 30; resize() } }
      else if (rest && ema > 60 && ++slow > 40) { cancelAnimationFrame(raf); slow = 0; q1 = 1; paint((now - t0) / 1000 + 12); return }     // too slow even at the lowest quality: keep a still, full-quality picture
    } else slow = Math.max(0, slow - 1)
    if (ema < 24 && q1 < 1) { if (++fast > 150) { q1 = Math.min(1, q1 * 1.12); fast = 0; resize() } } else fast = 0
    last = now; ptr.x += (ptr.tx - ptr.x) * .05; ptr.y += (ptr.ty - ptr.y) * .05
    paint((now - t0) / 1000 + 12)
  }
  function paint(t) { resize(); render(t); if (shown !== W) { shown = W; onReady?.(W) } }
  const ro = new ResizeObserver(() => { if (still && W && !dead) paint(12) }); ro.observe(canvas)
  const run = () => { cancelAnimationFrame(raf); prev = 0; if (!still && on) raf = requestAnimationFrame(tick) }
  return {
    renderer, U, ptr, render, resize,
    show(w) { setWorld(w); if (still) paint(12); else run() },
    async warm(w) {                                                       // compile in the background so a theme switch doesn't stall
      w.camera.layers.enableAll(); renderer.setRenderTarget(A)
      try { await renderer.compileAsync(w.scene, w.camera) } catch { /* compiles on first use instead */ }
      renderer.setRenderTarget(null)
    },
    get camera() { return W?.camera },
    get floats() { return !still && on && !dead ? W?.floats?.userData : null },      // what can be popped right now
    pause(p) { on = !p; run() }, wake: run,
    stop() {
      dead = true; cancelAnimationFrame(raf); ro.disconnect(); removeEventListener('pointermove', move); canvas.removeEventListener('webglcontextlost', lost)
      for (const t of [A, B, R, F, G, ...mips, ...ups]) t.dispose()
      renderer.dispose(); renderer.forceContextLoss()
    }
  }
}
export const disposeWorld = w => w.scene.traverse(o => { o.geometry?.dispose(); if (o.material) [].concat(o.material).forEach(m => m.dispose()); if (o.isInstancedMesh) o.dispose(); o.shadow?.map?.dispose?.() })
