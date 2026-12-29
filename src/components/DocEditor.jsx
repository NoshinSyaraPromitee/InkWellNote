/* One page for everything. The typed text, handwriting, drawings and free text boxes all live on the same
   sheet: "Type" edits the text, "Draw" puts the pen on top of it. The magic pen turns what you write into
   typed text right where you wrote it; the lasso converts, moves or deletes anything already on the page. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Bold, Italic, Heading1, Heading2, List, ListChecks, Table, Code, Sigma, Link2, Image, Mic, Square, AudioLines, Video, Eye, Type, Camera,
  Pen, Highlighter, Eraser, Undo2, Redo2, Lasso, WandSparkles, TextCursorInput, PenLine, Trash2, X, FileDown, GripVertical, Shapes } from 'lucide-react'
import { renderMarkdown } from '../lib/markdown'
import { addFile, getNote, patchNote, updateFileMeta, uid } from '../lib/db'
import { safeUrl } from '../lib/safe'
import { toggleMdTask } from '../lib/text'
import { toLatex, ocrImage } from '../lib/ocr'
import { strokesBBox } from '../lib/ink'
import { loader } from '../lib/loader'
import { useFileUrls, useRecorder, useDictation } from './Media'
import { eraserTargets, touched, rubOut } from '../lib/textEraser'
import { InkLayer, useInkTools, strokesToSvg, ToolOptions } from './Ink'
import { nearestShape } from '../lib/shapes'
import { quote } from '../lib/quotes'
import ColorBox from './ColorBox'
import { useWriting } from './useWriting'
import LiveEditor from './LiveEditor'

export const nextPage = { draw: false }                                 // the "Ink page" shortcut opens a page with the pen ready
const mdText = s => s.replace(/[[\]()<>`]/g, '')
const PAPERS = [['plain', 'Plain'], ['lines', 'Lined'], ['grid', 'Grid'], ['dots', 'Dots']]

function Preview({ body, fileUrls, onToggleTask, onWiki, className }) {
  const click = e => {
    const w = e.target.closest('[data-wiki]')
    if (w) { e.preventDefault(); onWiki?.(w.dataset.wiki); return }
    if (e.target.dataset.task !== undefined) onToggleTask?.(+e.target.dataset.task)
    const a = e.target.closest('a[href]')
    if (a && !a.hasAttribute('download')) { e.preventDefault(); const url = safeUrl(a.getAttribute('href')); if (url) window.open(url, '_blank', 'noopener,noreferrer') }
  }
  return <div className={'md ' + (className || '')} onClick={click} dangerouslySetInnerHTML={{ __html: renderMarkdown(body, fileUrls) }} />
}

/* A piece of text sitting anywhere on the page. */
function TextBox({ box, scale, editing, setEditing, change, remove, locked }) {
  const ta = useRef(null)
  useLayoutEffect(() => { if (editing && ta.current) { ta.current.style.height = 'auto'; ta.current.style.height = ta.current.scrollHeight + 'px' } }, [editing, box.text, box.w])
  useEffect(() => { if (editing) ta.current?.focus() }, [editing])
  const drag = (e, kind) => {
    e.preventDefault(); e.stopPropagation()
    const x = e.clientX, y = e.clientY, move = ev => { const dx = (ev.clientX - x) / scale, dy = (ev.clientY - y) / scale; change(kind === 'w' ? { w: Math.max(60, box.w + dx) } : { x: Math.max(0, box.x + dx), y: Math.max(0, box.y + dy) }) }
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up) }
    addEventListener('pointermove', move); addEventListener('pointerup', up)
  }
  return <div data-box={box.id} className={'tbox' + (editing ? ' editing' : '')} style={{ left: box.x, top: box.y, width: box.w, fontSize: box.size, color: box.color }}>
    {editing && !locked && <span className="tb-bar"><button onPointerDown={e => drag(e, 'm')} title="Move"><GripVertical size={15} /></button><button onPointerDown={e => { e.preventDefault(); remove() }} title="Delete"><X size={15} /></button></span>}
    {editing && !locked ? <textarea ref={ta} value={box.text} rows={1} onChange={e => change({ text: e.target.value })} onBlur={() => { setEditing(null); if (!box.text.trim()) remove() }} />
      : <div className="md" onClick={() => !locked && setEditing(box.id)} dangerouslySetInnerHTML={{ __html: renderMarkdown(box.text) }} />}
    {editing && !locked && <span className="tb-size" onPointerDown={e => drag(e, 'w')} />}
  </div>
}

