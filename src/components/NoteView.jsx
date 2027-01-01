import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Star, StarOff, Share2, Trash2, Download, Globe, CalendarDays, ArchiveRestore, SlidersHorizontal, Sun, Moon } from 'lucide-react'
import { createPortal } from 'react-dom'
import { patchNote, dayOf, getNote, saveNote, deleteNote, trashNote, restoreNote } from '../lib/db'
import { backlinks } from '../lib/text'
import { tap } from '../lib/tap'
import { cleanTag, cleanTitle } from '../lib/safe'
import { strokesToSvg } from './Ink'
import { publishHtml } from '../lib/markdown'
import { PaperDecor } from './Decor'
import DocEditor from './DocEditor'
import CanvasBoard from './CanvasBoard'
import Kanban from './Kanban'
import TableNote from './TableNote'
import PdfNote from './PdfNote'
import { toast } from '../lib/toast'

function TagEditor({ tags, onChange }) {
  const [v, setV] = useState('')
  const add = () => { const t = cleanTag(v); if (t && !tags.includes(t)) onChange([...tags, t]); setV('') }
  return <div className="tags-edit">
    {tags.map(t => <span key={t} className="tag" title="Remove tag" {...tap(() => onChange(tags.filter(x => x !== t)))}>#{t} x</span>)}
    <input aria-label="Add a tag" value={v} placeholder="+ tag" onChange={e => setV(e.target.value)} onKeyDown={e => (e.key === 'Enter' || e.key === ',') && (e.preventDefault(), add())} onBlur={add} />
  </div>
}

const safeName = s => (s || 'note').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 80)
function download(name, blob) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = safeName(name); a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

function asMarkdown(n) {
  if (n.type === 'kanban') return n.kanban.columns.map(c => `## ${c.title}\n` + c.cards.map(k => `- [${k.done ? 'x' : ' '}] ${k.text}`).join('\n')).join('\n\n')
  if (n.type === 'table') {
    const cols = n.table.columns
    return `| ${cols.map(c => c.name).join(' | ')} |\n|${cols.map(() => '---').join('|')}|\n` +
      n.table.rows.map(r => `| ${cols.map(c => r.cells?.[c.id] ?? '').join(' | ')} |`).join('\n')
  }
  if (n.type === 'canvas') return n.board.items.map(i => '- ' + (i.text || i.title || i.url || '')).join('\n')
  return [n.body || '', ...[...(n.boxes || [])].sort((a, b) => a.y - b.y).map(b => b.text)].filter(Boolean).join('\n\n') || n.ocrText || ''             // a page of only handwriting shares what was read from it
}

export default function NoteView({ mode, setMode, id, notes, notebooks, theme, close, openTitle, open }) {
  const [note, setNote] = useState(() => getNote(id)), [info, setInfo] = useState(false)
  const timer = useRef(), latest = useRef(note)
  useEffect(() => {
    const now = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; latest.current && saveNote(latest.current, latest.current.updated) } }
    addEventListener('inkwell-flush', now) // fired right before the app locks
    return () => { removeEventListener('inkwell-flush', now); now() }
  }, [])
  useEffect(() => {                                                       // changed elsewhere (another window, or a title read from handwriting): show it, unless an edit here is waiting to be saved
    const n = getNote(id); if (n && !timer.current && n.updated > (latest.current?.updated || 0)) { latest.current = n; setNote(n) }
  }, [notes, id])
  const here = useRef(true); useEffect(() => { here.current = true; return () => { here.current = false } }, [])
  const edit = p => setNote(n => {
    const next = { ...n, ...(typeof p === 'function' ? p(n) : p) }
    if (!next.board || ['items', 'strokes', 'edges'].some(k => next.board[k] !== n.board[k]) || next.board === n.board) next.updated = Date.now()      // moving around a board is not a change
    latest.current = next
    clearTimeout(timer.current)
    timer.current = setTimeout(() => { saveNote(latest.current, latest.current.updated); timer.current = null }, 400)
    return next
  })
  const update = p => { const n = here.current || getNote(id); if (n) here.current ? edit(p) : patchNote(id, typeof p === 'function' ? p(n) : p) }      // Undo can be tapped after the note was closed
  const bl = useMemo(() => note ? backlinks(note, notes) : [], [note?.title, notes]) // eslint-disable-line -- reads every note, so not on every pen stroke
  const gone = !note; useEffect(() => { if (gone) close() }, [gone]) // eslint-disable-line -- deleted in another window: go back instead of showing an empty page
  if (gone) return null
  const md = asMarkdown(note), date = note.date || dayOf(new Date(note.updated))
  const share = async () => {
    const text = `# ${note.title}\n\n${md}`
    try {
      if (navigator.canShare?.({ files: [new File([text], 'n.md')] })) await navigator.share({ title: note.title, files: [new File([text], safeName(note.title) + '.md', { type: 'text/markdown' })] })
      else if (navigator.share) await navigator.share({ title: note.title, text })
      else { await navigator.clipboard.writeText(text); toast('Copied') }
    } catch (e) { /* cancelled */ }
  }
  const publish = () => download(note.title + '.html', new Blob([publishHtml(note.title, md, strokesToSvg(note.ink?.strokes || note.board?.strokes || []))], { type: 'text/html' }))
  const Editor = { doc: DocEditor, ink: DocEditor, canvas: CanvasBoard, kanban: Kanban, table: TableNote, pdf: PdfNote }[note.type] || DocEditor
  const wide = ['kanban', 'table'].includes(note.type), full = Editor === DocEditor || Editor === CanvasBoard
  const head = <>
        <div className="note-head">
          <button className="icon" onClick={close} title="Back"><ArrowLeft /></button>
          <input className="title" aria-label="Note title" value={note.title} maxLength={300} onChange={e => update({ title: cleanTitle(e.target.value) })} />
          {full && <button className="note-day" onClick={() => setInfo(!info)} title="Date">{new Date(date + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</button>}
          <div className="note-actions">
            {full && <button className="icon" onClick={() => setMode(mode === 'dark' ? 'light' : 'dark')} title={mode === 'dark' ? 'Light mode' : 'Dark mode'}>{mode === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>}
            {full && <button className={'icon' + (info ? ' on' : '')} aria-expanded={info} onClick={() => setInfo(!info)} title="Folder, date and tags"><SlidersHorizontal size={18} /></button>}
            <button className="icon" onClick={() => update({ pinned: note.pinned ? 0 : 1 })} title="Pin / star">{note.pinned ? <StarOff size={18} /> : <Star size={18} />}</button>
            <button className="icon" onClick={share} title="Share"><Share2 size={18} /></button>
            <button className="icon" onClick={() => download(note.title + '.md', new Blob([`# ${note.title}\n\n${md}`], { type: 'text/markdown' }))} title="Export Markdown"><Download size={18} /></button>
            <button className="icon" onClick={publish} title="Publish as web page"><Globe size={18} /></button>
            <button className="icon" onClick={async () => {
              clearTimeout(timer.current); timer.current = null
              if (note.trashed) { if (!confirm('Delete forever? This cannot be undone.')) return; latest.current = null; await deleteNote(note.id) }
              else { await saveNote(latest.current); latest.current = null; await trashNote(note.id); toast('Moved to trash', () => restoreNote(note.id)) }
              close()
            }} title={note.trashed ? 'Delete forever' : 'Move to trash'}><Trash2 size={18} /></button>
          </div>
        </div>
        {!!note.trashed && <div className="trash-banner">This note is in the trash.
          <button className="btn" onClick={async () => { await restoreNote(note.id); update({ trashed: 0 }) }}><ArchiveRestore size={16} /> Restore</button></div>}
        {(info || !full) && <>
        <div className="note-meta">
          <select aria-label="Folder" value={note.notebookId || ''} onChange={e => update({ notebookId: e.target.value || null })}>
            <option value="">No folder</option>
            {notebooks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <label className="date" title="Follows the last day you changed this note. Pick a day to fix it, clear it to make it automatic again."><CalendarDays size={14} /><input type="date" aria-label="Date" value={date} onChange={e => update({ date: e.target.value || null })} />{!note.date && <small>auto</small>}</label>
          <TagEditor tags={note.tags || []} onChange={tags => update({ tags })} />
        </div>
        {full && bl.length > 0 && <div className="backlinks">
          <b>Linked from</b>{bl.map(b => <a key={b.id} {...tap(() => open(b.id))}>{b.title}</a>)}
        </div>}
        </>}
      </>
  if (full) return createPortal(<div className="cv-note"><Editor note={note} update={update} openTitle={openTitle} head={head} close={close} /></div>, document.querySelector('.app') || document.body)
  return (
    <div className={'note-view' + (wide ? ' wide' : '')}>
      <div className={'paper sheet t-' + note.type}>
        {!wide && <PaperDecor theme={theme} />}
        {head}
        <Editor note={note} update={update} openTitle={openTitle} />
        {bl.length > 0 && <div className="backlinks">
          <b>Linked from</b>{bl.map(b => <a key={b.id} {...tap(() => open(b.id))}>{b.title}</a>)}
        </div>}
      </div>
    </div>)
}
