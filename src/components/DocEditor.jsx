import React, { useRef, useState } from 'react'
import { Bold, Italic, Heading1, Heading2, List, ListChecks, Table, Code, Sigma, Link2, Image, Mic, Square,
  AudioLines, PenLine, Brush, Video, Eye, Pencil, Type, Camera } from 'lucide-react'
import { renderMarkdown } from '../lib/markdown'
import { addFile, updateFileMeta } from '../lib/db'
import { safeUrl } from '../lib/safe'
import { toggleMdTask } from '../lib/text'
import { recognizeStrokes, toLatex, ocrImage } from '../lib/ocr'
import { loader } from '../lib/loader'
import { useFileUrls, useRecorder, useDictation } from './Media'
import { InkLayer, InkToolbar, useInkTools, useStrokeHistory, strokesToSvg } from './Ink'
import LiveEditor from './LiveEditor'

export function Preview({ body, fileUrls, onToggleTask, onWiki, className }) {
  const html = renderMarkdown(body, fileUrls)
  const click = e => {
    const w = e.target.closest('[data-wiki]')
    if (w) { e.preventDefault(); onWiki?.(w.dataset.wiki); return }
    if (e.target.dataset.task !== undefined) onToggleTask?.(+e.target.dataset.task)
    const a = e.target.closest('a[href]')
    if (a && !a.hasAttribute('download')) {
      e.preventDefault()
      const url = safeUrl(a.getAttribute('href'))
      if (url) window.open(url, '_blank', 'noopener,noreferrer')
    }
  }
  return <div className={'md ' + (className || '')} onClick={click} dangerouslySetInnerHTML={{ __html: html }} />
}

function HandwritePad({ onInsert, onClose }) {
  const t = useInkTools()
  const [strokes, setStrokes] = useState([])
  const [busy, setBusy] = useState('')
  const h = useStrokeHistory(strokes, setStrokes)
  const convert = async math => {
    try {
      const txt = await loader.run('Reading your handwriting', () => recognizeStrokes(strokes, p => loader.label(p < 100 ? `Getting the handwriting reader ${p}%` : 'Reading your handwriting')))
      if (!txt) { setBusy('Could not read that - try writing larger/clearer.'); return }
      onInsert(math ? `\n$$ ${toLatex(txt)} $$\n` : txt + ' ')
      setStrokes([]); setBusy('')
    } catch (e) { setBusy('Recognition failed: ' + e.message) }
  }
  return (
    <div className="hw-pad">
      <InkToolbar {...t} onUndo={h.undo} onRedo={h.redo} onClear={() => h.commit([])}>
        <span className="sep" />
        <button className="txt" onClick={() => convert(false)}><Type size={16} /> To text</button>
        <button className="txt" onClick={() => convert(true)}><Sigma size={16} /> To math</button>
        <button className="txt" onClick={onClose}>Close</button>
      </InkToolbar>
      <InkLayer strokes={strokes} commit={h.commit} tool={t.tool} color={t.color} size={t.size}
        width={1000} height={220} className="hw-surface" />
      {busy && <div className="hint">{busy}</div>}
    </div>)
}

function SketchModal({ onSave, onClose }) {
  const t = useInkTools()
  const [strokes, setStrokes] = useState([])
  const h = useStrokeHistory(strokes, setStrokes)
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal paper sketch-modal" onClick={e => e.stopPropagation()}>
        <InkToolbar {...t} onUndo={h.undo} onRedo={h.redo} onClear={() => h.commit([])}>
          <span className="sep" />
          <button className="txt primary" onClick={() => onSave(strokes)}>Insert sketch</button>
          <button className="txt" onClick={onClose}>Cancel</button>
        </InkToolbar>
        <InkLayer strokes={strokes} commit={h.commit} tool={t.tool} color={t.color} size={t.size}
          width={1000} height={620} className="sketch-surface grid-bg" />
      </div>
    </div>)
}

