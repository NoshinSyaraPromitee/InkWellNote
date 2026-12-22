/* Runs a full-screen fragment shader on a canvas (the "live" theme backgrounds) and renders
   cached still frames of it (note-card thumbnails). Shared by every theme.

   Speed:
   - shaders compile in the background where the browser supports it (KHR_parallel_shader_compile),
     so the page never freezes; a painted gradient shows until the first frame is ready, then it fades in.
   - the scene is drawn at a capped pixel count (it sits behind frosted glass, so it never needs full
     resolution), and the resolution drops automatically if the tablet can't keep up. */
const VERT = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`

function beginProgram(gl, frag) {
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o }
  const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, frag)
  const pr = gl.createProgram()
  gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr)
  return { pr, vs, fs }
}

function finishProgram(gl, P) {
  if (!gl.getProgramParameter(P.pr, gl.LINK_STATUS))
    throw new Error(gl.getShaderInfoLog(P.fs) || gl.getProgramInfoLog(P.pr) || 'link failed')
  const u = n => gl.getUniformLocation(P.pr, n)
  return { pr: P.pr, res: u('uRes'), time: u('uTime'), night: u('uNight'), warm: u('uWarm'), hor: u('uHorizon'), ptr: u('uPtr') }
}

function useProgram(gl, U) {
  gl.useProgram(U.pr)
  if (!gl.__tri) {
    gl.__tri = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, gl.__tri)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.__tri)
  const loc = gl.getAttribLocation(U.pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
}

/** Animate `frag` on `canvas`. Returns { stop, set, setScene } or null when WebGL is unavailable.
    budget = most pixels drawn per frame; still = draw one frame only (battery saver).
    setScene(frag) switches to another shader: it compiles in the background while the current scene
    keeps playing, and compiled scenes are kept, so switching back to a theme is instant. */
export function startLive(canvas, frag, { night = 0, warm = 0, horizon = .5, scale = .6, fps = 30, still = false, budget = 560000 } = {}) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer: false })
  if (!gl || gl.isContextLost()) return null
  const par = gl.getExtension('KHR_parallel_shader_compile')
  const cache = new Map()          // frag -> { P, U }
  let U = null, want = null        // what is drawn now / what we are switching to
  const reduce = still || matchMedia('(prefers-reduced-motion: reduce)').matches
  let raf = 0, last = 0, prev = 0, stopped = false, ema = 1000 / 60, slow = 0, fast = 0, q = 1
  const t0 = performance.now()
  const opts = { night, warm, horizon }
  const ptr = { x: 0, y: 0, tx: 0, ty: 0 }
  const onMove = e => { ptr.tx = (e.clientX / innerWidth) * 2 - 1; ptr.ty = -((e.clientY / innerHeight) * 2 - 1) }
  addEventListener('pointermove', onMove, { passive: true })
  const request = f => {
    if (!cache.has(f)) cache.set(f, { P: beginProgram(gl, f), U: null, failed: false })
    want = f
  }
  const resolve = () => {          // swap in the wanted scene once it has compiled
    if (want === null) return
    const e = cache.get(want)
    if (e.failed) { want = null; return }
    if (!e.U) {
      if (par && !gl.getProgramParameter(e.P.pr, par.COMPLETION_STATUS_KHR)) return
      try { e.U = finishProgram(gl, e.P) } catch (x) { e.failed = true; console.warn('live scene', x); want = null; return }
    }
    U = e.U; useProgram(gl, U); want = null
    canvas.dispatchEvent(new Event('scenechange'))
  }
  // compile the other themes' scenes one at a time while the tablet is idle,
  // so switching theme later is an instant swap instead of a fresh compile
  let warmQ = [], warmT = 0, warmDraw = []
  const idle = f => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 3000 }) : setTimeout(f, 300))
  const warmNext = () => {
    warmT = 0
    if (stopped && !reduce) return
    const f = warmQ.shift(); if (!f) return
    if (!cache.has(f)) cache.set(f, { P: beginProgram(gl, f), U: null, failed: false })
    const e = cache.get(f)
    const finish = () => {
      if (gl.isContextLost()) return
      if (!e.U && !e.failed) {
        if (par && !gl.getProgramParameter(e.P.pr, par.COMPLETION_STATUS_KHR)) { warmT = setTimeout(finish, 120); return }
        try {
          e.U = finishProgram(gl, e.P)
          warmDraw.push(e.U)        // drawn once (1 pixel) inside the next frame: some drivers finish compiling on first draw
          canvas.dispatchEvent(new Event('scenewarm'))
        } catch (x) { e.failed = true }
      }
      warmT = idle(warmNext)
    }
    finish()
  }
  const size = () => {
    const r = canvas.getBoundingClientRect()
    let s = Math.min(1.5, devicePixelRatio || 1) * scale
    const px = r.width * r.height * s * s
    if (px > budget) s *= Math.sqrt(budget / px)
    s *= q
    const w = Math.max(2, Math.round(r.width * s)), h = Math.max(2, Math.round(r.height * s))
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    gl.viewport(0, 0, w, h)
  }
  const draw = now => {
    if (stopped) return
    raf = requestAnimationFrame(draw)
    if (prev) ema += ((now - prev) - ema) * .05
    prev = now
    if (gl.isContextLost()) return
    resolve()
    if (!U) return
    if (document.hidden || now - last < 1000 / fps - 2) return
    last = now
    // dynamic resolution: steady frames slower than ~22 fps -> draw fewer pixels
    if (!reduce) {
      if (ema > 45) { if (++slow > 40 && q > .45) { q *= .8; slow = 0 } } else slow = 0
      if (ema < 24) { if (++fast > 400 && q < 1) { q = Math.min(1, q * 1.12); fast = 0 } } else fast = 0
    }
    if (warmDraw.length) {          // hidden 1-pixel draws; the full frame below paints over them
      for (const W of warmDraw) { useProgram(gl, W); gl.viewport(0, 0, 1, 1); gl.uniform2f(W.res, 1, 1); gl.drawArrays(gl.TRIANGLES, 0, 3) }
      warmDraw = []; useProgram(gl, U)
    }
    size()
    ptr.x += (ptr.tx - ptr.x) * .04; ptr.y += (ptr.ty - ptr.y) * .04
    gl.uniform2f(U.res, canvas.width, canvas.height)
    gl.uniform1f(U.time, reduce ? 12 : (now - t0) / 1000 + 12)
    gl.uniform1f(U.night, opts.night); gl.uniform1f(U.warm, opts.warm); gl.uniform1f(U.hor, opts.horizon)
    gl.uniform2f(U.ptr, ptr.x, ptr.y)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    canvas.classList.add('ready')
    if (reduce && want === null) { stopped = true; cancelAnimationFrame(raf) }
  }
  const wake = () => { if (stopped) { stopped = false; last = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(draw) } }
  const redraw = () => { if (reduce) wake() }
  request(frag)
  raf = requestAnimationFrame(draw)
  addEventListener('resize', redraw)
  return {
    stop() { stopped = true; warmQ = []; clearTimeout(warmT); cancelAnimationFrame(raf); removeEventListener('pointermove', onMove); removeEventListener('resize', redraw); gl.getExtension('WEBGL_lose_context')?.loseContext() },
    set(o) { Object.assign(opts, o); redraw() },
    setScene(f) { if (cache.get(f)?.U === U && U) return; request(f); wake() },
    preload(list) { warmQ = list.filter(f => !cache.has(f)); if (!warmT) warmT = setTimeout(() => idle(warmNext), 1500) }
  }
}

/** A still frame of `frag` as a JPEG data URL. Cached per shader + settings. */
const stills = new Map()
let still = null
export function liveStill(name, frag, w, h, { night = 0, warm = 0, horizon = .5, time = 20 } = {}) {
  const key = [name, w, h, night, warm, horizon, time].join(',')
  if (stills.has(key)) return stills.get(key)
  try {
    if (!still) {
      const c = document.createElement('canvas')
      const gl = c.getContext('webgl', { preserveDrawingBuffer: true, antialias: false, depth: false })
      if (!gl) return null
      still = { c, gl, progs: new Map() }
    }
    const { c, gl, progs } = still
    if (!progs.has(name)) progs.set(name, finishProgram(gl, beginProgram(gl, frag)))
    const U = progs.get(name); useProgram(gl, U)
    c.width = Math.round(w * 1.5); c.height = Math.round(h * 1.5); gl.viewport(0, 0, c.width, c.height)
    gl.uniform2f(U.res, c.width, c.height); gl.uniform1f(U.time, time)
    gl.uniform1f(U.night, night); gl.uniform1f(U.warm, warm); gl.uniform1f(U.hor, horizon); gl.uniform2f(U.ptr, 0, 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    const url = c.toDataURL('image/jpeg', .82)
    stills.set(key, url); return url
  } catch { return null }
}