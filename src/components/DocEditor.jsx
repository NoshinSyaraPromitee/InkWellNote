/* One endless page. The typed text, handwriting, drawings and free text boxes all live on the same canvas,
   which fills the screen and goes on in every direction. "Type" edits the text, "Draw" puts the pen on top of it.
   The magic pen turns what you write into typed text right where you wrote it. */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Paperclip, Bold, Italic, Heading1, Heading2, List, ListChecks, Table, Sigma, Link2, Image, Mic, Square, AudioLines, Video, Eye, Type, Camera,
  PenLine, Trash2, X, FileDown, GripVertical, Shapes } from 'lucide-react'
import { renderMarkdown } from '../lib/markdown'
import { addFile, getNote, patchNote, updateFileMeta, uid } from '../lib/db'
import { safeUrl } from '../lib/safe'
import { toggleMdTask } from '../lib/text'
import { toLatex, ocrImage } from '../lib/ocr'
import { penColor, strokesBBox } from '../lib/ink'
import { covers, inside } from '../lib/scribble'
import { loader } from '../lib/loader'
import { useFileUrls, useRecorder, useDictation } from './Media'
import { eraserTargets, touched, rubOut } from '../lib/textEraser'
import { InkLayer, InkToolbar, penState, useInkTools, strokesToSvg } from './Ink'
import { useInfinite, fingerPans } from './useInfinite'
import { useHistory } from '../lib/useHistory'
import CanvasTop, { UndoBar, ZoomBar } from './CanvasTop'
import { nearestShape } from '../lib/shapes'
import { quote } from '../lib/quotes'
import { useWriting } from './useWriting'
import LiveEditor from './LiveEditor'
import { problem } from '../lib/toast'

