import React, { useRef, useState, useCallback } from 'react'
import { Pen, Highlighter, Eraser, Undo2, Redo2, Trash2, MousePointer2, WandSparkles, Shapes, Sparkles, Slash, MoveUpRight, Square, Circle, Triangle } from 'lucide-react'
import { strokePath, strokePathOnce, eraseInk, shapePoints, strokesBBox } from '../lib/ink'
import { nearestShape } from '../lib/shapes'
import ColorBox from './ColorBox'


/** Global: once a pen is seen, fingers stop drawing (palm rejection) */
export const penState = { seen: false }

export function useStrokeHistory(strokes, onChange) {
  const past = useRef([]), future = useRef([])
  const commit = useCallback(next => { past.current.push(strokes); future.current = []; onChange(next) }, [strokes, onChange])
  const undo = () => { if (!past.current.length) return; future.current.push(strokes); onChange(past.current.pop()) }
  const redo = () => { if (!future.current.length) return; past.current.push(strokes); onChange(future.current.pop()) }
  return { commit, undo, redo }
}

const SHAPES = [['auto', Sparkles, 'Any shape'], ['line', Slash, 'Line'], ['arrow', MoveUpRight, 'Arrow'], ['rect', Square, 'Rectangle'], ['ellipse', Circle, 'Circle'], ['triangle', Triangle, 'Triangle']]
const KINDS = [['pen', 'Pen'], ['highlighter', 'Highlighter'], ['shape', 'Shapes'], ['text', 'Text']]
/* Second row under the toolbar: what the eraser takes, or which shape to draw. */
export function ToolOptions({ tool, eraser, setEraser, shape, setShape, withText }) {
  if (tool === 'shape') return <div className="tool-row">{SHAPES.map(([k, I, label]) => <button key={k} className={'chip' + (shape === k ? ' on' : '')} onClick={() => setShape(k)}><I size={16} /> {label}</button>)}{shape === 'auto' && <small>Draw it roughly: it becomes the nearest shape</small>}</div>
  if (tool !== 'eraser') return null
  const { kinds, whole, size } = eraser
  return <div className="tool-row">
    <b>Erase</b>
    {KINDS.filter(k => withText || k[0] !== 'text').map(([k, label]) => <button key={k} className={'chip' + (kinds[k] ? ' on' : '')} aria-pressed={!!kinds[k]} onClick={() => setEraser({ kinds: { ...kinds, [k]: !kinds[k] } })}>{label}</button>)}
    <span className="sep" />
    <button className={'chip' + (whole ? ' on' : '')} onClick={() => setEraser({ whole: true })}>Whole stroke</button>
    <button className={'chip' + (whole ? '' : ' on')} onClick={() => setEraser({ whole: false })}>Only where I rub</button>
    <span className="sep" />
    {[14, 28, 52].map((s, i) => <button key={s} className={'chip tip' + (size === s ? ' on' : '')} onClick={() => setEraser({ size: s })} title={['Small', 'Medium', 'Large'][i] + ' eraser'}><i style={{ width: 7 + i * 5, height: 7 + i * 5 }} /></button>)}
  </div>
}

export function InkToolbar({ tool, setTool, color, setColor, size, setSize, onUndo, onRedo, onClear, children, withSelect, withMagic, ...rest }) {
  return (<div className="tool-dock">
    <div className="ink-toolbar">
      {withSelect && <button className={tool === 'select' ? 'on' : ''} onClick={() => setTool('select')} title="Select / pan"><MousePointer2 size={18} /></button>}
      <button className={tool === 'pen' ? 'on' : ''} onClick={() => setTool('pen')} title="Pen"><Pen size={18} /></button>
      {withMagic && <button className={tool === 'write' ? 'on' : ''} onClick={() => setTool('write')} title="Magic pen: your handwriting becomes text"><WandSparkles size={18} /></button>}
      <button className={tool === 'highlighter' ? 'on' : ''} onClick={() => setTool('highlighter')} title="Highlighter"><Highlighter size={18} /></button>
      <button className={tool === 'shape' ? 'on' : ''} onClick={() => setTool('shape')} title="Shapes"><Shapes size={18} /></button>
      <button className={tool === 'eraser' ? 'on' : ''} onClick={() => setTool('eraser')} title="Eraser"><Eraser size={18} /></button>
      <span className="sep" />
      <ColorBox color={color} setColor={setColor} />
      <select value={size} onChange={e => setSize(+e.target.value)} title="Size">
        {[2, 3, 4, 6, 9, 14, 20].map(s => <option key={s} value={s}>{s}px</option>)}
      </select>
      <span className="sep" />
      <button onClick={onUndo} title="Undo"><Undo2 size={18} /></button>
      <button onClick={onRedo} title="Redo"><Redo2 size={18} /></button>
      {onClear && <button onClick={onClear} title="Clear all"><Trash2 size={18} /></button>}
      {children}
    </div>
    <ToolOptions tool={tool} {...rest} />
  </div>)
}

/**
 * Drawing surface in logical coordinates (width x height). Pressure-aware, palm rejection.
 * transform(clientX, clientY) -> [x,y] can be overridden (used by infinite canvas).
 */
