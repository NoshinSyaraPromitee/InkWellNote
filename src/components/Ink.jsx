import React, { memo, useMemo, useRef, useState, useCallback } from 'react'
import { Pointer, Pen, PenLine, PenTool, Pencil, Baseline, Brush, Paintbrush, Highlighter, Eraser, Undo2, Redo2, Hand, Lasso, TextCursorInput, WandSparkles, Shapes, Sparkles, Slash, MoveUpRight, Square, Circle, Triangle } from 'lucide-react'
import { PENS, inkAlpha, inkDefs, inkFill, penColor, strokePath, strokePathOnce, eraseInk, shapePoints, strokesBBox } from '../lib/ink'
import { nearestShape } from '../lib/shapes'
import { scribble, scrub } from '../lib/scribble'
import ColorBox from './ColorBox'


/* Once a pen has been used on this device, fingers only move and zoom. The toolbar can change that. */
const read = k => { try { return localStorage.getItem(k) } catch { return null } }, write = (k, v) => { try { localStorage.setItem(k, v) } catch { /* private mode */ } }
export const penState = {
  only: false, _seen: read('inkwell-pen') === '1', finger: read('inkwell-finger'),
  get seen() { return this._seen }, set seen(v) { if (v && !this._seen) write('inkwell-pen', '1'); this._seen = v }
}
export const fingerDraws = () => (penState.finger ? penState.finger === 'on' : !(penState.seen || penState.only))

export function useStrokeHistory(strokes, onChange) {
  const past = useRef([]), future = useRef([])
  const commit = useCallback(next => { past.current.push(strokes); future.current = []; onChange(next) }, [strokes, onChange])
  const undo = () => { if (!past.current.length) return; future.current.push(strokes); onChange(past.current.pop()) }
  const redo = () => { if (!future.current.length) return; past.current.push(strokes); onChange(future.current.pop()) }
  return { commit, undo, redo }
}

const SHAPES = [['auto', Sparkles, 'Any shape'], ['line', Slash, 'Line'], ['arrow', MoveUpRight, 'Arrow'], ['rect', Square, 'Rectangle'], ['ellipse', Circle, 'Circle'], ['triangle', Triangle, 'Triangle']]
const KINDS = [['pen', 'Pen'], ['highlighter', 'Highlighter'], ['shape', 'Shapes'], ['text', 'Text']]
const PEN_ICON = { pen: Pen, ball: PenLine, pencil: Pencil, marker: Baseline, brush: Brush, nib: PenTool, crayon: Paintbrush, highlighter: Highlighter }
const TOOLS = { select: [Hand, 'Move around'], pen: [Pen, 'Pens'], write: [WandSparkles, 'Magic pen: your handwriting becomes text'], shape: [Shapes, 'Shapes'], eraser: [Eraser, 'Eraser'], lasso: [Lasso, 'Lasso: circle something to convert, move or delete it'], box: [TextCursorInput, 'Text anywhere'] }

/* Size on a bar. The first half covers the fine sizes, where a small step matters most. */
function SizeBar({ value, set, min = 1, max = 60, color, label = 'Size' }) {
  const t = Math.round(Math.sqrt((value - min) / (max - min)) * 100), dot = Math.max(2, Math.min(34, value))
  return <label className="size-bar" title={label}>
    <span><i style={{ width: dot, height: dot, background: color && penColor(color) }} /></span>
    <input type="range" min="0" max="100" value={t} aria-label={label} aria-valuetext={value + ' pixels'} onChange={e => set(Math.max(min, Math.round(min + (e.target.value / 100) ** 2 * (max - min))))} />
    <output>{value}</output>
  </label>
}

