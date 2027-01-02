import React, { useEffect, useRef, useState } from 'react'
import { StickyNote, Network, Spline, ImagePlus, Link2, Trash2, GitBranchPlus } from 'lucide-react'
import { uid, addFile } from '../lib/db'
import { tap } from '../lib/tap'
import { safeUrl } from '../lib/safe'
import { InkLayer, InkToolbar, useInkTools } from './Ink'
import { useFileUrls } from './Media'
import { useInfinite, fingerPans } from './useInfinite'
import { useHistory } from '../lib/useHistory'
import CanvasTop, { UndoBar, ZoomBar } from './CanvasTop'
import { useWriting } from './useWriting'
import { strokesBBox } from '../lib/ink'
import { covers } from '../lib/scribble'
import { problem } from '../lib/toast'

const NOTE_COLORS = ['#fff7c2', '#ffd9c2', '#d8f0c8', '#cfe3ff', '#efd6ff']

export default function CanvasBoard({ note, update, head, close }) {
  const board = note.board
  const setBoard = fn => update(n => ({ board: typeof fn === 'function' ? fn(n.board) : { ...n.board, ...fn } }))
  const t = useInkTools('select')
  const h = useHistory({ strokes: board.strokes, items: board.items, edges: board.edges }, p => setBoard(b => ({ ...b, ...p })))
  const setInk = strokes => { h.remember(); setBoard(b => ({ ...b, strokes })) }
  const bar = useRef(null), imgInput = useRef(null)
  const [sel, setSel] = useState(null)
  const [connectFrom, setConnectFrom] = useState(null)
  const [mode, setMode] = useState(null) // 'connect'
  const fileUrls = useFileUrls(note.id)
  const cv = useInfinite({ start: board.view || { x: 0, y: 0, z: 1 }, onSettle: view => setBoard({ view }), content: () => extent(), panWith: e => !e.target.closest('.bitem') && (t.tool === 'select' || fingerPans(e)) }), { wrap, toWorld, center } = cv
  const addItem = (it) => { const item = { id: uid(), w: 220, h: 140, ...it }; h.remember(); setBoard(b => ({ ...b, items: [...b.items, item] })); setSel(item.id); return item }
  const addLink = (raw, title, x, y) => {
    const url = safeUrl(raw)
    if (!url) { problem('Only http(s) links can be clipped.'); return }
    addItem({ type: 'link', url, title: (title || url).slice(0, 200), x, y, w: 260, h: 110 })
  }
  const change = (id, patch) => { h.remember(id + Object.keys(patch), patch.text?.length); editItem(id, patch) }
  const editItem = (id, patch) => setBoard(b => ({ ...b, items: b.items.map(i => i.id === id ? { ...i, ...patch } : i) }))
  const removeItem = id => { h.remember(); setBoard(b => ({ ...b, items: b.items.filter(i => i.id !== id), edges: b.edges.filter(e => e.from !== id && e.to !== id) })) }

  // ---- item drag / resize ----
  const startDrag = (e, it, resize) => {
    e.stopPropagation(); e.preventDefault()
    setSel(it.id)
    const [sx, sy] = [e.clientX, e.clientY], z = cv.view.current.z; let first = true
    const move = ev => {
      if (ev.pointerId !== e.pointerId) return
      const dx = (ev.clientX - sx) / z, dy = (ev.clientY - sy) / z
      if (first) { if (!dx && !dy) return; h.remember(); first = false }
      editItem(it.id, resize ? { w: Math.max(80, it.w + dx), h: Math.max(40, it.h + dy) } : { x: it.x + dx, y: it.y + dy })
    }
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }
  const clickItem = it => {
    if (mode !== 'connect') return setSel(it.id)
    if (!connectFrom) return setConnectFrom(it.id)
    if (connectFrom !== it.id) h.remember(), setBoard(b => ({ ...b, edges: [...b.edges, { id: uid(), from: connectFrom, to: it.id }] }))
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
        } catch (e) { problem(e.message) }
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
    const b = strokesBBox(ink); h.remember()
    setBoard(n => ({ ...n, strokes: n.strokes.filter(s => !ink.includes(s)), items: [...n.items, { id: uid(), type: 'text', text, color: NOTE_COLORS[0], x: b.x0, y: b.y0, w: Math.max(160, b.x1 - b.x0 + 40), h: Math.max(80, b.y1 - b.y0 + 40) }] }))
  } })
  const items = board.items
  const byId = Object.fromEntries(items.map(i => [i.id, i]))
  const drawing = ['pen', 'write', 'highlighter', 'shape', 'eraser'].includes(t.tool)
  const extent = () => {
    const b = strokesBBox(board.strokes) || { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }
    for (const i of items) { b.x0 = Math.min(b.x0, i.x); b.y0 = Math.min(b.y0, i.y); b.x1 = Math.max(b.x1, i.x + i.w); b.y1 = Math.max(b.y1, i.y + i.h) }
    return b.x1 > b.x0 && b
  }
  const fit = () => { const b = extent(); if (b) cv.fit(b, bar.current.offsetHeight) }

  return (
    <div className="cv-wrap">
      <CanvasTop head={head} close={close} barRef={bar}><InkToolbar {...t} tools={['select', 'pen', 'write', 'shape', 'eraser']} onTool={() => setMode(null)}>
        <span className="sep" />
        <button title="Sticky note" onClick={() => { const [x, y] = center(); addItem({ type: 'text', text: '', x: x - 110, y: y - 70, color: NOTE_COLORS[items.length % 5] }) }}><StickyNote size={18} /></button>
        <button title="Mind-map node" onClick={() => { const [x, y] = center(); addItem({ type: 'node', text: 'Idea', x: x - 80, y: y - 25, w: 160, h: 50 }) }}><Network size={18} /></button>
        <button title="Connect two items" className={mode === 'connect' ? 'on' : ''} onClick={() => { setMode(m => m === 'connect' ? null : 'connect'); t.setTool('select'); setConnectFrom(null) }}><Spline size={18} /></button>
        <button title="Image" onClick={() => imgInput.current.click()}><ImagePlus size={18} /></button>
        <button title="Web clip / link" onClick={() => { const url = prompt('Paste a link to clip'); if (url) { const [x, y] = center(); addLink(url, url, x, y) } }}><Link2 size={18} /></button>
        {sel && <button title="Delete selected" onClick={() => { removeItem(sel); setSel(null) }}><Trash2 size={18} /></button>}
      </InkToolbar></CanvasTop>
      <input ref={imgInput} type="file" accept="image/*" hidden onChange={e => { ingest({ files: e.target.files, getData: () => '' }); e.target.value = '' }} />
      {mode === 'connect' && <div className="hint floating">{connectFrom ? 'Now tap the second item' : 'Tap the first item to connect'}</div>}
      <div ref={wrap} className="cv cv-dots" onPointerDown={e => { if (!e.target.closest('.bitem')) setSel(null) }}
        onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); ingest(e.dataTransfer, e.clientX, e.clientY) }}>
        <div className="world" data-world="">
          <svg className="edges" width="1" height="1">
            {board.edges.map(e => {
              const a = byId[e.from], b = byId[e.to]; if (!a || !b) return null
              const x1 = a.x + a.w / 2, y1 = a.y + a.h / 2, x2 = b.x + b.w / 2, y2 = b.y + b.h / 2, mx = (x1 + x2) / 2
              return <path key={e.id} d={`M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`} onDoubleClick={() => h.remember() || setBoard(bb => ({ ...bb, edges: bb.edges.filter(x => x.id !== e.id) }))} />
            })}
          </svg>
          {items.map(it => {
            const href = it.type === 'link' ? safeUrl(it.url) : null
            return (
            <div key={it.id} className={`bitem b-${it.type}${sel === it.id ? ' sel' : ''}${connectFrom === it.id ? ' linking' : ''}`}
              style={{ left: it.x, top: it.y, width: it.w, height: it.h, background: it.type === 'text' ? it.color : undefined }}
              onPointerDown={e => { e.stopPropagation(); clickItem(it) }}>
              <div className="grip" onPointerDown={e => startDrag(e, it)} />
              {it.type === 'text' && <textarea aria-label="Sticky note" value={it.text} onChange={e => change(it.id, { text: e.target.value })} />}
              {it.type === 'node' && <>
                <input aria-label="Idea" value={it.text} onChange={e => change(it.id, { text: e.target.value })} />
                <button className="child" title="Add child" onClick={() => addChild(it)}><GitBranchPlus size={14} /></button>
              </>}
              {it.type === 'image' && (fileUrls[it.fileId] ? <img src={fileUrls[it.fileId].url} draggable={false} alt={fileUrls[it.fileId].name || 'Picture'} /> : <span>image</span>)}
              {it.type === 'link' && <div className="clip">
                <input aria-label="Link title" value={it.title} onChange={e => change(it.id, { title: e.target.value })} />
                {href ? <a href={href} target="_blank" rel="noopener noreferrer nofollow">{href}</a> : <span>(blocked link)</span>}
                {it.text && <p>{it.text}</p>}
              </div>}
              {it.type === 'text' && sel === it.id && <div className="colors">{NOTE_COLORS.map((c, i) => <i key={c} aria-label={'Note colour ' + (i + 1)} style={{ background: c }} {...tap(() => change(it.id, { color: c }))} />)}</div>}
              <div className="resize" onPointerDown={e => startDrag(e, it, true)} />
            </div>)
          })}
        </div>
        <InkLayer strokes={board.strokes} commit={s => { const add = t.tool === 'write' && s.length > board.strokes.length; setInk(s); if (add) queue(s[s.length - 1]) }} tool={t.tool === 'write' ? 'pen' : t.tool} kind={t.tool === 'write' ? 'pen' : t.kind} color={t.color} size={t.size} eraser={t.eraser} shape={t.shape}
          onScribble={(z, left) => { const gone = items.filter(i => covers(z.hull, i.x, i.y, i.w, i.h)).map(i => i.id); if (left !== board.strokes) setInk(left); gone.forEach(removeItem); return left !== board.strokes || gone.length > 0 }}
          className="board-ink" toPoint={e => toWorld(e.clientX, e.clientY)} width="100%" height="100%"
          style={{ pointerEvents: drawing ? 'auto' : 'none', touchAction: 'none' }} enabled={drawing} />
      </div>
      <UndoBar h={h} />
      <ZoomBar {...cv} home={() => cv.set({ x: 0, y: bar.current.offsetHeight, z: 1 })} fit={fit} />
      {status && <div className={'hint floating' + (status.bad ? ' bad' : '')}>{status.text}</div>}
      {cv.scrollBars}
    </div>)
}
