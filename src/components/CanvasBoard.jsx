import React, { useEffect, useRef, useState } from 'react'
import { StickyNote, Network, Spline, ImagePlus, Link2, ZoomIn, ZoomOut, Maximize, Trash2, GitBranchPlus } from 'lucide-react'
import { uid, addFile } from '../lib/db'
import { tap } from '../lib/tap'
import { safeUrl } from '../lib/safe'
import { InkLayer, InkToolbar, useInkTools, useStrokeHistory, penState } from './Ink'
import { useFileUrls } from './Media'
import { useWriting } from './useWriting'
import { strokesBBox } from '../lib/ink'

const NOTE_COLORS = ['#fff7c2', '#ffd9c2', '#d8f0c8', '#cfe3ff', '#efd6ff']

export default function CanvasBoard({ note, update }) {
  const board = note.board
  const setBoard = fn => update(n => ({ board: typeof fn === 'function' ? fn(n.board) : { ...n.board, ...fn } }))
  const t = useInkTools('select')
  const h = useStrokeHistory(board.strokes, s => setBoard(b => ({ ...b, strokes: s })))
  const wrap = useRef(null), imgInput = useRef(null)
  const [view, setView] = useState(board.view || { x: 0, y: 0, z: 1 })
  const [sel, setSel] = useState(null)
  const [connectFrom, setConnectFrom] = useState(null)
  const [mode, setMode] = useState(null) // 'connect'
  const pointers = useRef(new Map()), gesture = useRef(null)
  const fileUrls = useFileUrls(note.id)
  const viewRef = useRef(view); viewRef.current = view

  useEffect(() => { if (view === board.view) return; const id = setTimeout(() => setBoard({ view }), 400); return () => clearTimeout(id) }, [view]) // eslint-disable-line

  const toWorld = (cx, cy) => {
    const r = wrap.current.getBoundingClientRect(), v = viewRef.current
    return [(cx - r.left - v.x) / v.z, (cy - r.top - v.y) / v.z]
  }
  const center = () => { const r = wrap.current.getBoundingClientRect(); return toWorld(r.left + r.width / 2, r.top + r.height / 2) }
  const addItem = (it) => { const item = { id: uid(), w: 220, h: 140, ...it }; setBoard(b => ({ ...b, items: [...b.items, item] })); setSel(item.id); return item }
  const addLink = (raw, title, x, y) => {
    const url = safeUrl(raw)
    if (!url) { alert('Only http(s) links can be clipped.'); return }
    addItem({ type: 'link', url, title: (title || url).slice(0, 200), x, y, w: 260, h: 110 })
  }
  const editItem = (id, patch) => setBoard(b => ({ ...b, items: b.items.map(i => i.id === id ? { ...i, ...patch } : i) }))
  const removeItem = id => setBoard(b => ({ ...b, items: b.items.filter(i => i.id !== id), edges: b.edges.filter(e => e.from !== id && e.to !== id) }))

  const zoomAt = (cx, cy, factor) => setView(v => {
    const r = wrap.current.getBoundingClientRect()
    const z = Math.min(4, Math.max(0.15, v.z * factor))
    const px = cx - r.left, py = cy - r.top
    return { z, x: px - (px - v.x) * (z / v.z), y: py - (py - v.y) * (z / v.z) }
  })

  // ---- background pan / pinch ----
  const onDown = e => {
    if (e.target.closest('.bitem')) return
    pointers.current.set(e.pointerId, [e.clientX, e.clientY])
    wrap.current.setPointerCapture(e.pointerId)
    if (pointers.current.size === 1) { gesture.current = { type: 'pan', start: [e.clientX, e.clientY], v: viewRef.current }; setSel(null) }
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      gesture.current = { type: 'pinch', d: Math.hypot(a[0] - b[0], a[1] - b[1]), v: viewRef.current, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }
    }
  }
  const onMove = e => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, [e.clientX, e.clientY])
    const g = gesture.current; if (!g) return
    if (g.type === 'pan') setView({ ...g.v, x: g.v.x + e.clientX - g.start[0], y: g.v.y + e.clientY - g.start[1] })
    if (g.type === 'pinch' && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      const r = wrap.current.getBoundingClientRect()
      const z = Math.min(4, Math.max(0.15, g.v.z * d / g.d))
      const px = g.mid[0] - r.left, py = g.mid[1] - r.top
      setView({ z, x: px - (px - g.v.x) * (z / g.v.z) + (mid[0] - g.mid[0]), y: py - (py - g.v.y) * (z / g.v.z) + (mid[1] - g.mid[1]) })
    }
  }
  const onUp = e => { pointers.current.delete(e.pointerId); if (pointers.current.size === 0) gesture.current = null }
  const onWheel = e => {
    if (e.ctrlKey || e.metaKey || !e.deltaX) zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.1 : 0.9)
    else setView(v => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }))
  }

  // ---- item drag / resize ----
  const startDrag = (e, it, resize) => {
    e.stopPropagation(); e.preventDefault()
    setSel(it.id)
    const [sx, sy] = [e.clientX, e.clientY], z = viewRef.current.z
    const move = ev => {
      const dx = (ev.clientX - sx) / z, dy = (ev.clientY - sy) / z
      editItem(it.id, resize ? { w: Math.max(80, it.w + dx), h: Math.max(40, it.h + dy) } : { x: it.x + dx, y: it.y + dy })
    }
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }
  const clickItem = it => {
    if (mode !== 'connect') return setSel(it.id)
    if (!connectFrom) return setConnectFrom(it.id)
    if (connectFrom !== it.id) setBoard(b => ({ ...b, edges: [...b.edges, { id: uid(), from: connectFrom, to: it.id }] }))
    setConnectFrom(null)
  }
  const addChild = it => {
    const kids = board.edges.filter(e => e.from === it.id).length
    const child = addItem({ type: 'node', x: it.x + it.w + 80, y: it.y + kids * 70 - 20, w: 160, h: 50, text: '' })
    setBoard(b => ({ ...b, edges: [...b.edges, { id: uid(), from: it.id, to: child.id }] }))
  }

  // ---- drop / paste (only plain text, images and http links are accepted) ----
  const ingest = async (dt, cx, cy) => {
    const [x, y] = cx != null ? toWorld(cx, cy) : center()
    const files = [...(dt.files || [])]
    for (const [i, f] of files.entries()) {
      if (f.type.startsWith('image/')) {
        try {
          const rec = await addFile(note.id, f, f.name)
          addItem({ type: 'image', fileId: rec.id, x: x + i * 30, y: y + i * 30, w: 300, h: 220 })
        } catch (e) { alert(e.message) }
      }
    }
    if (files.length) return
    const text = dt.getData('text/plain') || ''
    const url = dt.getData('text/uri-list') || (text.trim().match(/^https?:\/\/\S+$/) || [])[0]
    if (url) addLink(url.split('\n')[0], text && text !== url ? text : url, x, y)
    else if (text) addItem({ type: 'text', text: text.slice(0, 20000), x, y, color: NOTE_COLORS[0] })
  }
  useEffect(() => {
    const onPaste = e => {
      if (e.target.closest('textarea, input')) return
      e.preventDefault(); ingest(e.clipboardData)
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }) // eslint-disable-line

  const { status, queue } = useWriting({ done(text, ink) {
    const b = strokesBBox(ink)
    setBoard(n => ({ ...n, strokes: n.strokes.filter(s => !ink.includes(s)), items: [...n.items, { id: uid(), type: 'text', text, color: NOTE_COLORS[0], x: b.x0, y: b.y0, w: Math.max(160, b.x1 - b.x0 + 40), h: Math.max(80, b.y1 - b.y0 + 40) }] }))
  } })
  const items = board.items
  const byId = Object.fromEntries(items.map(i => [i.id, i]))
  const drawing = ['pen', 'write', 'highlighter', 'shape', 'eraser'].includes(t.tool)
  const gT = `translate(${view.x} ${view.y}) scale(${view.z})`

  return (
    <div className="board-wrap">
      <InkToolbar {...t} withSelect withMagic setTool={x => { t.setTool(x); setMode(null) }} onUndo={h.undo} onRedo={h.redo}>
        <span className="sep" />
        <button title="Sticky note" onClick={() => { const [x, y] = center(); addItem({ type: 'text', text: '', x: x - 110, y: y - 70, color: NOTE_COLORS[items.length % 5] }) }}><StickyNote size={18} /></button>
        <button title="Mind-map node" onClick={() => { const [x, y] = center(); addItem({ type: 'node', text: 'Idea', x: x - 80, y: y - 25, w: 160, h: 50 }) }}><Network size={18} /></button>
        <button title="Connect two items" className={mode === 'connect' ? 'on' : ''} onClick={() => { setMode(m => m === 'connect' ? null : 'connect'); t.setTool('select'); setConnectFrom(null) }}><Spline size={18} /></button>
        <button title="Image" onClick={() => imgInput.current.click()}><ImagePlus size={18} /></button>
        <button title="Web clip / link" onClick={() => { const url = prompt('Paste a link to clip'); if (url) { const [x, y] = center(); addLink(url, url, x, y) } }}><Link2 size={18} /></button>
        <span className="sep" />
        <button title="Zoom in" onClick={() => zoomAt(innerWidth / 2, innerHeight / 2, 1.2)}><ZoomIn size={18} /></button>
        <button title="Zoom out" onClick={() => zoomAt(innerWidth / 2, innerHeight / 2, 1 / 1.2)}><ZoomOut size={18} /></button>
        <button title="Reset the view" onClick={() => setView({ x: 0, y: 0, z: 1 })}><Maximize size={18} /></button>
        <span className="zoom">{Math.round(view.z * 100)}%</span>
        {sel && <button title="Delete selected" onClick={() => { removeItem(sel); setSel(null) }}><Trash2 size={18} /></button>}
      </InkToolbar>
      <input ref={imgInput} type="file" accept="image/*" hidden onChange={e => { ingest({ files: e.target.files, getData: () => '' }); e.target.value = '' }} />
      {mode === 'connect' && <div className="hint floating">{connectFrom ? 'Now tap the second item' : 'Tap the first item to connect'}</div>}
      <div ref={wrap} className="board" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        onWheel={onWheel} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); ingest(e.dataTransfer, e.clientX, e.clientY) }}
        style={{ backgroundPosition: `${view.x}px ${view.y}px`, backgroundSize: `${40 * view.z}px ${40 * view.z}px` }}>
        <div className="world" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})` }}>
          <svg className="edges" width="1" height="1">
            {board.edges.map(e => {
              const a = byId[e.from], b = byId[e.to]; if (!a || !b) return null
              const x1 = a.x + a.w / 2, y1 = a.y + a.h / 2, x2 = b.x + b.w / 2, y2 = b.y + b.h / 2, mx = (x1 + x2) / 2
              return <path key={e.id} d={`M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`} onDoubleClick={() => setBoard(bb => ({ ...bb, edges: bb.edges.filter(x => x.id !== e.id) }))} />
            })}
          </svg>
          {items.map(it => {
            const href = it.type === 'link' ? safeUrl(it.url) : null
            return (
            <div key={it.id} className={`bitem b-${it.type}${sel === it.id ? ' sel' : ''}${connectFrom === it.id ? ' linking' : ''}`}
              style={{ left: it.x, top: it.y, width: it.w, height: it.h, background: it.type === 'text' ? it.color : undefined }}
              onPointerDown={e => { e.stopPropagation(); clickItem(it) }}>
              <div className="grip" onPointerDown={e => startDrag(e, it)} />
              {it.type === 'text' && <textarea aria-label="Sticky note" value={it.text} onChange={e => editItem(it.id, { text: e.target.value })} />}
              {it.type === 'node' && <>
                <input aria-label="Idea" value={it.text} onChange={e => editItem(it.id, { text: e.target.value })} />
                <button className="child" title="Add child" onClick={() => addChild(it)}><GitBranchPlus size={14} /></button>
              </>}
              {it.type === 'image' && (fileUrls[it.fileId] ? <img src={fileUrls[it.fileId].url} draggable={false} alt={fileUrls[it.fileId].name || 'Picture'} /> : <span>image</span>)}
              {it.type === 'link' && <div className="clip">
                <input aria-label="Link title" value={it.title} onChange={e => editItem(it.id, { title: e.target.value })} />
                {href ? <a href={href} target="_blank" rel="noopener noreferrer nofollow">{href}</a> : <span>(blocked link)</span>}
                {it.text && <p>{it.text}</p>}
              </div>}
              {it.type === 'text' && sel === it.id && <div className="colors">{NOTE_COLORS.map((c, i) => <i key={c} aria-label={'Note colour ' + (i + 1)} style={{ background: c }} {...tap(() => editItem(it.id, { color: c }))} />)}</div>}
              <div className="resize" onPointerDown={e => startDrag(e, it, true)} />
            </div>)
          })}
        </div>
        <InkLayer strokes={board.strokes} commit={s => { const add = t.tool === 'write' && s.length > board.strokes.length; h.commit(s); if (add) queue(s[s.length - 1]) }} tool={t.tool === 'write' ? 'pen' : t.tool} color={t.color} size={t.size} eraser={t.eraser} shape={t.shape}
          className="board-ink" toPoint={e => toWorld(e.clientX, e.clientY)} gTransform={gT} width="100%" height="100%"
          style={{ pointerEvents: drawing ? 'auto' : 'none', touchAction: 'none' }} enabled={drawing} />
      </div>
      {status && <div className={'hint floating' + (status.bad ? ' bad' : '')}>{status.text}</div>}
      {drawing && penState.seen && <div className="hint floating bottom">Pen draws - fingers pan</div>}
    </div>)
}