/* Second row of the toolbar: only what belongs to the tool in hand. */
export function ToolOptions({ tool, kind, setKind, color, setColor, size, setSize, eraser, setEraser, shape, setShape, withText }) {
  const ink = (max, label) => <><span className="sep" /><ColorBox color={color} setColor={setColor} /><SizeBar value={size} set={setSize} max={max} color={color} label={label} /></>
  if (tool === 'pen' || tool === 'highlighter') return <div className="tool-row">
    {Object.entries(PENS).map(([k, [name]]) => { const I = PEN_ICON[k]; return <button key={k} className={'chip' + (kind === k ? ' on' : '')} aria-pressed={kind === k} onClick={() => setKind(k)}><I size={16} /> {name}</button> })}{ink(k60(kind), 'Pen size')}</div>
  if (tool === 'write') return <div className="tool-row"><small>Write, then pause: it becomes typed text</small>{ink(20, 'Pen size')}</div>
  if (tool === 'box') return <div className="tool-row"><small>Tap anywhere to type there</small>{ink(96, 'Text size')}</div>
  if (tool === 'shape') return <div className="tool-row">{SHAPES.map(([k, I, label]) => <button key={k} className={'chip' + (shape === k ? ' on' : '')} aria-pressed={shape === k} onClick={() => setShape(k)}><I size={16} /> {label}</button>)}{ink(40, 'Line size')}</div>
  if (tool !== 'eraser') return null
  const { kinds, whole } = eraser
  return <div className="tool-row">
    {KINDS.filter(k => withText || k[0] !== 'text').map(([k, label]) => <button key={k} className={'chip' + (kinds[k] ? ' on' : '')} aria-pressed={!!kinds[k]} onClick={() => setEraser({ kinds: { ...kinds, [k]: !kinds[k] } })}>{label}</button>)}
    <span className="sep" />
    <button className={'chip' + (whole ? ' on' : '')} aria-pressed={whole} onClick={() => setEraser({ whole: true })}>Whole stroke</button>
    <button className={'chip' + (whole ? '' : ' on')} aria-pressed={!whole} onClick={() => setEraser({ whole: false })}>Only where I rub</button>
    <span className="sep" />
    <button className={'chip' + (eraser.scribble === false ? '' : ' on')} aria-pressed={eraser.scribble !== false} title="With the ink pen or ballpoint, a quick zigzag over something rubs it out" onClick={() => setEraser({ scribble: eraser.scribble === false })}>Scribble erases</button>
    <SizeBar value={eraser.size} set={size => setEraser({ size })} min={6} max={160} label="Eraser size" />
  </div>
}
const k60 = kind => (['marker', 'brush', 'crayon', 'highlighter'].includes(kind) ? 90 : 40)

export function InkToolbar({ tools = ['select', 'pen', 'shape', 'eraser'], before, children, onUndo, onRedo, onTool, ...t }) {
  const { tool, setTool, kind, setKind } = t, [, redraw] = useState(0), finger = fingerDraws()
  return (<>
    <div className="ink-toolbar">
      {before}
      {tools.map(k => { const on = tool === k || (k === 'pen' && tool === 'highlighter'), [Base, title] = TOOLS[k], I = k === 'pen' ? PEN_ICON[kind] : Base
        return <button key={k} className={on ? 'on' : ''} aria-pressed={on} title={title} onClick={() => { k === 'pen' ? setKind(kind) : setTool(k); onTool?.(k) }}><I size={18} /></button> })}
      {navigator.maxTouchPoints > 0 && <button className="finger" aria-pressed={finger} title={finger ? 'Fingers draw. Tap so fingers only move the page' : 'Fingers move the page. Tap to draw with a finger'} onClick={() => { const on = !fingerDraws(); penState.finger = on ? 'on' : 'off'; write('inkwell-finger', penState.finger); redraw(n => n + 1) }}><Pointer size={18} />{!finger && <Slash size={22} />}</button>}
      <span className="sep" />
      <button onClick={onUndo} title="Undo"><Undo2 size={18} /></button>
      <button onClick={onRedo} title="Redo"><Redo2 size={18} /></button>
      {children}
    </div>
    <ToolOptions {...t} />
  </>)
}

const Strokes = memo(({ list }) => list.map((s, i) => <path key={i} d={strokePathOnce(s)} fill={s.color} style={{ fill: inkFill(s) }} opacity={inkAlpha(s)} />))

/**
 * Drawing surface in logical coordinates (width x height). Pressure-aware, palm rejection.
 * transform(clientX, clientY) -> [x,y] can be overridden (used by infinite canvas).
 */