export const nextPage = { draw: false }                                 // the "Ink page" shortcut opens a page with the pen ready
const mdText = s => s.replace(/[[\]()<>`]/g, '')
const INKS = ['pen', 'write', 'highlighter', 'shape', 'eraser']
const PAPERS = [['plain', 'Plain'], ['lines', 'Lined'], ['grid', 'Grid'], ['dots', 'Dots']]

function Preview({ body, fileUrls, onToggleTask, onWiki, className }) {
  const click = e => {
    const w = e.target.closest('[data-wiki]')
    if (w) { e.preventDefault(); onWiki?.(w.dataset.wiki); return }
    if (e.target.dataset.task !== undefined) onToggleTask?.(+e.target.dataset.task)
    const a = e.target.closest('a[href]')
    if (a && !a.hasAttribute('download')) { e.preventDefault(); const url = safeUrl(a.getAttribute('href')); if (url) window.open(url, '_blank', 'noopener,noreferrer') }
  }
  const html = useMemo(() => renderMarkdown(body, fileUrls), [body, fileUrls])
  return <div className={'md ' + (className || '')} onClick={click} dangerouslySetInnerHTML={{ __html: html }} />
}

/* A piece of text sitting anywhere on the page. */
function TextBox({ box, scale, editing, setEditing, change, remove, locked }) {
  const ta = useRef(null)
  useLayoutEffect(() => { if (editing && ta.current) { ta.current.style.height = 'auto'; ta.current.style.height = ta.current.scrollHeight + 'px' } }, [editing, box.text, box.w])
  useEffect(() => { if (editing) ta.current?.focus() }, [editing])
  const drag = (e, kind) => {
    e.preventDefault(); e.stopPropagation()
    const x = e.clientX, y = e.clientY, move = ev => { if (ev.pointerId !== e.pointerId) return; const dx = (ev.clientX - x) / scale.current.z, dy = (ev.clientY - y) / scale.current.z; change(kind === 'w' ? { w: Math.max(60, box.w + dx) } : { x: box.x + dx, y: box.y + dy }) }
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up) }
    addEventListener('pointermove', move); addEventListener('pointerup', up)
  }
  return <div data-box={box.id} className={'tbox' + (editing ? ' editing' : '')} style={{ left: box.x, top: box.y, width: box.w, fontSize: box.size, color: box.color && penColor(box.color) }}>
    {editing && !locked && <span className="tb-bar"><button onPointerDown={e => drag(e, 'm')} title="Move"><GripVertical size={15} /></button><button onPointerDown={e => { e.preventDefault(); remove() }} title="Delete"><X size={15} /></button></span>}
    {editing && !locked ? <textarea ref={ta} value={box.text} rows={1} onChange={e => change({ text: e.target.value })} onBlur={() => { setEditing(null); if (!box.text.trim()) remove() }} />
      : <div className="md" onClick={() => !locked && setEditing(box.id)} dangerouslySetInnerHTML={{ __html: renderMarkdown(box.text) }} />}
    {editing && !locked && <span className="tb-size" onPointerDown={e => drag(e, 'w')} />}
  </div>
}

/* A picture lying on the canvas. Tap it, then drag to move it or pull the corner to resize. */
function Picture({ box, scale, file, on, select, change, begin, remove }) {
  const drag = (e, kind) => {
    e.preventDefault(); e.stopPropagation(); let first = true
    const move = ev => {
      if (ev.pointerId !== e.pointerId) return
      const dx = (ev.clientX - e.clientX) / scale.current.z, dy = (ev.clientY - e.clientY) / scale.current.z
      if (first) { if (Math.hypot(dx, dy) * scale.current.z < 4) return; begin(); first = false }
      if (kind === 'size') { const w = Math.max(40, box.w + dx); change({ w, h: w * box.h / box.w }) } else change({ x: box.x + dx, y: box.y + dy })
    }
    const up = ev => { if (ev.pointerId !== e.pointerId) return; removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up) }
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up)
  }
  return <div data-pic={box.id} className={'pic' + (on ? ' on' : '')} style={{ left: box.x, top: box.y, width: box.w, height: box.h }} onClick={e => { e.stopPropagation(); select() }} onPointerDown={e => on && drag(e, 'move')}>
    {file ? <img src={file.url} alt={file.name || 'Picture'} draggable={false} /> : <span>Loading picture...</span>}
    {on && <><button className="pic-del" style={{ transform: `scale(${1 / scale.current.z})` }} onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); remove() }} title="Delete picture"><Trash2 size={17} /></button><span className="pic-size" style={{ transform: `scale(${1 / scale.current.z})` }} onPointerDown={e => drag(e, 'size')} /></>}
  </div>
}
const boxH = b => b.h || b.size * 1.6 * Math.max(1, b.text.split('\n').length)

export default function DocEditor({ note, update, openTitle, head, close }) {
  const ed = useRef(null), bar = useRef(null), inner = useRef(null), fileInput = useRef(null), camInput = useRef(null), picInput = useRef(null)
  const [mode, setMode] = useState(() => { const d = nextPage.draw || (note.type === 'ink' && !note.body); nextPage.draw = false; return d ? 'draw' : 'type' })
  const t = useInkTools(), { tool, setTool, color, size } = t, draw = mode === 'draw'
  const fileUrls = useFileUrls(note.id)
  const strokes = note.ink?.strokes || [], boxes = note.boxes || [], paper = note.ink?.paper || (note.type === 'ink' ? 'lines' : 'plain')

  /* ---------- the view. Typed text is a column in the middle; once there is ink, the column keeps its width,
     so drawings always stay on the words they belong to ---------- */
  const [room, setRoom] = useState(innerWidth)
  const fixed = (strokes.length || boxes.length) && (note.ink?.w || (note.type === 'ink' ? 1000 : 0)), W = fixed || Math.min(820, room - 24)
  const cv = useInfinite({ start: { x: 0, y: 150, z: 1 }, gap: paper === 'dots' ? 30 : 40, content: () => extent(), onMove: () => ed.current?.measure(),
    panWith: e => !e.target.closest('.picked,.tb-size,.pic.on') && (draw ? tool === 'select' || fingerPans(e) : e.pointerType !== 'mouse') }), { wrap, view, toWorld } = cv
  const home = () => { const w = wrap.current.clientWidth, z = Math.min(1, (w - 16) / W); cv.set({ z, x: (w - W * z) / 2, y: bar.current.classList.contains('shut') ? 66 : Math.max(bar.current.offsetHeight, w > 900 ? 172 : 0) + 20 }); cv.moved.current = false }
  useLayoutEffect(home, [W]) // eslint-disable-line
  useEffect(() => { const f = () => { setRoom(innerWidth); if (!cv.moved.current) home() }; addEventListener('resize', f); return () => removeEventListener('resize', f) }) // eslint-disable-line
  const extent = () => {
    const b = bounds({ strokes, boxes })
    if (note.body || b.x1 < b.x0) { b.x0 = Math.min(b.x0, 0); b.y0 = Math.min(b.y0, 0); b.x1 = Math.max(b.x1, W); b.y1 = Math.max(b.y1, note.body ? inner.current.firstChild.offsetHeight : 200) }
    return b
  }
  const fit = () => cv.fit(extent(), bar.current.offsetHeight)

  /* ---------- one history for typed text, ink, text boxes and pictures ---------- */
  const body = note.body || '', seen = useRef(body)
  const apply = (s, b, body) => update(n => ({ ...(body === undefined ? {} : { body }), ink: { ...n.ink, strokes: s, paper: n.ink?.paper || paper, w: n.ink?.w || Math.round(W) }, boxes: b }))
  const now = useRef({}); now.current = { strokes, boxes, body }
  const h = useHistory(now.current, p => { now.current = p; seen.current = p.body; apply(p.strokes, p.boxes, p.body); setPicked(null) })
  useEffect(() => { if (body === seen.current) return; h.remember('type', body.length, { ...now.current, body: seen.current }); seen.current = body; h.redraw() }, [body]) // eslint-disable-line -- typed, dictated, scanned or ticked: every way the text can change
  const set = p => { now.current = h.now = { ...now.current, ...p } }
  const commit = (s = now.current.strokes, b = now.current.boxes, text) => { h.remember(); set({ strokes: s, boxes: b, ...(text === undefined ? {} : { body: seen.current = text }) }); apply(s, b, text) }
  const changeBox = (id, p) => { const b = now.current.boxes.map(x => (x.id === id ? { ...x, ...p } : x)); set({ boxes: b }); apply(now.current.strokes, b) }
  const removeBox = id => { setEditing(null); if (now.current.boxes.some(b => b.id === id)) commit(undefined, now.current.boxes.filter(b => b.id !== id)) }
  const [editing, setEditing] = useState(null)

  /* ---------- eraser on typed text and boxes ---------- */
  const rub = useRef(null), [wiped, setWiped] = useState([])
  const onErase = p => {
    if (!p) { rub.current = t.eraser.kinds.text ? { all: eraserTargets(inner.current, t.eraser.whole), hit: new Set() } : null; return }
    const g = rub.current; if (!g) return
    const n = g.hit.size; touched(g.all, p.clientX, p.clientY, t.eraser.size / 2).forEach(x => g.hit.add(x)); if (g.hit.size === n) return
    const r = inner.current.getBoundingClientRect(); setWiped([...g.hit].flatMap(x => x.rects.map(q => ({ left: (q.left - r.left) / view.current.z, top: (q.top - r.top) / view.current.z, width: q.width / view.current.z, height: q.height / view.current.z }))))
  }
  const onEraseEnd = s => {
    const hit = [...(rub.current?.hit || [])]; rub.current = null; setWiped([])
    const old = note.body || '', out = hit.length ? rubOut(hit, old, now.current.boxes, (node, o) => ed.current.posAt(node, o)) : { body: old, boxes: now.current.boxes }
    if (s !== now.current.strokes || hit.length) commit(s, out.boxes, out.body === old ? undefined : out.body)
  }

  const onScribble = (z, left) => {
    const el = wrap.current.getBoundingClientRect(), v = view.current, hull = z.hull.map(([x, y]) => [x * v.z + v.x + el.left, y * v.z + v.y + el.top])
    const words = eraserTargets(inner.current, false).filter(w => w.rects.some(q => covers(hull, q.left, q.top, q.width, q.height, .4)))
    const old = note.body || '', out = words.length ? rubOut(words, old, now.current.boxes, (node, o) => ed.current.posAt(node, o)) : { body: old, boxes: now.current.boxes }
    const rest = out.boxes.filter(b => !(b.img && covers(z.hull, b.x, b.y, b.w, b.h)))
    if (left === now.current.strokes && !words.length && rest.length === out.boxes.length) return false
    commit(left, rest, out.body === old ? undefined : out.body); return true
  }

  /* ---------- pictures ---------- */
  const addPictures = async (files, at) => {
    let [x, y] = at || cv.center()
    for (const f of [...files].filter(f => f.type.startsWith('image/'))) {
      try {
        const rec = await addFile(note.id, f, f.name || 'Picture'), url = URL.createObjectURL(f)
        const [nw, nh] = await new Promise(done => { const im = new window.Image(); im.onload = () => done([im.naturalWidth || 400, im.naturalHeight || 300]); im.onerror = () => done([400, 300]); im.src = url }); URL.revokeObjectURL(url)
        if (!here.current) return
        const w = Math.min(nw, 420, innerWidth * .7 / view.current.z), h = w * nh / nw, id = uid()
        commit(undefined, [...now.current.boxes, { id, x: x - w / 2, y: y - h / 2, w, h, size: 20, color: '#1d1a16', text: '', img: rec.id }]); setEditing(id); setTool('select'); setPicked(null); x += 30; y += 30
      } catch (e) { problem(e.message) }
    }
  }
  const paste = useRef(null); paste.current = e => { const fs = [...(e.clipboardData?.files || [])]; if (draw && fs.length && !e.target.closest?.('input,textarea')) { e.preventDefault(); addPictures(fs) } }
  useEffect(() => { const f = e => paste.current(e); document.addEventListener('paste', f); return () => document.removeEventListener('paste', f) }, [])

  /* ---------- handwriting -> text, in place ---------- */
  const { status, queue, convert } = useWriting({
    done(text, written, math) {
      const ink = written.filter(s => now.current.strokes.includes(s)); if (!ink.length) return    // erased or undone while it was being read
      const bb = strokesBBox(ink), rows = text.split('\n').length, sz = math ? 24 : Math.round(Math.min(44, Math.max(17, (bb.y1 - bb.y0) / rows * .72)))
      const box = { id: uid(), x: bb.x0 - 4, y: bb.y0 - 6, w: Math.max(130, (bb.x1 - bb.x0) * 1.25 + 24), size: sz, color: ink[0].color, text: math ? `$$${toLatex(text)}$$` : text }
      commit(now.current.strokes.filter(s => !ink.includes(s)), [...now.current.boxes, box]); setPicked(null)
    }
  })

  /* ---------- lasso ---------- */
  const lead = useRef(0), [loop, setLoop] = useState(null), [picked, setPicked] = useState(null)
  const point = e => toWorld(e.clientX, e.clientY)
  const bounds = p => { const bb = strokesBBox(p.strokes) || { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }; for (const b of p.boxes) { bb.x0 = Math.min(bb.x0, b.x); bb.y0 = Math.min(bb.y0, b.y); bb.x1 = Math.max(bb.x1, b.x + b.w); bb.y1 = Math.max(bb.y1, b.y + boxH(b)) } return bb }
  const lasso = {
    onPointerDown(e) { if (e.button || loop || fingerPans(e)) return; lead.current = e.pointerId; if (e.pointerType === 'pen') penState.seen = true; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setPicked(null); setLoop([point(e)]) },
    onPointerMove(e) { if (loop && e.pointerId === lead.current) { const p = point(e); setLoop(l => l && [...l, p]) } },
    onPointerCancel(e) { if (e.pointerId === lead.current) setLoop(null) },
    onPointerUp(e) {
      if (!loop || e.pointerId !== lead.current) return
      const hit = loop.length > 5 && { strokes: strokes.filter(s => s.pts.filter(p => inside(loop, p[0], p[1])).length > s.pts.length * .6), boxes: boxes.filter(b => (b.img ? inside(loop, b.x + b.w / 2, b.y + b.h / 2) : inside(loop, b.x + Math.min(b.w, 60) / 2, b.y + b.size * .7))) }
      setLoop(null); setPicked(hit && hit.strokes.length + hit.boxes.length ? hit : null)
    }
  }
  const dragPicked = e => {
    if (e.target.closest('button')) return
    e.preventDefault(); e.stopPropagation()
    const [x0, y0] = point(e), from = picked, base = now.current; h.remember()
    const move = ev => {
      if (ev.pointerId !== e.pointerId) return
      const [x, y] = point(ev), dx = x - x0, dy = y - y0
      const s = from.strokes.map(q => ({ ...q, pts: q.pts.map(p => [p[0] + dx, p[1] + dy, p[2]]) })), b = from.boxes.map(q => ({ ...q, x: q.x + dx, y: q.y + dy }))
      set({ strokes: base.strokes.map(q => { const i = from.strokes.indexOf(q); return i < 0 ? q : s[i] }), boxes: base.boxes.map(q => { const i = from.boxes.indexOf(q); return i < 0 ? q : b[i] }) })
      apply(now.current.strokes, now.current.boxes); setPicked({ strokes: s, boxes: b })
    }
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up) }
    addEventListener('pointermove', move); addEventListener('pointerup', up)
  }
  const bb = picked && bounds(picked)

  /* ---------- typed text ---------- */
  const ready = () => { if (mode === 'read') setMode('type'); return ed.current }
  const insert = (before, after = '', ph = '') => { const e = ready(); if (!e) return update(n => ({ body: (n.body || '') + before + ph + after })); if (after || ph) e.wrap(before, after, ph); else e.insert(before) }
  const block = text => { const e = ready(); if (e) e.insertBlock(text.replace(/^\n+|\n+$/g, '')); else update(n => ({ body: (n.body || '') + '\n' + text })) }
  const line = p => { const e = ready(); if (e) e.line(p); else update(n => ({ body: (n.body || '') + '\n' + p })) }
  const here = useRef(true); useEffect(() => { here.current = true; return () => { here.current = false } }, [])      // false once the note is closed, e.g. a recording that ends by leaving
  const attach = async (blob, name) => { try { const f = await addFile(note.id, blob, name), md = `![[file:${f.id}|${mdText(f.name)}]]`; if (here.current) block(md); else patchNote(note.id, { body: (getNote(note.id)?.body || '') + '\n' + md }); return f } catch (e) { problem(e.message); return null } }
  const onFiles = async files => { for (const f of files) await attach(f, f.name) }
  const onScan = file => loader.run('Scanning your page', async () => {
    const f = await attach(file, file.name); if (!f) return
    const text = await ocrImage(file).catch(() => ''); await updateFileMeta(f.id, { text })
    update(n => ({ body: (n.body || '') + `\n\n**Scanned text:**\n${text}\n`, ocrText: (n.ocrText || '') + '\n' + text }))
  })
  const recorder = useRecorder(blob => attach(blob, 'Recording ' + new Date().toLocaleTimeString()))
  const dict = useDictation(x => insert(x))
  const exportSvg = () => {
    const svg = strokesToSvg(strokes); if (!svg) return
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })); a.download = note.title + '.svg'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000)
  }

  const modes = <span className="seg">{[['type', Type, 'Type'], ['draw', PenLine, 'Draw'], ['read', Eye, 'Read']].map(([m, I, label]) => <button key={m} className={mode === m ? 'on' : ''} aria-pressed={mode === m} onClick={() => { setMode(m); setPicked(null); setEditing(null) }}><I size={17} /><b>{label}</b></button>)}</span>
  const picButton = <button className="named" onClick={() => picInput.current.click()} title="Insert image"><Image size={18} /> Image</button>
  const typing = [
    [Heading1, () => line('# '), 'Heading'], [Heading2, () => line('## '), 'Subheading'], [Bold, () => insert('**', '**', 'bold'), 'Bold'], [Italic, () => insert('*', '*', 'italic'), 'Italic'],
    [List, () => line('- '), 'List'], [ListChecks, () => line('- [ ] '), 'Checklist'], [Table, () => block('| Column | Column |\n|---|---|\n|  |  |'), 'Table'],
    [Sigma, () => insert('$', '$', 'x^2'), 'Math'], [Link2, () => insert('[[', ']]', 'Note title'), 'Link note'],
    [Paperclip, () => fileInput.current.click(), 'Attach a file or video'], [Camera, () => camInput.current.click(), 'Scan document (OCR)'], [Video, () => block('https://www.youtube.com/watch?v='), 'Embed video']]

  return (
    <div className="cv-wrap doc-editor">
      <CanvasTop head={head} close={close} barRef={bar}>
        {draw ? <InkToolbar {...t} withText tools={['select', 'pen', 'write', 'shape', 'eraser', 'lasso', 'box']} before={<>{modes}<span className="sep" /></>} onTool={() => { setPicked(null); setEditing(null) }}>
          {picButton}
          <select value={paper} onChange={e => update(n => ({ ink: { strokes: [], ...n.ink, paper: e.target.value } }))} title="Paper">{PAPERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          {strokes.length > 0 && <button onClick={exportSvg} title="Save the drawing as an image (SVG)"><FileDown size={18} /></button>}
        </InkToolbar> : <div className="toolbar">
          {modes}
          {mode === 'type' && <><span className="sep" />
          {picButton}
          {typing.map(([I, fn, title]) => <button key={title} onClick={fn} title={title}><I size={18} /></button>)}
          {recorder.recording ? <button className="rec" onClick={recorder.stop}><Square size={16} /> {recorder.secs}s</button> : <button onClick={recorder.start} title="Record audio"><Mic size={18} /></button>}
          {dict.supported && <button className={dict.on ? 'on' : ''} onClick={dict.on ? dict.stop : dict.start} title="Dictate"><AudioLines size={18} /></button>}</>}
        </div>}
      </CanvasTop>
      <input ref={fileInput} type="file" multiple hidden onChange={e => { onFiles([...e.target.files]); e.target.value = '' }} />
      <input ref={picInput} type="file" accept="image/*" multiple hidden onChange={e => { const fs = [...e.target.files]; e.target.value = ''; draw ? addPictures(fs) : onFiles(fs) }} />
      <input ref={camInput} type="file" accept="image/*" capture="environment" hidden onChange={e => { e.target.files[0] && onScan(e.target.files[0]); e.target.value = '' }} />

      <div ref={wrap} className={'cv page cv-' + paper} onClick={e => { if (boxes.some(b => b.img && b.id === editing)) setEditing(null); if (mode === 'type' && e.target === wrap.current) ed.current?.focus() }}
        onDragOver={e => draw && e.preventDefault()} onDrop={e => { if (!draw) return; e.preventDefault(); addPictures(e.dataTransfer.files, point(e)) }}>
        <div ref={inner} data-world="" className={'world page-in' + (draw ? ' drawing' + (tool === 'select' ? ' hand' : '') : '')} style={{ width: W }}>
          {mode !== 'read' ? <LiveEditor ref={ed} value={note.body || ''} files={fileUrls} placeholder={draw ? '' : quote()}
            onUndo={h.undo} onRedo={h.redo} onChange={body => update({ body })} onCaret={r => cv.reveal(r, bar.current.offsetHeight + 12)} onDropFiles={onFiles} onPasteFiles={onFiles} onDropLink={(url, x) => insert(`[${mdText(x && x !== url ? x : url).slice(0, 200)}](${url})`)} />
            : <Preview body={note.body} fileUrls={fileUrls} onWiki={openTitle} onToggleTask={i => update({ body: toggleMdTask(note.body, i) })} />}
          {boxes.map(b => b.img ? <Picture key={b.id} box={b} scale={view} file={fileUrls[b.img]} on={editing === b.id && mode !== 'read'} select={() => mode !== 'read' && setEditing(b.id)} begin={() => h.remember()} change={p => changeBox(b.id, p)} remove={() => removeBox(b.id)} /> : <TextBox key={b.id} box={b} scale={view} editing={editing === b.id} setEditing={setEditing} locked={mode === 'read'} change={p => { h.remember('box' + b.id + Object.keys(p), p.text?.length); changeBox(b.id, p) }} remove={() => removeBox(b.id)} />)}
        </div>
        <InkLayer className="page-ink" strokes={strokes} commit={s => { const add = tool === 'write' && s.length > strokes.length; commit(s); if (add) queue(s[s.length - 1]) }} tool={tool === 'write' ? 'pen' : tool} kind={tool === 'write' ? 'pen' : t.kind} color={color} size={size}
          width="100%" height="100%" toPoint={point} enabled={draw && INKS.includes(tool)} eraser={t.eraser} shape={t.shape} onErase={onErase} onEraseEnd={onEraseEnd} onScribble={onScribble} style={{ touchAction: 'none', pointerEvents: draw && INKS.includes(tool) ? 'auto' : 'none' }} />
        {draw && tool === 'box' && <div className="page-catch" onClick={e => { const [x, y] = point(e), id = uid(); commit(undefined, [...now.current.boxes, { id, x, y: y - size * .7, w: Math.max(260, size * 9), size, color, text: '' }]); setEditing(id); setMode('type') }} />}
        {draw && tool === 'lasso' && <svg className="page-catch" width="100%" height="100%" {...lasso}><g data-world="">{loop && <path className="loop" d={'M' + loop.map(p => p.join(' ')).join('L')} />}</g></svg>}
        <div className="world" data-world="">
          {wiped.map((s, i) => <i key={i} className="wiped" style={s} />)}
          {picked && <div className="picked" style={{ left: bb.x0 - 10, top: bb.y0 - 10, width: bb.x1 - bb.x0 + 20, height: bb.y1 - bb.y0 + 20 }} onPointerDown={dragPicked}>
            <span className="pick-bar" style={{ transform: `scale(${1 / cv.z})` }}>
              {picked.strokes.some(s => s.tool === 'pen') && <><button onClick={() => convert(picked.strokes.filter(s => s.tool === 'pen'))}><Type size={16} /> To text</button><button onClick={() => convert(picked.strokes.filter(s => s.tool === 'pen'), true)}><Sigma size={16} /> To math</button></>}
              {picked.strokes.some(s => s.tool !== 'shape') && <button onClick={() => { commit(strokes.map(s => { const pts = picked.strokes.includes(s) && s.tool !== 'shape' && nearestShape(s.pts); return pts ? { pts, color: s.color, size: s.size, tool: 'shape' } : s })); setPicked(null) }}><Shapes size={16} /> To shape</button>}
              <button title="Delete" onClick={() => { commit(strokes.filter(s => !picked.strokes.includes(s)), boxes.filter(b => !picked.boxes.includes(b))); setPicked(null) }}><Trash2 size={16} /></button>
            </span></div>}
          {status && <div className={'write-status' + (status.bad ? ' bad' : '')} style={{ left: status.x, top: status.y, transform: `scale(${1 / cv.z})` }}>{status.text}</div>}
        </div>
      </div>
      {cv.scrollBars}
      <UndoBar h={h} />
      <ZoomBar {...cv} home={home} fit={fit} />
    </div>)
}