const mdText = s => s.replace(/[[\]()<>`]/g, '')

export default function DocEditor({ note, update, openTitle }) {
  const ed = useRef(null)
  const [mode, setMode] = useState('edit')
  const [pad, setPad] = useState(false)
  const [sketch, setSketch] = useState(false)
  const fileUrls = useFileUrls(note.id)
  const fileInput = useRef(null), camInput = useRef(null)

  // all text changes go through the editor, so undo/redo and the cursor stay right
  const ready = () => { if (mode === 'preview') setMode('edit'); return ed.current }
  const insert = (before, after = '', placeholder = '') => {
    const e = ready(); if (!e) { update(n => ({ body: (n.body || '') + before + placeholder + after })); return }
    if (after || placeholder) e.wrap(before, after, placeholder); else e.insert(before)
  }
  const block = text => { const e = ready(); if (e) e.insertBlock(text.replace(/^\n+|\n+$/g, '')); else update(n => ({ body: (n.body || '') + '\n' + text })) }
  const line = prefix => { const e = ready(); if (e) e.line(prefix); else update(n => ({ body: (n.body || '') + '\n' + prefix })) }

  const attach = async (blob, name) => {
    try {
      const f = await addFile(note.id, blob, name)
      block(`![[file:${f.id}|${mdText(f.name)}]]`)
      return f
    } catch (e) { alert(e.message); return null }
  }
  const onFiles = async files => { for (const f of files) await attach(f, f.name) }
  const onScan = file => loader.run('Scanning your page', async () => {
    const f = await attach(file, file.name)
    if (!f) return
    const text = await ocrImage(file).catch(() => '')
    await updateFileMeta(f.id, { text })
    update(n => ({ body: (n.body || '') + `\n\n**Scanned text:**\n${text}\n`, ocrText: (n.ocrText || '') + '\n' + text }))
  })
  const recorder = useRecorder(blob => attach(blob, 'Recording ' + new Date().toLocaleTimeString()))
  const dict = useDictation(t => insert(t))

  const onDropLink = (url, txt) => insert(`[${mdText(txt && txt !== url ? txt : url).slice(0, 200)}](${url})`)

  const tb = [
    [Heading1, () => line('# '), 'Heading'], [Heading2, () => line('## '), 'Subheading'],
    [Bold, () => insert('**', '**', 'bold'), 'Bold'], [Italic, () => insert('*', '*', 'italic'), 'Italic'],
    [List, () => line('- '), 'List'], [ListChecks, () => line('- [ ] '), 'Checklist'],
    [Table, () => block('| Column | Column |\n|---|---|\n|  |  |'), 'Table'],
    [Code, () => insert('`', '`', 'code'), 'Code'], [Sigma, () => insert('$', '$', 'x^2'), 'Math'],
    [Link2, () => insert('[[', ']]', 'Note title'), 'Link note'],
    [Image, () => fileInput.current.click(), 'Attach image/file/video'],
    [Camera, () => camInput.current.click(), 'Scan document (OCR)'],
    [Video, () => block('https://www.youtube.com/watch?v='), 'Embed video'],
    [PenLine, () => setPad(p => !p), 'Handwrite -> text'], [Brush, () => setSketch(true), 'Insert sketch']
  ]

  return (
    <div className="doc-editor">
      <div className="toolbar">
        {tb.map(([I, fn, title], i) => <button key={i} onClick={fn} title={title}><I size={18} /></button>)}
        <span className="sep" />
        {recorder.recording
          ? <button className="rec" onClick={recorder.stop}><Square size={16} /> {recorder.secs}s</button>
          : <button onClick={recorder.start} title="Record audio"><Mic size={18} /></button>}
        {dict.supported && <button className={dict.on ? 'on' : ''} onClick={dict.on ? dict.stop : dict.start} title="Dictate"><AudioLines size={18} /></button>}
        <span className="grow" />
        <button className={mode === 'edit' ? 'on' : ''} onClick={() => setMode('edit')} title="Edit"><Pencil size={18} /></button>
        <button className={mode === 'preview' ? 'on' : ''} onClick={() => setMode('preview')} title="Read"><Eye size={18} /></button>
      </div>
      <input ref={fileInput} type="file" multiple hidden onChange={e => { onFiles([...e.target.files]); e.target.value = '' }} />
      <input ref={camInput} type="file" accept="image/*" capture="environment" hidden onChange={e => { e.target.files[0] && onScan(e.target.files[0]); e.target.value = '' }} />
      {pad && <HandwritePad onInsert={t => (t.startsWith('\n$$') ? block(t) : insert(t))} onClose={() => setPad(false)} />}
      <div className={'doc-body mode-' + mode}>
        {mode !== 'preview' && <LiveEditor ref={ed} value={note.body || ''} files={fileUrls}
          placeholder="Start writing... type # for a heading, - for a list, [] for a checkbox"
          onChange={body => update({ body })} onDropFiles={fs => onFiles(fs)} onPasteFiles={fs => onFiles(fs)} onDropLink={onDropLink} />}
        {mode !== 'edit' && <Preview body={note.body} fileUrls={fileUrls} onWiki={openTitle}
          onToggleTask={i => update({ body: toggleMdTask(note.body, i) })} />}
      </div>
      {sketch && <SketchModal onClose={() => setSketch(false)} onSave={async strokes => {
        setSketch(false)
        const svg = strokesToSvg(strokes)
        if (svg) await attach(new Blob([svg], { type: 'image/svg+xml' }), 'sketch.svg')
      }} />}
    </div>)
}