export function InkLayer({ strokes, commit, tool, kind, color, size, width, height, className, style, toPoint, enabled = true, children, eraser, shape, onErase, onEraseEnd, onScribble }) {
  const svgRef = useRef(null), liveRef = useRef(null), cur = useRef(null), erasing = useRef(null), ring = useRef(null), still = useRef(null), active = useRef(null)
  const [draft, setDraft] = useState(null)                                // what is left while rubbing; saved once, when the pen lifts

  const pt = e => {
    if (toPoint) return toPoint(e)
    const r = svgRef.current.getBoundingClientRect()
    return [(e.clientX - r.left) * (width / r.width), (e.clientY - r.top) * (height / r.height)]
  }
  const allowed = e => {
    if (!enabled || tool === 'select') return false
    if (e.pointerType === 'pen') { penState.seen = true; return true }
    if (e.pointerType === 'touch' && !fingerDraws()) return false
    return e.button === 0 || e.pointerType === 'touch'
  }
  const down = e => {
    if (!allowed(e)) return
    if (active.current) {                                                 // one line at a time: a pen wins over a finger, and a second finger means zoom
      if (active.current.type !== 'touch') return
      drop(e, 'touch'); if (e.pointerType === 'touch') return
    }
    e.preventDefault(); e.stopPropagation(); active.current = { id: e.pointerId, type: e.pointerType }
    e.currentTarget.setPointerCapture(e.pointerId)
    const rub = tool === 'eraser' || e.button === 5 || (e.buttons & 32)
    if (rub) { erasing.current = { next: strokes, x: e.clientX, y: e.clientY }; onErase?.(null); rubTo(e); return }
    const [x, y] = pt(e)
    cur.current = { pts: [[x, y, e.pressure || 0.5]], color, size, tool, pressure: e.pointerType === 'pen' }
    if (tool === 'pen' && kind && kind !== 'pen') cur.current.kind = kind
    if (tool === 'shape' && shape !== 'auto') cur.current.from = [x, y]
    else if (tool === 'shape') cur.current.tool = 'pen'
    hold(e); draw()
  }
  const snap = s => { const pts = nearestShape(s.pts); return pts && { pts, color: s.color, size: s.size, tool: 'shape', ...(s.kind && { kind: s.kind }) } }
  const hold = e => {                                                     // pen held still at the end of a drawing: tidy it up right away
    const s = cur.current; if (!shape || !s || s.from || s.tool !== 'pen') return
    if (still.current && Math.hypot(e.clientX - still.current.x, e.clientY - still.current.y) < 5) return
    clearTimeout(still.current?.timer)
    still.current = { x: e.clientX, y: e.clientY, timer: setTimeout(() => { const b = strokesBBox([s]), n = cur.current === s && Math.hypot(b.x1 - b.x0, b.y1 - b.y0) > 45 && snap(s); if (n) { cur.current = { ...n, done: true }; draw() } }, 600) }
  }
  const unit = e => { const a = pt(e), b = pt({ clientX: e.clientX + 10, clientY: e.clientY }); return (b[0] - a[0]) / 10 }     // page units per screen pixel
  const showRing = e => {
    const c = ring.current; if (!c) return
    const [x, y] = pt(e), u = unit(e); c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', eraser.size / 2 * u); c.setAttribute('stroke-width', 1.5 * u); c.style.opacity = 1
  }
  const rubTo = e => {                                                    // walks the whole way from the last point, so a fast rub leaves no gaps
    const g = erasing.current, dx = e.clientX - g.x, dy = e.clientY - g.y, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (eraser.size / 3))), r = eraser.size / 2 * unit(e)
    let next = g.next
    for (let i = 1; i <= n; i++) { const p = { clientX: g.x + dx * i / n, clientY: g.y + dy * i / n }, [x, y] = pt(p); next = eraseInk(next, x, y, r, eraser); onErase?.(p) }
    if (next !== g.next) setDraft(next)
    erasing.current = { next, x: e.clientX, y: e.clientY }; showRing(e)
  }
  const mine = e => active.current?.id === e.pointerId                      // a resting hand also sends moves and lifts: they are not part of the line
  const move = e => {
    if (active.current && !mine(e)) return
    if (erasing.current) { rubTo(e); return }
    if (tool === 'eraser') showRing(e)
    if (!cur.current || cur.current.done) return
    e.preventDefault()
    if (cur.current.from) { cur.current.pts = shapePoints(shape, cur.current.from, pt(e)); draw(); return }
    const evs = e.nativeEvent.getCoalescedEvents ? e.nativeEvent.getCoalescedEvents() : [e.nativeEvent]
    for (const ev of evs) { const [x, y] = pt(ev); cur.current.pts.push([+x.toFixed(1), +y.toFixed(1), +(ev.pressure || 0.5).toFixed(2)]) }
    hold(e); draw()
  }
  const up = e => {
    if (!mine(e)) return
    active.current = null; clearTimeout(still.current?.timer); still.current = null
    if (erasing.current) {
      const { next } = erasing.current; erasing.current = null; setDraft(null)
      if (onEraseEnd) onEraseEnd(next); else if (next !== strokes) commit(next)
      return
    }
    if (!cur.current) return
    const { from, done, ...s } = cur.current; cur.current = null
    if (liveRef.current) liveRef.current.setAttribute('d', '')
    if (from && s.pts.length < 2) return                                  // a tap, not a shape
    if (eraser && eraser.scribble !== false && s.tool === 'pen' && tool === 'pen' && (!s.kind || s.kind === 'ball')) {
      const z = scribble(s.pts), left = z && scrub(strokes, z, eraser.whole)
      if (z && (onScribble ? onScribble(z, left) : left !== strokes && (commit(left), true))) return
    }
    commit([...strokes, tool === 'shape' && !from && !done && snap(s) || s])
  }
  const drop = (e, type = e.pointerType) => {                             // a second finger came down: that was a zoom, not a line
    if (type !== 'touch') return up(e)
    if (active.current?.type !== 'touch') return
    active.current = null; clearTimeout(still.current?.timer); still.current = cur.current = erasing.current = null; setDraft(null); liveRef.current?.setAttribute('d', '')
    if (tool === 'eraser') onEraseEnd?.(strokes)
  }
  const defs = useMemo(() => inkDefs([...strokes, { kind, color }]), [strokes, kind, color])
  const draw = () => {
    const s = cur.current
    if (!liveRef.current || !s) return
    liveRef.current.setAttribute('d', strokePath(s))
    liveRef.current.style.fill = inkFill(s)
    liveRef.current.setAttribute('opacity', inkAlpha(s))
  }

  return (
    <svg ref={svgRef} className={'ink-layer ' + (className || '')} width={width} height={height}
      viewBox={toPoint ? undefined : `0 0 ${width} ${height}`}
      style={{ touchAction: !fingerDraws() || tool === 'select' ? 'pan-x pan-y pinch-zoom' : 'none', ...style }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={e => mine(e) && drop(e)} onPointerLeave={() => ring.current && (ring.current.style.opacity = 0)}>
      {children}
      <defs dangerouslySetInnerHTML={{ __html: defs }} />
      <g data-world="">
        <Strokes list={draft || strokes} />
        <path ref={liveRef} />
        {tool === 'eraser' && <circle ref={ring} className="eraser-ring" />}
      </g>
    </svg>)
}

