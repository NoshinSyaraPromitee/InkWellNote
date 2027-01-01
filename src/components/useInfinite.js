/* A canvas without edges. One finger, the wheel or the hand tool moves it; two fingers or Ctrl + wheel zoom.
   The view is written straight to the elements marked data-world, so moving never redraws the page. */
import { createElement, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { fingerDraws } from './Ink'

const MIN = .15, MAX = 4, clamp = z => Math.min(MAX, Math.max(MIN, z))
const SKIP = 'button,input,textarea,select,a,[data-nopan]'

export function useInfinite({ start, gap = 40, panWith, onMove, onSettle, content }) {
  const wrap = useRef(null), view = useRef(start), [z, setZ] = useState(start.z), opt = useRef({}), moved = useRef(false)
  opt.current = { gap, panWith, onMove, onSettle, content }
  const apply = () => {
    const el = wrap.current, { x, y, z } = view.current; if (!el) return
    for (const w of el.querySelectorAll('[data-world]')) w instanceof SVGElement ? w.setAttribute('transform', `translate(${x} ${y}) scale(${z})`) : (w.style.transform = `translate(${x}px,${y}px) scale(${z})`)
    let g = opt.current.gap * z; while (g < 15) g *= 2
    el.style.backgroundSize = `${g}px ${g}px`; el.style.backgroundPosition = `${x}px ${y}px`
  }
  useLayoutEffect(apply)                                                   // new elements get the view too
  const settle = useRef(0), bars = useRef({}), all = useRef(null)
  /* Scroll bars: only there while the page moves, and only if something lies outside the screen. */
  const track = show => {
    const el = wrap.current, { x, y, z } = view.current; if (!el) return
    if (show && !all.current) all.current = opt.current.content?.() || false
    const c = all.current, W = el.clientWidth, H = el.clientHeight
    for (const [k, size, from, to] of c ? [['h', W, c.x0 * z + x, c.x1 * z + x], ['v', H, c.y0 * z + y, c.y1 * z + y]] : []) {
      const b = bars.current[k]; if (!b) continue
      const lo = Math.min(from - 40, 0), hi = Math.max(to + 40, size), need = from < 0 || to > size, room = size - 24, len = Math.max(44, room * size / (hi - lo)), at = hi - lo > size ? -lo / (hi - lo - size) * (room - len) : 0
      b.classList.toggle('on', show && need); b.dataset.scale = (hi - lo - size) / Math.max(1, room - len)
      b.style[k === 'h' ? 'width' : 'height'] = len + 'px'; b.style.transform = k === 'h' ? `translateX(${at}px)` : `translateY(${at}px)`
    }
    clearTimeout(bars.current.timer); if (show) bars.current.timer = setTimeout(() => { all.current = null; for (const k of 'hv') if (!bars.current[k]?.matches(':hover,.held')) bars.current[k]?.classList.remove('on') }, 1300)
  }
  const grab = k => e => {
    e.preventDefault(); e.stopPropagation(); const b = e.currentTarget, s = +b.dataset.scale || 1, p0 = k === 'h' ? e.clientX : e.clientY, v0 = view.current; b.setPointerCapture(e.pointerId); b.classList.add('held')
    b.onpointermove = m => { const d = ((k === 'h' ? m.clientX : m.clientY) - p0) * s; api.set(k === 'h' ? { ...v0, x: v0.x - d } : { ...v0, y: v0.y - d }) }
    b.onpointerup = b.onpointercancel = () => { b.onpointermove = b.onpointerup = null; b.classList.remove('held'); track(true) }
  }
  const scrollBars = ['h', 'v'].map(k => createElement('i', { key: k, ref: n => { bars.current[k] = n }, className: 'cv-bar ' + k, 'data-nopan': '', 'aria-hidden': true, onPointerDown: grab(k) }))
  const [api] = useState(() => {
    const set = v => {
      view.current = { x: v.x, y: v.y, z: clamp(v.z) }; moved.current = true; apply(); track(true); setZ(view.current.z); opt.current.onMove?.()
      clearTimeout(settle.current); settle.current = setTimeout(() => opt.current.onSettle?.(view.current), 400)
    }
    const local = (cx, cy) => { const r = wrap.current.getBoundingClientRect(); return [cx - r.left, cy - r.top] }
    const a = {
      set, local,
      toWorld: (cx, cy) => { const [px, py] = local(cx, cy), v = view.current; return [(px - v.x) / v.z, (py - v.y) / v.z] },
      center: () => { const r = wrap.current.getBoundingClientRect(); return a.toWorld(r.left + r.width / 2, r.top + r.height / 2) },
      zoomAt: (cx, cy, f) => { const [px, py] = local(cx, cy), v = view.current, z = clamp(v.z * f); set({ z, x: px - (px - v.x) * z / v.z, y: py - (py - v.y) * z / v.z }) },
      zoomBy: f => { const r = wrap.current.getBoundingClientRect(); a.zoomAt(r.left + r.width / 2, r.top + r.height / 2, f) },
      fit: (b, top = 0) => { const r = wrap.current.getBoundingClientRect(), w = b.x1 - b.x0, h = b.y1 - b.y0, z = clamp(Math.min(1.5, (r.width - 60) / w, (r.height - top - 90) / h)); set({ z, x: (r.width - w * z) / 2 - b.x0 * z, y: top + 20 - b.y0 * z }) },
      reveal: (r, top) => {                                                // keeps the typing cursor in sight, above the on-screen keyboard too
        const v = view.current, low = (window.visualViewport ? visualViewport.height + visualViewport.offsetTop : innerHeight) - 50, dy = r.bottom > low ? low - r.bottom : r.top < top ? top - r.top : 0, dx = r.left > innerWidth - 24 ? innerWidth - 24 - r.left : r.left < 16 ? 16 - r.left : 0
        if (dx || dy) set({ ...v, x: v.x + dx, y: v.y + dy })
      }
    }
    return a
  })

  useEffect(() => {
    const el = wrap.current, on = new Map(); let g = null, penAt = 0, penDown = false, space = false, fling = 0
    const pinch = () => { const [a, b] = [...on.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
    const down = e => {
      cancelAnimationFrame(fling)
      if (e.pointerType === 'pen') { penDown = true; g = null; on.clear() }
      if (e.pointerType === 'touch') {
        if (penDown || performance.now() - penAt < 350) { e.stopPropagation(); return }                        // a resting hand
        on.set(e.pointerId, { x: e.clientX, y: e.clientY, target: e.target })
        if (on.size === 2) {                                               // the first finger was not drawing after all
          const [id, first] = on.entries().next().value
          first.target.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: id, pointerType: 'touch' }))
          g = { type: 'pinch', ...pinch() }
        }
        if (on.size > 1) { e.stopPropagation(); e.preventDefault(); return }
      }
      const hand = e.button === 1 || space
      if (!hand && (e.button !== 0 || e.target.closest(SKIP) || !opt.current.panWith?.(e))) return
      if (hand) { e.stopPropagation(); e.preventDefault() }
      g = { type: 'wait', id: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch', vx: 0, vy: 0, t: e.timeStamp }
    }
    const move = e => {
      const p = on.get(e.pointerId); if (p) { p.x = e.clientX; p.y = e.clientY }
      if (!g) return
      if (g.type === 'pinch') {
        if (!p || on.size < 2) return
        const n = pinch(), v = view.current, z = clamp(v.z * n.d / g.d), [ax, ay] = api.local(g.x, g.y), [bx, by] = api.local(n.x, n.y)
        api.set({ z, x: bx - (ax - v.x) * z / v.z, y: by - (ay - v.y) * z / v.z }); g = { type: 'pinch', ...n }; return
      }
      if (e.pointerId !== g.id) return
      const dx = e.clientX - g.x, dy = e.clientY - g.y
      if (g.type === 'wait') { if (Math.hypot(dx, dy) < 6) return; g.type = 'pan'; try { el.setPointerCapture(g.id) } catch { /* already lifted */ } getSelection()?.removeAllRanges() }
      const dt = Math.max(1, e.timeStamp - g.t), v = view.current
      g.vx = g.vx * .6 + dx / dt * .4; g.vy = g.vy * .6 + dy / dt * .4; g.x = e.clientX; g.y = e.clientY; g.t = e.timeStamp
      api.set({ ...v, x: v.x + dx, y: v.y + dy })
    }
    const up = e => {
      if (!e.isTrusted) return                                             // our own cancel, above
      if (e.pointerType === 'pen') { penDown = false; penAt = performance.now() }
      on.delete(e.pointerId)
      if (g?.type === 'pinch') { const [id, p] = on.entries().next().value || []; g = p ? { type: 'pan', id, x: p.x, y: p.y, vx: 0, vy: 0, t: e.timeStamp } : null; return }
      if (!g || e.pointerId !== g.id) return
      let { type, touch, vx, vy } = g, last = performance.now(); const fresh = e.timeStamp - g.t < 60; g = null
      if (type !== 'pan' || !touch || !fresh || matchMedia('(prefers-reduced-motion: reduce)').matches) return
      const glide = now => { const dt = Math.min(40, now - last), k = Math.exp(-dt / 260), v = view.current; last = now; api.set({ ...v, x: v.x + vx * dt, y: v.y + vy * dt }); vx *= k; vy *= k; if (Math.hypot(vx, vy) > .02) fling = requestAnimationFrame(glide) }
      fling = requestAnimationFrame(glide)
    }
    const wheel = e => {
      e.preventDefault(); cancelAnimationFrame(fling)
      const m = e.deltaMode === 1 ? 33 : 1, v = view.current
      if (e.ctrlKey || e.metaKey) api.zoomAt(e.clientX, e.clientY, Math.exp(-Math.max(-60, Math.min(60, e.deltaY * m)) * .004)); else api.set({ ...v, x: v.x - e.deltaX * m, y: v.y - e.deltaY * m })
    }
    const scroll = () => { const { scrollLeft: x, scrollTop: y } = el; if (!x && !y) return; el.scrollLeft = el.scrollTop = 0; api.set({ ...view.current, x: view.current.x - x, y: view.current.y - y }) }      // the browser followed the typing cursor: move the view instead
    const key = e => { if (e.code !== 'Space' || e.target.closest?.('input,textarea,select,button,[contenteditable=true]')) return; space = e.type === 'keydown'; el.style.cursor = space ? 'grab' : ''; e.preventDefault() }
    const L = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up]]
    L.forEach(([n, f]) => el.addEventListener(n, f, true)); el.addEventListener('wheel', wheel, { passive: false }); el.addEventListener('scroll', scroll); addEventListener('keydown', key); addEventListener('keyup', key)
    return () => { cancelAnimationFrame(fling); clearTimeout(settle.current); L.forEach(([n, f]) => el.removeEventListener(n, f, true)); el.removeEventListener('wheel', wheel); el.removeEventListener('scroll', scroll); removeEventListener('keydown', key); removeEventListener('keyup', key) }
  }, [api])
  useEffect(() => () => clearTimeout(bars.current.timer), []) // eslint-disable-line
  return { wrap, view, z, moved, scrollBars, ...api }
}
export const fingerPans = e => e.pointerType === 'touch' && !fingerDraws()
