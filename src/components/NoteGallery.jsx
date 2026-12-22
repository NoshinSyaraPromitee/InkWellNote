/* "Walk the library": notes hang as framed prints on the curved walls of a round hall (three.js).
   Scroll / drag to walk, tap a print to step closer, tap again to open it. */
import React, { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { Plus } from 'lucide-react'
import { GALLERY } from '../lib/themes'
import { strokePath } from '../lib/ink'
import { preview } from './Shell'

const MAX = 48 // most recent notes shown in the hall (the LIST view shows everything)
const TW = 480, TH = Math.round(480 * 1.36)
const TYPE_LABEL = { doc: 'DOCUMENT', ink: 'INK PAGE', canvas: 'CANVAS', kanban: 'BOARD', table: 'TABLE', pdf: 'PDF' }
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
const fontsFor = P => Promise.all([`600 40px "${P.head}"`, `400 ${P.bodySize}px "${P.body}"`, '500 15px "DM Mono"', 'italic 400 52px Newsreader']
  .map(f => document.fonts.load(f).catch(() => null)))

/* ---------- note "prints" drawn on canvas ---------- */
function wrapLines(x, text, maxW, maxLines) {
  const words = text.split(/\s+/), lines = []
  let cur = ''
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w
    if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; if (lines.length >= maxLines) break } else cur = t
  }
  if (lines.length < maxLines && cur) lines.push(cur)
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '\u2026')
  return lines
}
function drawStrokes(x, strokes, bx, by, bw, bh) {
  const pts = strokes.flatMap(s => s.pts)
  if (!pts.length) return
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const [px, py] of pts) { x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py) }
  const s = Math.min(bw / Math.max(1, x1 - x0), bh / Math.max(1, y1 - y0), 1)
  x.save(); x.translate(bx + (bw - (x1 - x0) * s) / 2, by); x.scale(s, s); x.translate(-x0, -y0)
  for (const st of strokes) { x.globalAlpha = st.tool === 'highlighter' ? .35 : 1; x.fillStyle = st.color; x.fill(new Path2D(strokePath(st))) }
  x.restore(); x.globalAlpha = 1
}
function printCanvas(n, P) {
  const c = document.createElement('canvas'); c.width = TW; c.height = TH
  const x = c.getContext('2d')
  x.fillStyle = P.paper; x.fillRect(0, 0, TW, TH)
  const g = x.createRadialGradient(TW / 2, TH / 2, TH * .2, TW / 2, TH / 2, TH * .75)
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(90,60,20,.16)'); x.fillStyle = g; x.fillRect(0, 0, TW, TH)
  const pad = 34
  x.fillStyle = P.accent; x.font = '500 15px "DM Mono"'; x.textBaseline = 'top'
  x.fillText((n ? TYPE_LABEL[n.type] || 'NOTE' : 'INKWELL') + (n?.pinned ? '  \u2605' : ''), pad, pad)
  x.fillStyle = P.ink
  if (!n) {
    x.font = `600 44px "${P.head}"`; wrapLines(x, 'Your first note goes here', TW - pad * 2, 3).forEach((l, i) => x.fillText(l, pad, 90 + i * 54))
    x.font = `400 ${P.bodySize}px "${P.body}"`; x.globalAlpha = .7
    wrapLines(x, 'Tap to start writing.', TW - pad * 2, 2).forEach((l, i) => x.fillText(l, pad, 280 + i * P.bodySize * 1.3))
    return c
  }
  x.font = `600 40px "${P.head}"`
  const tl = wrapLines(x, n.title || 'Untitled', TW - pad * 2, 2)
  tl.forEach((l, i) => x.fillText(l, pad, 70 + i * 48))
  let y = 70 + tl.length * 48 + 14
  x.fillStyle = P.accent; x.fillRect(pad, y, 80, 3); y += 22
  x.fillStyle = P.ink
  const area = [pad, y, TW - pad * 2, TH - y - 80]
  if (n.type === 'ink') drawStrokes(x, n.ink?.strokes || [], ...area)
  else if (n.type === 'canvas') {
    const items = n.board?.items || []
    let X0 = Infinity, Y0 = Infinity, X1 = -Infinity, Y1 = -Infinity
    items.forEach(i => { X0 = Math.min(X0, i.x); Y0 = Math.min(Y0, i.y); X1 = Math.max(X1, i.x + i.w); Y1 = Math.max(Y1, i.y + i.h) })
    if (items.length) {
      const s = Math.min(area[2] / (X1 - X0), area[3] / (Y1 - Y0), .6)
      items.slice(0, 30).forEach(i => { x.fillStyle = i.type === 'node' ? P.accent : (i.color || '#fff7c2'); x.fillRect(area[0] + (i.x - X0) * s, area[1] + (i.y - Y0) * s, i.w * s, i.h * s) })
    }
    drawStrokes(x, n.board?.strokes || [], ...area)
  } else if (n.type === 'kanban') {
    const cols = (n.kanban?.columns || []).slice(0, 4), cw = (area[2] - (cols.length - 1) * 10) / Math.max(1, cols.length)
    cols.forEach((col, ci) => {
      const cx = area[0] + ci * (cw + 10)
      x.globalAlpha = .12; x.fillStyle = P.ink; x.fillRect(cx, area[1], cw, area[3]); x.globalAlpha = 1
      x.fillStyle = P.ink; x.font = '600 16px "DM Mono"'; x.fillText(col.title.slice(0, 10), cx + 8, area[1] + 8)
      col.cards.slice(0, 6).forEach((k, i) => { x.fillStyle = '#ffffff'; x.fillRect(cx + 6, area[1] + 36 + i * 44, cw - 12, 36) })
    })
  } else if (n.type === 'table') {
    const cols = (n.table?.columns || []).slice(0, 3), rows = (n.table?.rows || []).slice(0, 9), cw = area[2] / Math.max(1, cols.length)
    x.font = '600 18px "DM Mono"'
    cols.forEach((c, i) => x.fillText(c.name.slice(0, 12), area[0] + i * cw, area[1]))
    x.font = `400 18px "${P.body}"`; x.globalAlpha = .85
    rows.forEach((r, ri) => cols.forEach((c, i) => x.fillText(String(r.cells?.[c.id] ?? '').slice(0, 14), area[0] + i * cw, area[1] + 34 + ri * 30)))
    x.globalAlpha = .25; for (let i = 0; i <= rows.length; i++) x.fillRect(area[0], area[1] + 26 + i * 30, area[2], 1); x.globalAlpha = 1
  } else {
    x.font = `400 ${P.bodySize}px "${P.body}"`; x.globalAlpha = .82
    const lh = P.bodySize * 1.32
    wrapLines(x, preview(n) || (n.type === 'pdf' ? `${n.pdf?.pages || ''} pages` : ''), area[2], Math.floor(area[3] / lh)).forEach((l, i) => x.fillText(l, area[0], area[1] + i * lh))
    x.globalAlpha = 1
  }
  x.font = '500 15px "DM Mono"'; x.fillStyle = P.ink; x.globalAlpha = .6
  x.fillText(new Date(n.date || n.updated).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase(), pad, TH - pad - 16)
  x.textAlign = 'right'; x.fillText((n.tags || []).slice(0, 2).map(t => '#' + t).join('  '), TW - pad, TH - pad - 16)
  return c
}
function labelCanvas(n, P) {
  const c = document.createElement('canvas'); c.width = 640; c.height = 200
  const x = c.getContext('2d'); x.fillStyle = P.ui; x.textBaseline = 'alphabetic'
  x.font = 'italic 400 52px Newsreader'; x.fillText((n?.title || 'A new page').slice(0, 26), 20, 70)
  x.font = '400 28px "DM Mono"'; x.globalAlpha = .7
  x.fillText(n ? `${new Date(n.updated).getFullYear()} \u00b7 ${TYPE_LABEL[n.type] || 'NOTE'}` : 'TAP TO BEGIN', 20, 130)
  return c
}