const ERASER = { kinds: { pen: true, highlighter: true, shape: true, text: false }, whole: true, size: 28 }
const KEY = 'inkwell-pens'
/* Every pen keeps its own size and colour, so changing one never changes another. */
export function useInkTools(initial = 'pen') {
  const [tool, setTool] = useState(initial)
  const [pens, setPens] = useState(() => { try { const p = JSON.parse(localStorage.getItem(KEY)); return p && typeof p === 'object' ? p : {} } catch { return {} } })
  const [eraser, setE] = useState(() => { try { return { ...ERASER, ...JSON.parse(localStorage.getItem('inkwell-eraser')) } } catch { return ERASER } })
  const setEraser = p => setE(e => { const n = { ...e, ...p }; try { localStorage.setItem('inkwell-eraser', JSON.stringify(n)) } catch { /* private mode */ } return n })
  const [shape, setShape] = useState('auto')
  const keep = p => setPens(o => { const n = { ...o, ...p(o) }; try { localStorage.setItem(KEY, JSON.stringify(n)) } catch { /* private mode */ } return n })
  const kind = Object.hasOwn(PENS, pens.kind) ? pens.kind : 'pen', setKind = k => { setTool(k === 'highlighter' ? k : 'pen'); keep(() => ({ kind: k })) }
  const slot = tool === 'pen' || tool === 'highlighter' ? kind : tool, mine = pens[slot] || {}
  const size = mine.size > 0 ? mine.size : PENS[slot]?.[1] || (slot === 'box' ? 20 : 4), color = /^#[0-9a-f]{6}$/i.test(mine.color) ? mine.color : slot === 'highlighter' ? '#ffc800' : '#1d1a16'
  const set = p => keep(o => ({ [slot]: { ...o[slot], ...p } }))
  return { tool, setTool, kind, setKind, color, setColor: color => set({ color }), size, setSize: size => set({ size }), eraser, setEraser, shape, setShape }
}

export function strokesToSvg(strokes) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  strokes.forEach(s => s.pts.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }))
  if (x0 === Infinity) return null
  const p = 20
  const paths = strokes.map(s => `<path d="${strokePath(s)}" fill="${inkFill(s, true)}" opacity="${inkAlpha(s)}"/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0 - p} ${y0 - p} ${x1 - x0 + 2 * p} ${y1 - y0 + 2 * p}" width="${x1 - x0 + 2 * p}" height="${y1 - y0 + 2 * p}"><defs>${inkDefs(strokes, true)}</defs>${paths}</svg>`
}