export function InkLayer({ strokes, commit, tool, color, size, width, height, className, style, toPoint, gTransform, enabled = true, children, eraser, shape, onErase, onEraseEnd }) {
  const svgRef = useRef(null), liveRef = useRef(null), cur = useRef(null), erasing = useRef(null), ring = useRef(null), still = useRef(null)
  const [draft, setDraft] = useState(null)                                // what is left while rubbing; saved once, when the pen lifts

  const pt = e => {
    if (toPoint) return toPoint(e)
    const r = svgRef.current.getBoundingClientRect()
    return [(e.clientX - r.left) * (width / r.width), (e.clientY - r.top) * (height / r.height)]
  }
  const allowed = e => {
    if (!enabled || tool === 'select') return false
    if (e.pointerType === 'pen') { penState.seen = true; return true }
    if (e.pointerType === 'touch' && penState.seen) return false
    return e.button === 0 || e.pointerType === 'touch'
  }
  const down = e => {
    if (!allowed(e)) return
    e.preventDefault(); e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    const rub = tool === 'eraser' || e.button === 5 || (e.buttons & 32)
    if (rub) { erasing.current = { next: strokes, x: e.clientX, y: e.clientY }; onErase?.(null); rubTo(e); return }
    const [x, y] = pt(e)
    cur.current = { pts: [[x, y, e.pressure || 0.5]], color, size: tool === 'highlighter' ? size * 4 : size, tool, pressure: e.pointerType === 'pen' }
    if (tool === 'shape' && shape !== 'auto') cur.current.from = [x, y]
    else if (tool === 'shape') cur.current.tool = 'pen'
    hold(e); draw()
  }
  const snap = s => { const pts = nearestShape(s.pts); return pts && { pts, color: s.color, size: s.size, tool: 'shape' } }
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
  const move = e => {
    if (erasing.current) { rubTo(e); return }
    if (tool === 'eraser') showRing(e)
    if (!cur.current || cur.current.done) return
    e.preventDefault()
    if (cur.current.from) { cur.current.pts = shapePoints(shape, cur.current.from, pt(e)); draw(); return }
    const evs = e.nativeEvent.getCoalescedEvents ? e.nativeEvent.getCoalescedEvents() : [e.nativeEvent]
    for (const ev of evs) { const [x, y] = pt(ev); cur.current.pts.push([+x.toFixed(1), +y.toFixed(1), +(ev.pressure || 0.5).toFixed(2)]) }
    hold(e); draw()
  }
  const up = () => {
    clearTimeout(still.current?.timer); still.current = null
    if (erasing.current) {
      const { next } = erasing.current; erasing.current = null; setDraft(null)
      if (onEraseEnd) onEraseEnd(next); else if (next !== strokes) commit(next)
      return
    }
    if (!cur.current) return
    const { from, done, ...s } = cur.current; cur.current = null
    if (liveRef.current) liveRef.current.setAttribute('d', '')
    if (from && s.pts.length < 2) return                                  // a tap, not a shape
    commit([...strokes, tool === 'shape' && !from && !done && snap(s) || s])
  }
  const draw = () => {
    const s = cur.current
    if (!liveRef.current || !s) return
    liveRef.current.setAttribute('d', strokePath(s))
    liveRef.current.setAttribute('fill', s.color)
    liveRef.current.setAttribute('opacity', s.tool === 'highlighter' ? 0.35 : 1)
  }

  return (
    <svg ref={svgRef} className={'ink-layer ' + (className || '')} width={width} height={height}
      viewBox={toPoint ? undefined : `0 0 ${width} ${height}`}
      style={{ touchAction: penState.seen || tool === 'select' ? 'pan-x pan-y pinch-zoom' : 'none', ...style }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => ring.current && (ring.current.style.opacity = 0)}>
      {children}
      <g transform={gTransform}>
        {(draft || strokes).map((s, i) => <path key={i} d={strokePathOnce(s)} fill={s.color} opacity={s.tool === 'highlighter' ? 0.35 : 1} />)}
        <path ref={liveRef} />
        {tool === 'eraser' && <circle ref={ring} className="eraser-ring" />}
      </g>
    </svg>)
}

const ERASER = { kinds: { pen: true, highlighter: true, shape: true, text: false }, whole: true, size: 28 }
export function useInkTools(initial = 'pen') {
  const [tool, setTool] = useState(initial)
  const [color, setColor] = useState('#1d1a16')
  const [size, setSize] = useState(4)
  const [eraser, setE] = useState(() => { try { return { ...ERASER, ...JSON.parse(localStorage.getItem('inkwell-eraser')) } } catch { return ERASER } })
  const setEraser = p => setE(e => { const n = { ...e, ...p }; try { localStorage.setItem('inkwell-eraser', JSON.stringify(n)) } catch { /* private mode */ } return n })
  const [shape, setShape] = useState('auto')
  return { tool, setTool, color, setColor, size, setSize, eraser, setEraser, shape, setShape }
}

export function strokesToSvg(strokes) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  strokes.forEach(s => s.pts.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }))
  if (x0 === Infinity) return null
  const p = 20
  const paths = strokes.map(s => `<path d="${strokePath(s)}" fill="${s.color}" opacity="${s.tool === 'highlighter' ? 0.35 : 1}"/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0 - p} ${y0 - p} ${x1 - x0 + 2 * p} ${y1 - y0 + 2 * p}" width="${x1 - x0 + 2 * p}" height="${y1 - y0 + 2 * p}">${paths}</svg>`
}