/* ---------- textures for the hall ---------- */
const tex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t }
function gradTex(stops) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d')
  const g = x.createLinearGradient(0, 0, 0, 256); stops.forEach(([o, col]) => g.addColorStop(o, col)); x.fillStyle = g; x.fillRect(0, 0, 4, 256)
  return tex(c)
}
function radialTex(inner, outer, a) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d')
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, inner); g.addColorStop(a, inner); g.addColorStop(1, outer)
  x.fillStyle = g; x.fillRect(0, 0, 256, 256); return tex(c)
}
function topGlowTex(rgb, a) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const x = c.getContext('2d')
  x.save(); x.translate(128, 186); x.scale(1, 1.3)
  const g = x.createRadialGradient(0, 0, 0, 0, 0, 128)
  g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(.32, `rgba(${rgb},${a * .62})`); g.addColorStop(.66, `rgba(${rgb},${a * .2})`); g.addColorStop(1, `rgba(${rgb},0)`)
  x.fillStyle = g; x.fillRect(-128, -186, 256, 512); x.restore()
  x.globalCompositeOperation = 'destination-in'
  const v = x.createLinearGradient(0, 0, 0, 512); v.addColorStop(0, '#000'); v.addColorStop(.4, '#000'); v.addColorStop(.7, 'rgba(0,0,0,.16)'); v.addColorStop(.9, 'rgba(0,0,0,0)')
  x.fillStyle = v; x.fillRect(0, 0, 256, 512)
  return tex(c)
}
const shade = (hex, f) => { const c = new THREE.Color(hex); c.multiplyScalar(f); return '#' + c.getHexString() }
function bentPlane(w, h, rr, sign) {
  const geo = new THREE.PlaneGeometry(w, h, 32, 1), p = geo.attributes.position
  for (let i = 0; i < p.count; i++) { const px = p.getX(i); p.setZ(i, sign * (rr - Math.sqrt(rr * rr - px * px))) }
  p.needsUpdate = true; return geo
}