export default function DocEditor({ note, update, openTitle }) {
  const ed = useRef(null), sheet = useRef(null), inner = useRef(null), fileInput = useRef(null), camInput = useRef(null)
  const [mode, setMode] = useState(() => { const d = nextPage.draw || (note.type === 'ink' && !note.body); nextPage.draw = false; return d ? 'draw' : 'type' })
  const t = useInkTools(), { tool, setTool, color, setColor, size, setSize } = t
  const fileUrls = useFileUrls(note.id)
  const strokes = note.ink?.strokes || [], boxes = note.boxes || [], paper = note.ink?.paper || (note.type === 'ink' ? 'lines' : 'plain')

  /* ---------- page geometry: once there is ink, the page keeps its width and is scaled to fit other screens,
     so drawings always stay on the words they belong to ---------- */
  const [avail, setAvail] = useState(0), [h, setH] = useState(0)
  useLayoutEffect(() => {
    const m = () => { setAvail(sheet.current.clientWidth); setH(inner.current.offsetHeight) }
    m(); const ro = new ResizeObserver(m); ro.observe(sheet.current); ro.observe(inner.current); return () => ro.disconnect()
  }, [])
  const fixed = (strokes.length || boxes.length) && (note.ink?.w || (note.type === 'ink' ? 1000 : 0))
  const W = fixed || avail || 800, k = avail ? Math.min(avail / W, 1.35) : 1
  const bottom = Math.max(0, ...strokes.map(s => s.pts.reduce((m, p) => Math.max(m, p[1]), 0)), ...boxes.map(b => b.y + 60))

  /* ---------- one history for ink and text boxes ---------- */
  const past = useRef([]), future = useRef([]), now = useRef({}); now.current = { strokes, boxes }
  const apply = (s, b, body) => update(n => ({ ...(body === undefined ? {} : { body }), ink: { ...n.ink, strokes: s, paper: n.ink?.paper || paper, w: n.ink?.w || Math.round(W) }, boxes: b }))
  const snap = withBody => (withBody ? { ...now.current, body: note.body || '' } : now.current)                 // the typed text is remembered only when the eraser changed it
  const commit = (s = now.current.strokes, b = now.current.boxes, body) => { past.current.push(snap(body !== undefined)); if (past.current.length > 60) past.current.shift(); future.current = []; now.current = { strokes: s, boxes: b }; apply(s, b, body) }
  const travel = (from, to) => { if (!from.current.length) return; const p = from.current.pop(); to.current.push(snap(p.body !== undefined)); now.current = { strokes: p.strokes, boxes: p.boxes }; apply(p.strokes, p.boxes, p.body); setPicked(null) }
  const changeBox = (id, p) => { const b = now.current.boxes.map(x => (x.id === id ? { ...x, ...p } : x)); now.current = { ...now.current, boxes: b }; apply(now.current.strokes, b) }
  const removeBox = id => { setEditing(null); if (now.current.boxes.some(b => b.id === id)) commit(undefined, now.current.boxes.filter(b => b.id !== id)) }
  const [editing, setEditing] = useState(null)

  /* ---------- eraser on typed text and boxes ---------- */
  const rub = useRef(null), [wiped, setWiped] = useState([])
  const onErase = p => {
    if (!p) { rub.current = t.eraser.kinds.text ? { all: eraserTargets(inner.current, t.eraser.whole), hit: new Set() } : null; return }
    const g = rub.current; if (!g) return
    const n = g.hit.size; touched(g.all, p.clientX, p.clientY, t.eraser.size / 2).forEach(x => g.hit.add(x)); if (g.hit.size === n) return
    const r = inner.current.getBoundingClientRect(); setWiped([...g.hit].flatMap(x => x.rects.map(q => ({ left: (q.left - r.left) / k, top: (q.top - r.top) / k, width: q.width / k, height: q.height / k }))))
  }
  const onEraseEnd = s => {
    const hit = [...(rub.current?.hit || [])]; rub.current = null; setWiped([])
    const old = note.body || '', out = hit.length ? rubOut(hit, old, now.current.boxes, (node, o) => ed.current.posAt(node, o)) : { body: old, boxes: now.current.boxes }
    if (s !== now.current.strokes || hit.length) commit(s, out.boxes, out.body === old ? undefined : out.body)
  }

  /* ---------- handwriting -> text, in place ---------- */
  const { status, queue, convert } = useWriting({
    done(text, written, math) {
      const ink = written.filter(s => now.current.strokes.includes(s)); if (!ink.length) return    // erased or undone while it was being read
      const bb = strokesBBox(ink), rows = text.split('\n').length, sz = math ? 24 : Math.round(Math.min(44, Math.max(17, (bb.y1 - bb.y0) / rows * .72)))
      const box = { id: uid(), x: Math.max(0, bb.x0 - 4), y: Math.max(0, bb.y0 - 6), w: Math.min(W - bb.x0, Math.max(130, (bb.x1 - bb.x0) * 1.25 + 24)), size: sz, color: ink[0].color, text: math ? `$$${toLatex(text)}$$` : text }
      commit(now.current.strokes.filter(s => !ink.includes(s)), [...now.current.boxes, box]); setPicked(null)
    }
  })

  /* ---------- lasso ---------- */
  const [loop, setLoop] = useState(null), [picked, setPicked] = useState(null)
  const point = e => { const r = inner.current.getBoundingClientRect(); return [(e.clientX - r.left) / k, (e.clientY - r.top) / k] }
  const inside = (poly, x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [p, q] = poly[j]; if ((b > y) !== (q > y) && x < (p - a) * (y - b) / (q - b) + a) c = !c } return c }
  const bounds = p => { const bb = strokesBBox(p.strokes) || { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }; for (const b of p.boxes) { bb.x0 = Math.min(bb.x0, b.x); bb.y0 = Math.min(bb.y0, b.y); bb.x1 = Math.max(bb.x1, b.x + b.w); bb.y1 = Math.max(bb.y1, b.y + b.size * 1.6 * Math.max(1, b.text.split('\n').length)) } return bb }
  const lasso = {
    onPointerDown(e) { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setPicked(null); setLoop([point(e)]) },
    onPointerMove(e) { if (loop) { const p = point(e); setLoop(l => l && [...l, p]) } },
    onPointerUp() {
      if (!loop) return
      const hit = loop.length > 5 && { strokes: strokes.filter(s => s.pts.filter(p => inside(loop, p[0], p[1])).length > s.pts.length * .6), boxes: boxes.filter(b => inside(loop, b.x + Math.min(b.w, 60) / 2, b.y + b.size * .7)) }
      setLoop(null); setPicked(hit && hit.strokes.length + hit.boxes.length ? hit : null)
    }
  }
  const dragPicked = e => {
    if (e.target.closest('button')) return
    e.preventDefault(); e.stopPropagation()
    const [x0, y0] = point(e), from = picked, base = now.current; past.current.push(base); future.current = []
    const move = ev => {
      const [x, y] = point(ev), dx = x - x0, dy = y - y0
      const s = from.strokes.map(q => ({ ...q, pts: q.pts.map(p => [p[0] + dx, p[1] + dy, p[2]]) })), b = from.boxes.map(q => ({ ...q, x: q.x + dx, y: q.y + dy }))
      now.current = { strokes: base.strokes.map(q => { const i = from.strokes.indexOf(q); return i < 0 ? q : s[i] }), boxes: base.boxes.map(q => { const i = from.boxes.indexOf(q); return i < 0 ? q : b[i] }) }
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
  const attach = async (blob, name) => { try { const f = await addFile(note.id, blob, name), md = `![[file:${f.id}|${mdText(f.name)}]]`; if (here.current) block(md); else patchNote(note.id, { body: (getNote(note.id)?.body || '') + '\n' + md }); return f } catch (e) { alert(e.message); return null } }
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

  const typing = [
    [Heading1, () => line('# '), 'Heading'], [Heading2, () => line('## '), 'Subheading'], [Bold, () => insert('**', '**', 'bold'), 'Bold'], [Italic, () => insert('*', '*', 'italic'), 'Italic'],
    [List, () => line('- '), 'List'], [ListChecks, () => line('- [ ] '), 'Checklist'], [Table, () => block('| Column | Column |\n|---|---|\n|  |  |'), 'Table'],
    [Code, () => insert('`', '`', 'code'), 'Code'], [Sigma, () => insert('$', '$', 'x^2'), 'Math'], [Link2, () => insert('[[', ']]', 'Note title'), 'Link note'],
    [Image, () => fileInput.current.click(), 'Attach image/file/video'], [Camera, () => camInput.current.click(), 'Scan document (OCR)'], [Video, () => block('https://www.youtube.com/watch?v='), 'Embed video']]
  const pens = [[Pen, 'pen', 'Pen'], [WandSparkles, 'write', 'Magic pen: your handwriting becomes text'], [Highlighter, 'highlighter', 'Highlighter'], [Shapes, 'shape', 'Shapes'], [Eraser, 'eraser', 'Eraser'], [Lasso, 'lasso', 'Lasso: circle something to convert, move or delete it'], [TextCursorInput, 'box', 'Text anywhere']]
  const draw = mode === 'draw'

  return (
    <div className="doc-editor">
      <div className="tool-dock"><div className="toolbar">
        <span className="seg">{[['type', Type, 'Type'], ['draw', PenLine, 'Draw'], ['read', Eye, 'Read']].map(([m, I, label]) => <button key={m} className={mode === m ? 'on' : ''} onClick={() => { setMode(m); setPicked(null); setEditing(null) }}><I size={17} /><b>{label}</b></button>)}</span>
        <span className="sep" />
        {draw ? <>
          {pens.map(([I, id, title]) => <button key={id} className={tool === id ? 'on' : ''} onClick={() => { setTool(id); setPicked(null) }} title={title}><I size={18} /></button>)}
          <span className="sep" />
          <ColorBox color={color} setColor={setColor} />
          <select value={size} onChange={e => setSize(+e.target.value)} title="Pen size">{[2, 3, 4, 6, 9, 14, 20].map(s => <option key={s} value={s}>{s}px</option>)}</select>
          <span className="sep" />
          <button onClick={() => travel(past, future)} title="Undo"><Undo2 size={18} /></button>
          <button onClick={() => travel(future, past)} title="Redo"><Redo2 size={18} /></button>
          <select value={paper} onChange={e => update(n => ({ ink: { strokes: [], ...n.ink, paper: e.target.value } }))} title="Paper">{PAPERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          {strokes.length > 0 && <button onClick={exportSvg} title="Save the drawing as an image (SVG)"><FileDown size={18} /></button>}
        </> : <>
          {typing.map(([I, fn, title]) => <button key={title} onClick={fn} title={title}><I size={18} /></button>)}
          {recorder.recording ? <button className="rec" onClick={recorder.stop}><Square size={16} /> {recorder.secs}s</button> : <button onClick={recorder.start} title="Record audio"><Mic size={18} /></button>}
          {dict.supported && <button className={dict.on ? 'on' : ''} onClick={dict.on ? dict.stop : dict.start} title="Dictate"><AudioLines size={18} /></button>}
        </>}
      </div>
      {draw && <ToolOptions {...t} withText />}</div>
      <input ref={fileInput} type="file" multiple hidden onChange={e => { onFiles([...e.target.files]); e.target.value = '' }} />
      <input ref={camInput} type="file" accept="image/*" capture="environment" hidden onChange={e => { e.target.files[0] && onScan(e.target.files[0]); e.target.value = '' }} />

      <div className="page" ref={sheet} style={{ height: h * k || undefined }}>
        <div ref={inner} className={`page-in ${paper}-bg${draw ? ' drawing' : ''}`} style={{ width: W, minHeight: Math.max(620 / k, bottom + 320), transform: k === 1 ? undefined : `scale(${k})` }}>
          {mode !== 'read' ? <LiveEditor ref={ed} value={note.body || ''} files={fileUrls} placeholder={draw ? '' : quote()}
            onChange={body => update({ body })} onDropFiles={onFiles} onPasteFiles={onFiles} onDropLink={(url, x) => insert(`[${mdText(x && x !== url ? x : url).slice(0, 200)}](${url})`)} />
            : <Preview body={note.body} fileUrls={fileUrls} onWiki={openTitle} onToggleTask={i => update({ body: toggleMdTask(note.body, i) })} />}
          {boxes.map(b => <TextBox key={b.id} box={b} scale={k} editing={editing === b.id} setEditing={setEditing} locked={mode === 'read'} change={p => changeBox(b.id, p)} remove={() => removeBox(b.id)} />)}
          <InkLayer className="page-ink" strokes={strokes} commit={s => { const add = tool === 'write' && s.length > strokes.length; commit(s); if (add) queue(s[s.length - 1]) }} tool={tool === 'write' ? 'pen' : tool} color={color} size={size}
            width={W} height={Math.max(h, 10)} toPoint={point} enabled={draw && ['pen', 'write', 'highlighter', 'shape', 'eraser'].includes(tool)} eraser={t.eraser} shape={t.shape} onErase={onErase} onEraseEnd={onEraseEnd} style={{ pointerEvents: draw && !['lasso', 'box'].includes(tool) ? 'auto' : 'none' }} />
          {wiped.map((s, i) => <i key={i} className="wiped" style={s} />)}
          {draw && tool === 'box' && <div className="page-catch" onClick={e => { const [x, y] = point(e), id = uid(); commit(undefined, [...now.current.boxes, { id, x, y: Math.max(0, y - 14), w: Math.min(260, W - x), size: 20, color, text: '' }]); setEditing(id); setMode('type') }} />}
          {draw && tool === 'lasso' && <svg className="page-catch" width={W} height={h} {...lasso}>{loop && <path className="loop" d={'M' + loop.map(p => p.join(' ')).join('L')} />}</svg>}
          {picked && <div className="picked" style={{ left: bb.x0 - 10, top: bb.y0 - 10, width: bb.x1 - bb.x0 + 20, height: bb.y1 - bb.y0 + 20 }} onPointerDown={dragPicked}>
            <span className="pick-bar" style={{ transform: `scale(${1 / k})` }}>
              {picked.strokes.some(s => s.tool === 'pen') && <><button onClick={() => convert(picked.strokes.filter(s => s.tool === 'pen'))}><Type size={16} /> To text</button><button onClick={() => convert(picked.strokes.filter(s => s.tool === 'pen'), true)}><Sigma size={16} /> To math</button></>}
              {picked.strokes.some(s => s.tool !== 'shape') && <button onClick={() => { commit(strokes.map(s => { const pts = picked.strokes.includes(s) && s.tool !== 'shape' && nearestShape(s.pts); return pts ? { pts, color: s.color, size: s.size, tool: 'shape' } : s })); setPicked(null) }}><Shapes size={16} /> To shape</button>}
              <button title="Delete" onClick={() => { commit(strokes.filter(s => !picked.strokes.includes(s)), boxes.filter(b => !picked.boxes.includes(b))); setPicked(null) }}><Trash2 size={16} /></button>
            </span></div>}
          {status && <div className={'write-status' + (status.bad ? ' bad' : '')} style={{ left: status.x, top: status.y, transform: `scale(${1 / k})` }}>{status.text}</div>}
        </div>
      </div>
    </div>)
}
