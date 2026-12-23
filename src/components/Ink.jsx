import React, { useRef, useState, useCallback } from 'react'
import { Pen, Highlighter, Eraser, Undo2, Redo2, Trash2, MousePointer2, WandSparkles } from 'lucide-react'
import { strokePath, hitStroke } from '../lib/ink'

export const COLORS = ['#1d1a16', '#2b4c9b', '#a5161b', '#2f7a3b', '#b8860b', '#7b3fa0']

/** Global: once a pen is seen, fingers stop drawing (palm rejection) */
export const penState = { seen: false }

export function useStrokeHistory(strokes, onChange) {
  const past = useRef([]), future = useRef([])
  const commit = useCallback(next => { past.current.push(strokes); future.current = []; onChange(next) }, [strokes, onChange])
  const undo = () => { if (!past.current.length) return; future.current.push(strokes); onChange(past.current.pop()) }
  const redo = () => { if (!future.current.length) return; past.current.push(strokes); onChange(future.current.pop()) }
  return { commit, undo, redo }
}

export function InkToolbar({ tool, setTool, color, setColor, size, setSize, onUndo, onRedo, onClear, children, withSelect, withMagic }) {
  return (
    <div className="ink-toolbar">
      {withSelect && <button className={tool === 'select' ? 'on' : ''} onClick={() => setTool('select')} title="Select / pan"><MousePointer2 size={18} /></button>}
      <button className={tool === 'pen' ? 'on' : ''} onClick={() => setTool('pen')} title="Pen"><Pen size={18} /></button>
      {withMagic && <button className={tool === 'write' ? 'on' : ''} onClick={() => setTool('write')} title="Magic pen: your handwriting becomes text"><WandSparkles size={18} /></button>}
      <button className={tool === 'highlighter' ? 'on' : ''} onClick={() => setTool('highlighter')} title="Highlighter"><Highlighter size={18} /></button>
      <button className={tool === 'eraser' ? 'on' : ''} onClick={() => setTool('eraser')} title="Eraser"><Eraser size={18} /></button>
      <span className="sep" />
      {COLORS.map(c => <button key={c} className={'swatch' + (color === c ? ' on' : '')} style={{ background: c }} onClick={() => setColor(c)} />)}
      <input type="color" value={color} onChange={e => setColor(e.target.value)} title="Custom colour" />
      <select value={size} onChange={e => setSize(+e.target.value)} title="Size">
        {[2, 3, 4, 6, 9, 14, 20].map(s => <option key={s} value={s}>{s}px</option>)}
      </select>
      <span className="sep" />
      <button onClick={onUndo} title="Undo"><Undo2 size={18} /></button>
      <button onClick={onRedo} title="Redo"><Redo2 size={18} /></button>
      {onClear && <button onClick={onClear} title="Clear all"><Trash2 size={18} /></button>}
      {children}
    </div>)
}

/**
 * Drawing surface in logical coordinates (width x height). Pressure-aware, palm rejection.
 * transform(clientX, clientY) -> [x,y] can be overridden (used by infinite canvas).
 */
export function InkLayer({ strokes, commit, tool, color, size, width, height, className, style, toPoint, gTransform, enabled = true, children }) {
  const svgRef = useRef(null), liveRef = useRef(null), cur = useRef(null), erasing = useRef(null)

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
    const eraser = tool === 'eraser' || e.button === 5 || (e.buttons & 32)
    if (eraser) { erasing.current = strokes; eraseAt(e); return }
    const [x, y] = pt(e)
    cur.current = { pts: [[x, y, e.pressure || 0.5]], color, size: tool === 'highlighter' ? size * 4 : size, tool, pressure: e.pointerType === 'pen' }
    draw()
  }
  const eraseAt = e => {
    const [x, y] = pt(e)
    const next = erasing.current.filter(s => !hitStroke(s, x, y, 8))
    if (next.length !== erasing.current.length) { erasing.current = next; commit(next) }
  }
  const move = e => {
    if (erasing.current) { eraseAt(e); return }
    if (!cur.current) return
    e.preventDefault()
    const evs = e.nativeEvent.getCoalescedEvents ? e.nativeEvent.getCoalescedEvents() : [e.nativeEvent]
    for (const ev of evs) { const [x, y] = pt(ev); cur.current.pts.push([+x.toFixed(1), +y.toFixed(1), +(ev.pressure || 0.5).toFixed(2)]) }
    draw()
  }
  const up = () => {
    if (erasing.current) { erasing.current = null; return }
    if (!cur.current) return
    const s = cur.current; cur.current = null
    if (liveRef.current) liveRef.current.setAttribute('d', '')
    commit([...strokes, s])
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
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {children}
      <g transform={gTransform}>
        {strokes.map((s, i) => <path key={i} d={strokePath(s)} fill={s.color} opacity={s.tool === 'highlighter' ? 0.35 : 1} />)}
        <path ref={liveRef} />
      </g>
    </svg>)
}

export function useInkTools(initial = 'pen') {
  const [tool, setTool] = useState(initial)
  const [color, setColor] = useState(COLORS[0])
  const [size, setSize] = useState(4)
  return { tool, setTool, color, setColor, size, setSize }
}

export function strokesToSvg(strokes) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  strokes.forEach(s => s.pts.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }))
  if (x0 === Infinity) return null
  const p = 20
  const paths = strokes.map(s => `<path d="${strokePath(s)}" fill="${s.color}" opacity="${s.tool === 'highlighter' ? 0.35 : 1}"/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0 - p} ${y0 - p} ${x1 - x0 + 2 * p} ${y1 - y0 + 2 * p}" width="${x1 - x0 + 2 * p}" height="${y1 - y0 + 2 * p}">${paths}</svg>`
}