/* ---------- component ---------- */
export default function NoteGallery({ notes, theme, mode, open, onNew, headline, toggle }) {
  const wrapRef = useRef(null), canvasRef = useRef(null), pillRef = useRef(null), flyRef = useRef(null), hintRef = useRef(null)
  const api = useRef({})
  const [ready, setReady] = useState(false)
  const [fontsOk, setFontsOk] = useState(false)
  const shown = notes.slice(0, MAX)
  const key = shown.map(n => n.id + ':' + n.updated).join('|')
  const P = GALLERY[mode === 'dark' && (theme === 'ocean' || theme === 'cottage') ? theme + 'Dark' : theme]

  useEffect(() => { let alive = true; fontsFor(P).then(() => alive && setFontsOk(true)); return () => { alive = false } }, [P])

  useEffect(() => {
    if (!fontsOk) return
    const wrap = wrapRef.current, canvas = canvasRef.current
    let disposed = false, raf = 0
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(P.wall)
    const camera = new THREE.PerspectiveCamera(56, 1, .05, 120)
    const disposables = []
    const track = o => (disposables.push(o), o)

    const list = shown.length ? shown : [null]
    const N = Math.max(36, list.length), R = N / 2, RIN = R - 5.8, H = 6.2, STEP = Math.PI * 2 / N
    const PW = 1.36, PH = PW * 1.36, PY = 1.95
    scene.fog = new THREE.Fog(new THREE.Color(P.wall), 10, 46)

    const light = !!P.light
    const outer = new THREE.Mesh(track(new THREE.CylinderGeometry(R, R, H, 160, 1, true)), track(new THREE.MeshBasicMaterial({ side: THREE.BackSide,
      map: track(gradTex([[0, shade(P.wall, light ? .92 : .75)], [.2, P.wallHi], [.6, P.wallHi], [.86, P.wall], [1, shade(P.wall, light ? .9 : .65)]])) })))
    outer.position.y = H / 2; scene.add(outer)
    const inner = new THREE.Mesh(track(new THREE.CylinderGeometry(RIN, RIN, H, 120, 1, true)), track(new THREE.MeshBasicMaterial({
      map: track(gradTex([[0, shade(P.wall, light ? .9 : .7)], [.3, P.wallHi], [.8, P.wall], [1, shade(P.wall, light ? .88 : .62)]])) })))
    inner.position.y = H / 2; scene.add(inner)
    const fc = document.createElement('canvas'); fc.width = fc.height = 512; const fx = fc.getContext('2d')
    const fg = fx.createRadialGradient(256, 256, 256 * RIN / R, 256, 256, 256); fg.addColorStop(0, shade(P.floor, .85)); fg.addColorStop(.55, P.floor); fg.addColorStop(1, shade(P.floor, .9))
    fx.fillStyle = fg; fx.fillRect(0, 0, 512, 512)
    const floor = new THREE.Mesh(track(new THREE.CircleGeometry(R, 160)), track(new THREE.MeshBasicMaterial({ map: track(tex(fc)) })))
    floor.rotation.x = -Math.PI / 2; scene.add(floor)
    const ceil = new THREE.Mesh(track(new THREE.CircleGeometry(R, 160)), track(new THREE.MeshBasicMaterial({ color: shade(P.wall, light ? .95 : .85), side: THREE.BackSide })))
    ceil.rotation.x = -Math.PI / 2; ceil.position.y = H; scene.add(ceil)

    const glowTex = track(topGlowTex(P.glow, light ? .55 : .95)), shadowTex = track(radialTex('rgba(0,0,0,0.45)', 'rgba(0,0,0,0)', .25))
    const frameMat = track(new THREE.MeshBasicMaterial({ color: P.frame }))
    const frameGeo = track(new THREE.BoxGeometry(PW + .07, PH + .07, .06)), printGeo = track(new THREE.PlaneGeometry(PW, PH))
    const GW = PW * 1.75, GH = PH * 1.6, GY = PY + PH * .276
    const haloOut = track(bentPlane(GW, GH, R - .02, 1)), haloIn = track(bentPlane(GW, GH, RIN + .02, -1))
    const shadowGeo = track(new THREE.PlaneGeometry(PW * 1.25, PH * 1.18)), labelGeo = track(new THREE.PlaneGeometry(.92, .92 * 200 / 640))
    const prints = list.map(n => { const c = printCanvas(n, P); return { c, t: track(tex(c)), l: track(tex(labelCanvas(n, P))) } })
    prints.forEach(p => { p.t.anisotropy = renderer.capabilities.getMaxAnisotropy() })

    const frames = [], slots = []
    for (let s = 0; s < N; s++) slots.push({ side: 'out', a: s * STEP, idx: s % list.length })
    const NI = Math.round(N * 2 / 3)
    for (let k = 0; k < NI; k++) slots.push({ side: 'in', a: (k + .5) * Math.PI * 2 / NI, idx: (k + Math.min(4, list.length - 1)) % list.length })
    slots.forEach(({ side, a, idx }, s) => {
      const g = new THREE.Group(), rr = side === 'out' ? R - .02 : RIN + .02
      g.position.set(rr * Math.cos(a), 0, rr * Math.sin(a))
      if (side === 'out') g.lookAt(0, 0, 0); else g.lookAt(2 * g.position.x, 0, 2 * g.position.z)
      const halo = new THREE.Mesh(side === 'out' ? haloOut : haloIn, track(new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false })))
      halo.position.set(0, GY, .005); g.add(halo)
      const sh = new THREE.Mesh(shadowGeo, track(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })))
      sh.position.set(.05, PY - .06, .01); g.add(sh)
      const fr = new THREE.Mesh(frameGeo, frameMat); fr.position.set(0, PY, .045); g.add(fr)
      const pr = new THREE.Mesh(printGeo, track(new THREE.MeshBasicMaterial({ map: prints[idx].t }))); pr.position.set(0, PY, .077); g.add(pr)
      pr.userData.slot = s
      const lb = new THREE.Mesh(labelGeo, track(new THREE.MeshBasicMaterial({ map: prints[idx].l, transparent: true })))
      lb.position.set(-PW / 2 + .46, PY - PH / 2 - .38, .02); g.add(lb)
      scene.add(g); frames.push({ slot: s, idx, side, a, group: g, print: pr })
    })

    /* ---------- camera poses (from the print-gallery walk) ---------- */
    const size = { w: 1, h: 1 }
    const portrait = () => size.w < size.h
    const D = () => portrait() ? .14 + STEP * .9 : .14
    const WALK = () => portrait() ? { r: R - 2.6, yaw: -.42, y: 1.9, pitch: -.1 } : { r: R - 2.4, yaw: -.3, y: 1.92, pitch: -.12 }
    const FOCUS = side => portrait()
      ? (side === 'in' ? { r: RIN + 5.2, yaw: -Math.PI / 2, y: PY - 1.05, pitch: 0 } : { r: R - 5.2, yaw: Math.PI / 2, y: PY - 1.05, pitch: 0 })
      : (side === 'in' ? { r: RIN + 4.26, yaw: -Math.PI / 2, y: PY - .52, pitch: 0 } : { r: R - 4.26, yaw: Math.PI / 2, y: PY - .52, pitch: 0 })
    const poseFor = (kind, th, side = 'out') => ({ th, ...(kind === 'walk' ? WALK() : FOCUS(side)) })
    const tmpL = new THREE.Vector3(), tmpV = new THREE.Vector3()
    function applyPose(p) {
      const c = Math.cos(p.th), s = Math.sin(p.th)
      camera.position.set(p.r * c, p.y, p.r * s)
      const tx = s, tz = -c
      const dx = Math.cos(p.yaw) * tx + Math.sin(p.yaw) * c, dz = Math.cos(p.yaw) * tz + Math.sin(p.yaw) * s
      tmpL.set(camera.position.x + dx, p.y + p.pitch, camera.position.z + dz); camera.lookAt(tmpL)
    }
    const lerp = (a, b, t) => a + (b - a) * t
    const glidePose = (a, b, t) => { const m = 1 - Math.pow(1 - t, 4), q = 1 - Math.pow(1 - t, 2), c = 1 - Math.pow(1 - t, 3)
      return { th: lerp(a.th, b.th, m), r: lerp(a.r, b.r, c), yaw: lerp(a.yaw, b.yaw, q), y: lerp(a.y, b.y, c), pitch: lerp(a.pitch, b.pitch, c) } }
    const mixPose = (a, b, t) => ({ th: lerp(a.th, b.th, t), r: lerp(a.r, b.r, t), yaw: lerp(a.yaw, b.yaw, t), y: lerp(a.y, b.y, t), pitch: lerp(a.pitch, b.pitch, t) })

    const st = { mode: 'walk', th: 0, thTarget: 0, glide: null, focusSlot: -1, pose: null }
    st.th = st.thTarget = D(); st.pose = poseFor('walk', st.th)
    const walkPose = () => poseFor('walk', st.th)
    const GLIDE = reduce ? 0 : 950
    function startGlide(to, then) { st.glide = { from: { ...st.pose }, to, t0: performance.now(), dur: GLIDE, then }; st.mode = 'glide' }
    function setHint(focus) {
      const el = hintRef.current; if (!el) return
      el.children[0].textContent = focus ? 'Tap the note again to open it' : 'Scroll or drag to walk round'
      el.children[1].textContent = focus ? 'Esc or tap away to step back' : 'Tap a note to look closer'
    }
    function focusSlot(s) {
      const f = frames[s]
      let a = f.a; while (a - st.pose.th > Math.PI) a -= Math.PI * 2; while (a - st.pose.th < -Math.PI) a += Math.PI * 2
      st.focusSlot = s; setHint(true)
      startGlide(poseFor('focus', a, f.side), () => { st.mode = 'focus'; st.th = st.thTarget = a + D() })
    }
    function stepBack() {
      if (st.mode !== 'focus') return
      st.th = st.thTarget = st.pose.th + D(); setHint(false); pillRef.current?.classList.remove('on')
      startGlide(walkPose(), () => { st.mode = 'walk'; st.focusSlot = -1 })
    }
    const stepPrint = d => { if (st.mode === 'focus') stepBack(); st.thTarget = (Math.round((st.thTarget - D()) / STEP) - d) * STEP + D() }

    function rectOf() { return wrap.getBoundingClientRect() }
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
    const meshes = frames.map(f => f.print)
    function pick(cx, cy) {
      const r = rectOf(); ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera)
      const hit = ray.intersectObjects(meshes, false)[0]; return hit ? hit.object.userData.slot : -1
    }
    function projectSlot(s) {
      const f = frames[s], pts = [[-PW / 2, PY + PH / 2], [PW / 2, PY + PH / 2], [-PW / 2, PY - PH / 2], [PW / 2, PY - PH / 2]]
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
      pts.forEach(([px, py]) => { tmpV.set(px, py, .08); f.group.localToWorld(tmpV); tmpV.project(camera)
        const sx = (tmpV.x + 1) / 2 * size.w, sy = (1 - tmpV.y) / 2 * size.h; x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy) })
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
    }
    function openSlot(s) {
      const n = list[frames[s].idx]
      if (!n) { onNew(); return }
      const r = projectSlot(s), fl = flyRef.current
      if (!fl || reduce) { open(n.id); return }
      fl.style.backgroundImage = `url(${prints[frames[s].idx].c.toDataURL('image/jpeg', .85)})`
      const tw = Math.min(size.w * .55, 560), th = tw * 1.36, tx = (size.w - tw) / 2, ty = Math.max(20, (size.h - th) / 2)
      fl.style.width = tw + 'px'; fl.style.height = th + 'px'; fl.style.display = 'block'
      const a = fl.animate([{ transform: `translate(${r.x}px,${r.y}px) scale(${r.w / tw},${r.h / th})`, opacity: 1 },
        { transform: `translate(${tx}px,${ty}px) scale(1,1)`, opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.25,.75,.25,1)', fill: 'forwards' })
      a.onfinish = () => open(n.id)
    }

    /* ---------- input ---------- */
    const onWheel = e => {
      e.preventDefault()
      if (st.mode === 'focus') { stepBack(); return }
      if (st.mode !== 'walk') return
      st.thTarget -= (e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY) * .0016
    }
    let drag = null
    const pointer = { x: -1, y: -1 }
    const onDown = e => { if (e.target !== canvas) return; drag = { x: e.clientX, y: e.clientY, th: st.thTarget, moved: false, id: e.pointerId } }
    const onMove = e => {
      pointer.x = e.clientX; pointer.y = e.clientY
      if (!drag || drag.id !== e.pointerId) return
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y
      if (Math.max(Math.abs(dx), Math.abs(dy)) > 6 && !drag.moved) { drag.moved = true; wrap.classList.add('dragging'); if (st.mode === 'focus') { stepBack(); drag = null; wrap.classList.remove('dragging'); return } }
      if (drag.moved && st.mode === 'walk') st.thTarget = drag.th + (Math.abs(dx) > Math.abs(dy) ? dx : dy) * (e.pointerType === 'mouse' ? .0022 : .0042)
    }
    const onUp = e => {
      if (!drag || drag.id !== e.pointerId) return
      const wasDrag = drag.moved; drag = null; wrap.classList.remove('dragging')
      if (wasDrag) return
      const s = pick(e.clientX, e.clientY)
      if (st.mode === 'walk' && s >= 0) focusSlot(s)
      else if (st.mode === 'focus') { if (s === st.focusSlot) openSlot(s); else if (s >= 0) focusSlot(s); else stepBack() }
    }
    const onKey = e => {
      if (e.target.closest?.('input,textarea,select,[contenteditable]')) return
      if (e.key === 'Escape') stepBack()
      if (st.mode === 'walk' && ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) stepPrint(e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1)
      if (st.mode === 'focus' && e.key === 'Enter') openSlot(st.focusSlot)
    }
    wrap.addEventListener('wheel', onWheel, { passive: false })
    wrap.addEventListener('pointerdown', onDown)
    addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); addEventListener('keydown', onKey)
    api.current = { prev: () => stepPrint(-1), next: () => stepPrint(1) }

    function resize() {
      const r = rectOf(); size.w = Math.max(1, r.width); size.h = Math.max(1, r.height)
      renderer.setSize(size.w, size.h, false); camera.aspect = size.w / size.h
      camera.fov = size.w / size.h < 1 ? 70 : 56; camera.updateProjectionMatrix()
    }
    const ro = new ResizeObserver(resize); ro.observe(wrap); resize()

    /* ---------- entrance + loop ---------- */
    const end = poseFor('walk', st.th)
    let intro = { t0: performance.now(), dur: reduce ? 0 : 1400, from: { ...end, th: end.th + .16, r: end.r - .35 }, to: end }
    let last = performance.now()
    const pill = pillRef.current
    function tick(now) {
      if (disposed) return
      const dt = Math.min(.05, (now - last) / 1000); last = now
      if (intro) { const t = intro.dur ? Math.min(1, (now - intro.t0) / intro.dur) : 1; st.pose = mixPose(intro.from, intro.to, t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)); if (t >= 1) intro = null }
      else if (st.mode === 'walk') { const k = reduce ? 1 : 1 - Math.exp(-dt / .36); st.th += (st.thTarget - st.th) * k; st.pose = walkPose() }
      else if (st.mode === 'glide') { const g = st.glide, t = g.dur ? Math.min(1, (now - g.t0) / g.dur) : 1; st.pose = glidePose(g.from, g.to, t); if (t >= 1) { st.glide = null; g.then && g.then() } }
      applyPose(st.pose)
      const r = rectOf()
      if (st.mode === 'focus' && pill) {
        const fine = matchMedia('(pointer:fine)').matches
        if (fine && pointer.x >= 0) {
          const on = pick(pointer.x, pointer.y) === st.focusSlot; pill.classList.toggle('on', on)
          if (on) pill.style.transform = `translate(${pointer.x - r.left}px,${pointer.y - r.top}px) translate(-50%,-50%)`
        } else {
          const p = projectSlot(st.focusSlot); pill.classList.add('on')
          pill.style.transform = `translate(${p.x + p.w / 2}px,${p.y + p.h * .55}px) translate(-50%,-50%)`
        }
      } else pill?.classList.remove('on')
      if (st.mode === 'walk' && pointer.x >= 0 && !drag && matchMedia('(pointer:fine)').matches) canvas.style.cursor = pick(pointer.x, pointer.y) >= 0 ? 'pointer' : ''
      renderer.render(scene, camera)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    setReady(true)

    return () => {
      disposed = true; cancelAnimationFrame(raf); ro.disconnect()
      wrap.removeEventListener('wheel', onWheel); wrap.removeEventListener('pointerdown', onDown)
      removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('keydown', onKey)
      disposables.forEach(d => d.dispose && d.dispose()); renderer.dispose()
    }
    // eslint-disable-next-line
  }, [key, theme, mode, fontsOk])

  return (
    <div className={'gallery g-' + theme + (P.light ? ' light' : '') + (ready ? ' ready' : '')} ref={wrapRef} style={{ '--g-ui': P.ui, '--g-wall': P.wall }}>
      <canvas ref={canvasRef} className="g-canvas" />
      <div className="g-veil" />
      <div className="g-ui">
        <button className="g-new" onClick={onNew}><Plus size={16} /> NEW NOTE</button>
        <div className="g-arrows">
          <button className="g-rbtn" onClick={() => api.current.prev?.()} aria-label="Previous note"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M19 12H5m6-6-6 6 6 6" /></svg></button>
          <button className="g-rbtn" onClick={() => api.current.next?.()} aria-label="Next note"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M5 12h14m-6-6 6 6-6 6" /></svg></button>
        </div>
        <div className="g-toggle">{toggle}</div>
        <div className="g-cap">
          <h1 className="g-headline"><span className="g-mask"><span>{headline}</span></span></h1>
          {notes.length > MAX && <p className="g-more">Showing your {MAX} latest notes. Switch to LIST to see all {notes.length}.</p>}
        </div>
      </div>
      <div className="g-pill" ref={pillRef}>OPEN THE NOTE</div>
      <div className="g-flyer" ref={flyRef} />
    </div>)
}