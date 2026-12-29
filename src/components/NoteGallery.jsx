/* "Walk the library": notes hang as framed prints in a round arcade around a courtyard (world/hall.js).
   Scroll / drag to walk, tap a print to step closer, tap again to open it. Some frames are doorways to other themes. */
import { BAY, TURN, along, catchTree, pageX, stopAt, stopX } from '../lib/walk'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { Plus, ZoomIn, ZoomOut } from 'lucide-react'
import { GALLERY, THEMES } from '../lib/themes'
import { strokePath } from '../lib/ink'
import { preview } from './Shell'
import { createEngine, disposeWorld } from '../world/engine'
import { buildHall, PRINT } from '../world/hall'
import { posterUrl } from './Decor'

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
  if (n.type === 'canvas') {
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
    const words = preview(n) || (n.type === 'pdf' ? `${n.pdf?.pages || ''} pages` : ''), ink = n.ink?.strokes || []
    const rows = wrapLines(x, words, area[2], Math.floor(area[3] / lh * (ink.length ? .4 : 1))); rows.forEach((l, i) => x.fillText(l, area[0], area[1] + i * lh))
    if (ink.length) { const top = words ? rows.length * lh + 14 : 0; drawStrokes(x, ink, area[0], area[1] + top, area[2], area[3] - top) }
    x.globalAlpha = 1
  }
  x.font = '500 15px "DM Mono"'; x.fillStyle = P.ink; x.globalAlpha = .6
  x.fillText(new Date(n.date || n.updated).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase(), pad, TH - pad - 16)
  x.textAlign = 'right'; x.fillText((n.tags || []).slice(0, 2).map(t => '#' + t).join('  '), TW - pad, TH - pad - 16)
  return c
}
/* a painted doorway to another theme */
function doorCanvas(theme, P, redraw) {
  const c = document.createElement('canvas'); c.width = TW; c.height = TH
  const x = c.getContext('2d'); x.fillStyle = '#1b1613'; x.fillRect(0, 0, TW, TH)
  const im = new Image()
  im.onload = () => {
    const s = Math.max(TW / im.width, TH / im.height), w = im.width * s, h = im.height * s, fx = { cottage: .66, autumn: .74, ocean: .78, library: .5, girl: .08 }[theme]
    x.drawImage(im, (TW - w) * fx, (TH - h) / 2, w, h)
    const g = x.createLinearGradient(0, TH * .7, 0, TH); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.72)'); x.fillStyle = g; x.fillRect(0, 0, TW, TH)
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '500 15px "DM Mono"'; x.fillText('STEP INTO', TW / 2, TH - 84); x.font = 'italic 400 46px Newsreader'; x.fillText(THEMES[theme].name, TW / 2, TH - 38); redraw()
  }
  im.src = posterUrl(theme); return c
}
function labelCanvas(n, P) {
  const c = document.createElement('canvas'); c.width = 640; c.height = 200
  const x = c.getContext('2d'); x.textAlign = 'center'; x.fillStyle = P.light ? '#2a2a2a' : '#f4e6c8'; x.shadowColor = P.light ? 'rgba(255,255,255,.7)' : 'rgba(0,0,0,.8)'; x.shadowBlur = 10
  x.font = 'italic 400 52px Newsreader'; x.fillText((n?.door ? THEMES[n.door].name : n?.title || 'A new page').slice(0, 26), 320, 70)
  x.font = '400 28px "DM Mono"'; x.globalAlpha = .7
  x.fillText(n?.door ? 'DOORWAY' : n ? `${new Date(n.updated).getFullYear()} \u00b7 ${TYPE_LABEL[n.type] || 'NOTE'}` : 'TAP TO BEGIN', 320, 130)
  return c
}

/* Drawn prints are kept between rebuilds (the hall rebuilds whenever any note changes),
   so only new or edited notes are redrawn. Only the current set is kept, so it can't grow. */
let printCache = new Map()
function drawPrints(list, P, key, redraw) {
  const next = new Map()
  const out = list.map(n => {
    const k = key + (n ? (n.door || n.id + ':' + n.updated) : 'empty')
    const hit = printCache.get(k) || { c: n?.door ? doorCanvas(n.door, P, redraw) : printCanvas(n, P), l: labelCanvas(n, P) }
    next.set(k, hit); return hit
  })
  printCache = next
  return out
}

const tex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t }

/* ---------- component ---------- */
/* If the device takes the graphics memory back (common on Android), a fresh gallery replaces the lost one. */
let toured = ''                                                          // the theme whose courtyard was already shown on the way in
export default function NoteGallery(props) {
  const [k, setK] = useState(0)
  return <Hall key={k} {...props} onLost={() => setTimeout(() => setK(k + 1), 700)} />
}

function Hall({ notes, theme, mode, open, onNew, onTheme, headline, toggle, onLost }) {
  const wrapRef = useRef(null), canvasRef = useRef(null), pillRef = useRef(null), flyRef = useRef(null)
  const api = useRef({}), latest = useRef({})
  latest.current = { open, onNew, onTheme }
  const [ready, setReady] = useState('')
  const [fontsOk, setFontsOk] = useState(false)
  const [roomy, setRoomy] = useState(false)                               // looking at the tree instead of along the wall
  const [now, setNow] = useState(null)                                    // the page you are standing at: { n, i, of }
  const night = mode === 'dark', room = theme + (night ? '-dark' : '')
  const shown = notes.slice(0, MAX)
  const key = shown.map(n => n.id + ':' + n.updated).join('|')
  const P = GALLERY[(night && GALLERY[theme + 'Dark'] && theme + 'Dark') || theme]
  // the ring holds every note once, then doorways to the other worlds, and repeats if there is room
  const doors = Object.keys(THEMES).filter(t => t !== theme)
  const list = useMemo(() => [...(shown.length ? shown : [null]), ...doors.map(d => ({ door: d }))], [key, theme]) // eslint-disable-line
  const N = Math.max(24, Math.ceil(list.length / BAY) * BAY)

  useEffect(() => { let alive = true; fontsFor(P).then(() => alive && setFontsOk(true)); return () => { alive = false } }, [P])
  useEffect(() => { dispatchEvent(new CustomEvent('inkwell-scene', { detail: false })); return () => { dispatchEvent(new CustomEvent('inkwell-scene', { detail: true })) } }, [])

  // one engine for the life of the gallery; rooms are swapped inside it
  const engine = useRef(null)
  useEffect(() => {
    engine.current = createEngine(canvasRef.current, { budget: 1400000, fps: 40, onLost: () => { setReady(''); onLost() }, onReady: w => setReady(w.room) })
    return () => { engine.current.stop(); engine.current = null }
  }, [])

  useEffect(() => {
    const E = engine.current, wrap = wrapRef.current, canvas = canvasRef.current
    let alive = true, W = null, cleanup = () => {}
    ;(async () => {
      E.U.density = matchMedia('(pointer:coarse)').matches ? .7 : 1
      const g = buildHall(E, theme, night, N)
      for (;;) { const s = g.next(); if (s.done) { W = s.value; break } await new Promise(r => setTimeout(r)); if (!alive) return }
      W.room = room; await E.warm(W); if (!alive) { disposeWorld(W); return }
      cleanup = walk(W); E.show(W)
    })()

    function walk(W) {
    const { scene, camera, R, STEP } = W, PW = PRINT.w, PH = PRINT.h, PY = PRINT.y
    const pull = W.update; W.update = null
    let frames = [], prints = [], own = []
    const geo = new THREE.PlaneGeometry(PW, PH), labelGeo = new THREE.PlaneGeometry(.92, .92 * 200 / 640)
    function hang(list, P) {                                            // (re)hang only the prints; the room stays
      for (const f of frames) scene.remove(f.group); own.forEach(o => o.dispose()); own = []
      prints = drawPrints(list, P, theme + mode, () => { prints.forEach(p => { p.t.needsUpdate = true }) }).map(({ c, l }) => { const t = tex(c), lt = tex(l); const m = new THREE.MeshBasicMaterial({ map: t, color: night ? 0xb8b8b8 : 0xd2d2d2 }), lm = new THREE.MeshBasicMaterial({ map: lt, transparent: true, depthWrite: false }); own.push(t, lt, m, lm); return { c, t, m, lm } })
      frames = Array.from({ length: N }, (_, s) => {
        const g = new THREE.Group(), idx = (N - s) % N % list.length;              // in walking order: the next page is the next note
        W.slot(s).decompose(g.position, g.quaternion, g.scale)
        const pr = new THREE.Mesh(geo, prints[idx].m); pr.position.set(0, PY, .062); pr.userData.slot = s
        const lb = new THREE.Mesh(labelGeo, prints[idx].lm); lb.position.set(0, .64, .215); g.add(pr, lb); scene.add(g)
        return { slot: s, idx, item: list[idx], a: s * STEP, group: g, print: pr }
      })
    }

    // a glowing outline marks the selected page
    const band = new THREE.Shape(), hole = new THREE.Path(), box = (p, w, h) => { p.moveTo(-w, -h); p.lineTo(w, -h); p.lineTo(w, h); p.lineTo(-w, h); p.closePath() }
    box(band, PW / 2 + .25, PH / 2 + .25); box(hole, PW / 2 + .13, PH / 2 + .13); band.holes.push(hole)
    const ring = new THREE.Mesh(new THREE.ShapeGeometry(band), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3, 2.7), transparent: true, depthWrite: false })); ring.position.set(0, PY, .3)

    /* ---------- camera ---------- */
    const size = { w: 1, h: 1 }, measure = () => { const r = wrap.getBoundingClientRect(); size.w = Math.max(1, r.width); size.h = Math.max(1, r.height); return r }
    measure()
    const portrait = () => size.w < size.h
    // walking: from the inner edge of the hall, turned towards the wall, so several pages show at once; or straight across the courtyard
    const WALL = () => ({ r: W.RI + .6, yaw: portrait() ? 1 : .8, y: 2.05, pitch: .02, fov: portrait() ? 80 : 72 })
    const D = () => { const { r, yaw } = WALL(), s = Math.sin(yaw), d = -r * s + Math.sqrt(r * r * s * s + R * R - r * r); return Math.atan2(d * Math.cos(yaw), r + d * s) }   // keeps the selected page in the middle of the view
    const TREE = () => ({ r: W.RI - .3, yaw: -Math.PI / 2, y: 2, pitch: .13, fov: portrait() ? 86 : 74 })
    const FOCUS = () => ({ r: W.RI + .6, yaw: Math.PI / 2, y: PY + .05, pitch: 0, fov: portrait() ? 66 : 56 })
    const tmpL = new THREE.Vector3(), tmpV = new THREE.Vector3(), ptr = { x: 0, y: 0 }
    function applyPose(p, t, amt) {
      const c = Math.cos(p.th), s = Math.sin(p.th), yaw = p.yaw - ptr.x * .09 * amt, bob = reduce ? 0 : Math.sin(t * .9) * .018 * amt
      camera.position.set(p.r * c, p.y + bob, p.r * s)
      tmpL.set(camera.position.x + Math.cos(yaw) * s + Math.sin(yaw) * c, p.y + bob + p.pitch + ptr.y * .06 * amt, camera.position.z - Math.cos(yaw) * c + Math.sin(yaw) * s); camera.lookAt(tmpL)
      const fov = lens(p); if (Math.abs(camera.fov - fov) > .01) { camera.fov = fov; camera.updateProjectionMatrix() }
    }
    const lens = p => Math.min(98, Math.max(30, p.fov * st.zoom))
    const lerp = (a, b, t) => a + (b - a) * t
    const mixPose = (a, b, f) => ({ th: lerp(a.th, b.th, f.m), r: lerp(a.r, b.r, f.c), yaw: lerp(a.yaw, b.yaw, f.q), y: lerp(a.y, b.y, f.c), pitch: lerp(a.pitch, b.pitch, f.c), fov: lerp(a.fov, b.fov, f.c) })
    const ease = t => ({ m: 1 - Math.pow(1 - t, 4), q: 1 - Math.pow(1 - t, 2), c: 1 - Math.pow(1 - t, 3) })

    const walkPose = x => { const { page, turn } = along(x), th = D() - page * STEP; return mixPose({ th, ...WALL() }, { th, ...TREE() }, { m: 0, q: turn, c: turn }) }
    const start = !reduce && toured !== theme ? 0 : TURN                    // the tree first, then over to the notes
    const st = { mode: 'walk', x: start, to: start, glide: null, focusSlot: -1, pose: null, idle: 0, zoom: 1, zoomTo: 1, slot: -1, room: false }
    toured = theme; st.pose = walkPose(st.x); W.fov = () => lens(st.pose)
    let tour = 0
    const touched = () => { clearTimeout(tour); st.idle = 0 }
    const zoomBy = f => { touched(); st.zoomTo = Math.min(1.4, Math.max(.45, st.zoomTo * f)) }
    const startGlide = (to, then, dur = 950) => { st.glide = { from: { ...st.pose }, to, t0: performance.now(), dur: reduce ? 0 : dur, then }; st.mode = 'glide' }
    function focusSlot(s) {
      touched()
      let a = frames[s].a; while (a - st.pose.th > Math.PI) a -= Math.PI * 2; while (a - st.pose.th < -Math.PI) a += Math.PI * 2
      st.focusSlot = s; startGlide({ th: a, ...FOCUS() }, () => { st.mode = 'focus'; st.x = st.to = pageX(Math.round(-a / STEP)) })
    }
    function stepBack() {
      if (st.mode !== 'focus') return
      pillRef.current?.classList.remove('on')
      startGlide(walkPose(st.x), () => { st.mode = 'walk'; st.focusSlot = -1 })
    }
    const stepPrint = d => { touched(); if (st.mode === 'focus') focusSlot(((st.focusSlot - d) % N + N) % N); else st.to = stopX(stopAt(st.to) + d) }

    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
    function pick(cx, cy) {
      const r = wrap.getBoundingClientRect(); ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera)
      const hit = ray.intersectObjects(frames.map(f => f.print), false)[0]; behind = hit ? hit.distance : Infinity; return hit ? hit.object.userData.slot : -1
    }
    let behind = Infinity                                                  // how far away the page under the pointer is
    const floatAt = (x, y) => { pick(x, y); return W.floats.userData.find(camera, canvas.getBoundingClientRect(), x, y, st.room ? Infinity : behind) }      // across the courtyard, balloons come before pages
    function projectSlot(s) {
      const f = frames[s]; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
      for (const px of [-PW / 2, PW / 2]) for (const py of [PY - PH / 2, PY + PH / 2]) { tmpV.set(px, py, .08); f.group.localToWorld(tmpV); tmpV.project(camera); const sx = (tmpV.x + 1) / 2 * size.w, sy = (1 - tmpV.y) / 2 * size.h; x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy) }
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
    }
    function openSlot(s) {
      const n = frames[s].item, go = () => (!n ? latest.current.onNew() : n.door ? latest.current.onTheme(n.door) : latest.current.open(n.id))
      if (n?.door) { startGlide({ ...st.pose, r: R - .9 }, () => { go() }, 700); wrap.classList.add('through'); setTimeout(() => wrap.classList.remove('through'), 1100); return }   // walk into the painting
      if (!n) return go()
      const fl = flyRef.current; if (!fl || reduce) return go()
      const r = projectSlot(s); fl.style.backgroundImage = `url(${prints[frames[s].idx].c.toDataURL('image/jpeg', .85)})`
      const tw = Math.min(size.w * .55, 560), th = tw * 1.36, tx = (size.w - tw) / 2, ty = Math.max(20, (size.h - th) / 2)
      fl.style.width = tw + 'px'; fl.style.height = th + 'px'; fl.style.display = 'block'
      fl.animate([{ transform: `translate(${r.x}px,${r.y}px) scale(${r.w / tw},${r.h / th})` }, { transform: `translate(${tx}px,${ty}px) scale(1,1)` }], { duration: 420, easing: 'cubic-bezier(.25,.75,.25,1)', fill: 'forwards' }).onfinish = go
    }

    /* ---------- input ---------- */
    const fine = matchMedia('(pointer:fine)').matches
    const onWheel = e => { e.preventDefault(); touched(); if (e.ctrlKey) zoomBy(Math.exp(e.deltaY * .004)); else if (st.mode === 'focus') stepBack(); else if (st.mode === 'walk') st.to += (e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY) * .0016 / STEP }
    let drag = null, spread = 0; const fingers = new Map()                  // two fingers = pinch to zoom
    const gap = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y) }
    const pointer = { x: -1, y: -1 }
    const onDown = e => { touched(); if (e.target !== canvas) return; if (e.pointerType === 'touch') fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (fingers.size === 2) { spread = gap(); drag = null; return } if (fingers.size < 2) drag = { x: e.clientX, y: e.clientY, to: st.to, moved: false, float: floatAt(e.clientX, e.clientY), id: e.pointerId } }
    const onMove = e => {
      pointer.x = e.clientX; pointer.y = e.clientY
      if (fingers.has(e.pointerId)) { fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (fingers.size === 2) { const g = gap(); if (g > 0) zoomBy(spread / g); spread = g; return } }
      if (!drag || drag.id !== e.pointerId) return
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y
      if (Math.max(Math.abs(dx), Math.abs(dy)) > 6 && !drag.moved) { drag.moved = true; wrap.classList.add('dragging'); if (st.mode === 'focus') { stepBack(); drag = null; wrap.classList.remove('dragging'); return } }
      if (drag.moved && st.mode === 'walk') st.to = catchTree(drag.to, drag.to - (Math.abs(dx) > Math.abs(dy) ? dx : dy) * (e.pointerType === 'mouse' ? .0022 : .0042) * 18 / R / STEP)
    }
    const onUp = e => {
      fingers.delete(e.pointerId)
      if (!drag || drag.id !== e.pointerId) return
      const wasDrag = drag.moved, f = Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 26 && drag.float; drag = null; wrap.classList.remove('dragging'); if (f) { st.to = stopX(stopAt(st.x)); W.floats.userData.pop(f, e.clientX, e.clientY); return }      // aimed where the finger went down: hands wobble and balloons drift
      if (wasDrag) { if (along(st.to).turn) st.to = stopX(stopAt(st.to)); return }      // never left half turned
      if (st.room) return                                                 // the pages across the courtyard are too far to choose
      const s = pick(e.clientX, e.clientY)
      if (st.mode === 'walk' && s >= 0) focusSlot(s)
      else if (st.mode === 'focus') { if (s === st.focusSlot) openSlot(s); else if (s >= 0) focusSlot(s); else stepBack() }
    }
    const onKey = e => {
      if (e.target.closest?.('input,textarea,select,[contenteditable]')) return
      if (e.key === 'Escape') stepBack()
      if (['ArrowRight', 'ArrowDown'].includes(e.key)) stepPrint(1)
      if (['ArrowLeft', 'ArrowUp'].includes(e.key)) stepPrint(-1)
      if (st.mode === 'focus' && e.key === 'Enter') openSlot(st.focusSlot)
    }
    wrap.addEventListener('wheel', onWheel, { passive: false }); wrap.addEventListener('pointerdown', onDown)
    addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp); addEventListener('keydown', onKey)
    const ro = new ResizeObserver(measure); ro.observe(wrap)
    api.current = { prev: () => stepPrint(-1), next: () => stepPrint(1), hang, zoom: zoomBy, openNow: () => { if (st.slot >= 0) openSlot(st.slot) } }

    /* ---------- per frame ---------- */
    const pill = pillRef.current; let last = performance.now(), pillFor = -1
    let begun = false
    W.update = (t, p) => {
      const now = performance.now(), dt = Math.min(.08, (now - last) / 1000); last = now
      if (!begun) {                                                       // timed from the first picture on screen, so slow devices see it too
        begun = true; st.pose = { ...st.pose, th: st.pose.th + .3 }
        startGlide(walkPose(st.x), () => { st.mode = 'walk'; if (!st.x && !st.to) tour = setTimeout(() => { st.to = TURN }, 2600) }, 2200)
      }
      pull(t, { x: 0, y: 0 })                                             // lamps and living things (camera is set below)
      ptr.x = p.x; ptr.y = p.y; st.idle += dt
      if (st.mode === 'walk') {
        if (st.idle > 9 && !reduce && !drag) st.to += dt * .035 * 12 / R / STEP                                              // left alone, the visit strolls on
        st.x += (st.to - st.x) * (reduce ? 1 : 1 - Math.exp(-dt / .36)); st.pose = walkPose(st.x)
      } else if (st.mode === 'glide') { const g = st.glide, k = g.dur ? Math.min(1, (now - g.t0) / g.dur) : 1; st.pose = mixPose(g.from, g.to, ease(k)); if (k >= 1) { st.glide = null; st.mode = 'focus'; g.then?.() } }
      st.zoom += (st.zoomTo - st.zoom) * (reduce ? 1 : 1 - Math.exp(-dt / .12))
      const tree = st.focusSlot < 0 && along(st.x).turn > .5; if (tree !== st.room) { st.room = tree; setRoomy(tree) }
      const at = st.focusSlot >= 0 ? st.focusSlot : ((-Math.round(along(st.to).page) % N) + N) % N
      if (at !== st.slot || ring.parent !== frames[at].group) { st.slot = at; frames[at].group.add(ring); const i = frames[at].idx; prints.forEach((p, j) => p.m.color.setScalar((j === i ? 1.08 : .6) * (night ? .6 : 1))); setNow({ n: frames[at].item, i, of: latest.current.list.length }) }
      ring.material.opacity = st.room ? 0 : .82 + .18 * Math.sin(t * 2.6)
      wrap.classList.toggle('near', st.focusSlot >= 0)
      applyPose(st.pose, t, st.mode === 'focus' ? .25 : 1); camera.updateMatrixWorld()
      if (st.mode === 'focus' && pill) {
        if (pillFor !== st.focusSlot) { pillFor = st.focusSlot; const n = frames[pillFor].item; pill.textContent = n?.door ? 'STEP INTO ' + THEMES[n.door].name.toUpperCase() : n ? 'OPEN THE NOTE' : 'WRITE A NOTE' }
        const r = wrap.getBoundingClientRect(), over = fine && pointer.x >= 0, q = projectSlot(st.focusSlot)
        pill.classList.toggle('on', !over || pick(pointer.x, pointer.y) === st.focusSlot)
        pill.style.transform = over ? `translate(${pointer.x - r.left}px,${pointer.y - r.top}px) translate(-50%,-50%)` : `translate(${q.x + q.w / 2}px,${q.y + q.h * .8}px) translate(-50%,-50%)`
      } else pill?.classList.remove('on')
      if (fine && st.mode === 'walk' && !drag && pointer.x >= 0) canvas.style.cursor = floatAt(pointer.x, pointer.y) || !st.room && pick(pointer.x, pointer.y) >= 0 ? 'pointer' : ''
    }
    hang(latest.current.list, latest.current.P)
    return () => {
      clearTimeout(tour); ro.disconnect(); api.current = {}
      wrap.removeEventListener('wheel', onWheel); wrap.removeEventListener('pointerdown', onDown)
      removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp); removeEventListener('keydown', onKey)
      own.forEach(o => o.dispose()); ring.geometry.dispose(); ring.material.dispose(); geo.dispose(); labelGeo.dispose()
    }
    }
    return () => { alive = false; cleanup(); if (W) disposeWorld(W) }
  }, [theme, night, N]) // eslint-disable-line
  latest.current.list = list; latest.current.P = P
  useEffect(() => { if (fontsOk) api.current.hang?.(list, P) }, [list, P, fontsOk])

  return (
    <div className={'gallery g-' + theme + (P.light ? ' light' : '') + (ready === room ? ' ready' : '')} ref={wrapRef} style={{ '--g-ui': P.ui, '--g-wall': P.wall }}>
      <canvas ref={canvasRef} className="g-canvas" role="img" aria-label="Your notes hanging in a 3D gallery. The arrow buttons move between them; the List view shows them as plain text." />
      <div className="g-veil" style={{ backgroundImage: `url(${posterUrl(theme, night)})` }} />
      <div className="g-ui">
        <button className="g-new" onClick={onNew}><Plus size={16} /> NEW NOTE</button>
        <div className="g-arrows">
          <button className="g-rbtn" onClick={() => api.current.prev?.()} aria-label="Previous note"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M19 12H5m6-6-6 6 6 6" /></svg></button>
          <button className="g-rbtn" onClick={() => api.current.next?.()} aria-label="Next note"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M5 12h14m-6-6 6 6-6 6" /></svg></button>
          <button className="g-rbtn" onClick={() => api.current.zoom?.(1.18)} aria-label="Zoom out" title="Zoom out"><ZoomOut size={20} /></button>
          <button className="g-rbtn" onClick={() => api.current.zoom?.(1 / 1.18)} aria-label="Zoom in" title="Zoom in"><ZoomIn size={20} /></button>
        </div>
        <div className="g-toggle">{toggle}</div>
        <div className="g-cap">
          {now && !roomy && <div className="g-now" aria-live="polite">
            <small>{now.i + 1} / {now.of}</small><b>{now.n?.door ? THEMES[now.n.door].name + ' theme' : now.n?.title || 'A new page'}</b>
            <button onClick={() => api.current.openNow?.()}>{now.n?.door ? 'Step in' : now.n ? 'Open' : 'Write'}</button>
          </div>}
          <h1 className="g-headline"><span className="g-mask"><span>{headline}</span></span></h1>
          {notes.length > MAX && <p className="g-more">Showing your {MAX} latest notes. Switch to LIST to see all {notes.length}.</p>}
        </div>
      </div>
      <div className="g-pill" ref={pillRef}>OPEN THE NOTE</div>
      <div className="g-flyer" ref={flyRef} />
    </div>)
}
