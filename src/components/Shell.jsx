import React, { useEffect, useState } from 'react'
import { BookOpen, Library, Tags, Star, Clock, ListChecks, CalendarDays, Waypoints, Settings, Trash2,
  FolderPlus, Search, Plus, Menu, ChevronRight, ChevronDown, Pencil, X, Sun, Moon, User, Lock,
  FileText, PenTool, Shapes, Kanban as KIcon, Table2, FileType2, ScanLine, Waves, Leaf, Feather, CheckSquare, Check, ArchiveRestore, Tag, Zap } from 'lucide-react'
import { addNotebook, updateNotebook, deleteNotebook, patchNote, trashNote, restoreNote, deleteNote } from '../lib/db'
import { THEMES, tagColor } from '../lib/themes'
import { TEMPLATES } from '../lib/templates'
import { Stars, Pines, Gingham, Bow, CardDecor, SidebarDecor, Thumb, EmptyBook } from './Decor'
import { noteText, plain } from '../lib/text'
import { cleanTag } from '../lib/safe'
import { tap } from '../lib/tap'
import { quote } from '../lib/quotes'
import Modal from './Modal'
import InstallButton from './InstallButton'
import { toast } from '../lib/toast'

export const TYPE_ICON = { doc: FileText, ink: PenTool, canvas: Shapes, kanban: KIcon, table: Table2, pdf: FileType2, scan: ScanLine }

export const preview = n => n.type === 'doc' || n.type === 'ink'
  ? plain([n.body || '', ...(n.boxes || []).map(b => b.text)].join('\n').replace(/\s*@\d{4}-\d{2}-\d{2}/g, '')).replace(/[|$]|^-{3,}$/gm, ' ').replace(/\s+/g, ' ').trim().slice(0, 140)
  : noteText(n).split('\n').slice(1).join(' ').replace(/\s+/g, ' ').trim().slice(0, 120)

function Logo({ theme }) {
  const I = theme === 'ocean' ? Waves : theme === 'cottage' ? Leaf : Feather
  return <span className="logo"><I size={28} /><b>Inkwell Notes</b></span>
}

export function Header({ theme, onNew, q, setQ, onSearch, mode, setMode, userName, onLock }) {
  const T = THEMES[theme]
  return (
    <header className="app-header">
      {theme === 'library' && <Stars />}
      {theme === 'autumn' && <Pines />}
      {theme === 'girl' && <Gingham />}
      {T.split && <Logo theme={theme} />}
      {!T.split && <h1 className="brand">{T.title[0]}<br /><span>{T.title[1]}</span></h1>}
      {!T.split && <button className="new-btn" onClick={onNew}>{theme === 'library' ? <Feather size={20} /> : theme === 'girl' ? <Bow size={24} /> : <Plus size={20} />}<span>{T.newLabel}</span></button>}
      {T.split && <label className="search wide"><Search size={20} /><input aria-label="Search notes" placeholder="Search notes..." value={q} maxLength={200} onChange={e => setQ(e.target.value)} onFocus={onSearch} /></label>}
      <span className="grow" />
      {!T.split && <label className="search">
        <input aria-label="Search notes" placeholder="Search" value={q} maxLength={200} onChange={e => setQ(e.target.value)} onFocus={onSearch} />
        <Search size={18} />
      </label>}
      <button className={'mode-toggle ' + mode} onClick={() => setMode(mode === 'dark' ? 'light' : 'dark')} title="Light / dark">
        <span className="sun"><Sun size={17} /></span><span className="moon"><Moon size={17} /></span>
      </button>
      <InstallButton />
      <button className="lock-btn" onClick={onLock} title="Lock now" aria-label="Lock now"><Lock size={19} /></button>
      <span className="avatar">{userName ? userName.trim()[0].toUpperCase() : <User size={18} />}</span>
    </header>)
}

function NotebookTree({ notebooks, parent = null, filter, setFilter, depth = 0 }) {
  const [open, setOpen] = useState({})
  const kids = notebooks.filter(b => (b.parentId || null) === parent)
  return kids.map(b => {
    const has = notebooks.some(x => x.parentId === b.id)
    return <div key={b.id}>
      <div className={'nb' + (filter.kind === 'notebook' && filter.value === b.id ? ' on' : '')} style={{ paddingLeft: 12 + depth * 14 }}>
        <button className="tw" aria-label={(open[b.id] ? 'Close ' : 'Open ') + b.name} disabled={!has} onClick={() => setOpen(o => ({ ...o, [b.id]: !o[b.id] }))}>{has ? (open[b.id] ? <ChevronDown size={14} /> : <ChevronRight size={14} />) : <i style={{ width: 14, display: 'inline-block' }} />}</button>
        <span className="nb-name" {...tap(() => setFilter({ kind: 'notebook', value: b.id }))}>{b.name}</span>
        <span className="nb-act">
          <button title="Sub-folder" onClick={() => { const name = prompt('Sub-folder name'); if (name) { addNotebook(name, b.id); setOpen(o => ({ ...o, [b.id]: true })) } }}><FolderPlus size={13} /></button>
          <button title="Rename" onClick={() => { const name = prompt('Rename', b.name); if (name) updateNotebook(b.id, { name }) }}><Pencil size={13} /></button>
          <button title="Delete" onClick={() => { if (confirm(`Delete "${b.name}"? Notes inside are kept.`)) deleteNotebook(b.id) }}><Trash2 size={13} /></button>
        </span>
      </div>
      {open[b.id] && <NotebookTree notebooks={notebooks} parent={b.id} filter={filter} setFilter={setFilter} depth={depth + 1} />}
    </div>
  })
}

/* The bottom bar. Menu makes the bar itself grow into everything else; while a note is open it shrinks to one button. */
export function BottomBar({ theme, mode, view, setView, filter, setFilter, notebooks, tagCounts, counts, open, setOpen, onNew, onQuick, mini }) {
  const T = THEMES[theme].nav, home = view === 'home'
  const go = (v, f) => { setView(v); if (f) setFilter(f); setOpen(false) }
  useEffect(() => {
    if (!open) return
    const esc = e => { if (e.key === 'Escape') setOpen(false) }
    addEventListener('keydown', esc); return () => removeEventListener('keydown', esc)
  }, [open]) // eslint-disable-line
  const item = (I, label, on, onClick, count) => (
    <button className={'nav-item' + (on ? ' on' : '')} aria-current={on ? 'page' : undefined} onClick={onClick}>
      <I size={21} /><b>{label}</b>{count > 0 && <i className="count-badge">{count}</i>}
    </button>)
  const place = (I, kind, name, count) => item(I, T[name || kind][0], home && filter.kind === kind, () => go('home', { kind }), count)
  const tab = (I, label, on, onClick, cls = '') => <button className={'tab ' + cls + (on ? ' on' : '')} aria-current={on && !cls ? 'page' : undefined} onClick={onClick}><I size={22} /><span>{label}</span></button>
  return <>
    <div className={'scrim' + (open ? ' on' : '')} onClick={() => setOpen(false)} />
    <nav className={'sidebar bar' + (open ? ' open' : '') + (mini && !open ? ' mini' : '')} aria-label="Main">
      <SidebarDecor theme={theme} mode={mode} />
      <div className="bar-grow" id="bar-menu" inert={!open}><div className="bar-clip"><div className="bar-menu">
        <div className="bar-places">
          {place(BookOpen, 'all', 'all', counts.all)}{place(Star, 'pinned', 'pinned', counts.pinned)}{place(Clock, 'recent', 'drafts')}
          {item(ListChecks, T.tasks[0], view === 'tasks', () => go('tasks'))}{item(CalendarDays, T.calendar[0], view === 'calendar', () => go('calendar'))}{item(Waypoints, T.graph[0], view === 'graph', () => go('graph'))}
          {place(Trash2, 'trash', 'trash', counts.trash)}{item(Settings, 'Settings', view === 'settings', () => go('settings'))}
        </div>
        <h4><Library size={16} /> {T.notebooks[0]}<button onClick={() => { const name = prompt('Folder name'); if (name) addNotebook(name) }}><FolderPlus size={16} /> {THEMES[theme].newFolder}</button></h4>
        {notebooks.length ? <NotebookTree notebooks={notebooks} filter={filter} setFilter={f => go('home', f)} /> : <small>No folders yet</small>}
        <h4><Tags size={16} /> {T.tags[0]}</h4>
        <div className="bar-tags">{Object.entries(tagCounts).map(([t, c]) =>
          <button key={t} className={filter.kind === 'tag' && filter.value === t ? 'on' : ''} onClick={() => go('home', { kind: 'tag', value: t })}><i className="tdot" style={{ background: tagColor(t) }} /><span>{t}</span><small>{c}</small></button>)}
          {!Object.keys(tagCounts).length && <small>No tags yet</small>}</div>
      </div></div></div>
      <div className="bar-row">
        {!(mini && !open) && <>
          {tab(BookOpen, 'Notes', home && !open, () => go('home', { kind: 'all' }))}
          {tab(ListChecks, 'Tasks', view === 'tasks' && !open, () => go('tasks'))}
          {tab(Plus, 'New', false, () => { setOpen(false); onNew() }, 'new')}
          {tab(Zap, 'Quick', false, () => { setOpen(false); onQuick() })}
        </>}
        <button className={'tab menu' + (open ? ' on' : '')} aria-expanded={open} aria-controls="bar-menu" onClick={() => setOpen(!open)}>{open ? <X size={22} /> : <Menu size={22} />}<span>{open ? 'Close' : 'Menu'}</span></button>
      </div>
    </nav>
  </>
}

export function TagPill({ tag }) {
  const c = tagColor(tag)
  return <span className="tag-pill" style={{ color: `color-mix(in srgb,${c} 35%,var(--ink))`, background: c + '22' }}>{tag}</span>
}

export function ViewToggle({ value, onChange }) {
  return <div className="view-toggle" role="group" aria-label="Show notes as">
    <button aria-pressed={value === 'gallery'} className={value === 'gallery' ? 'on' : ''} onClick={() => onChange('gallery')}>GALLERY</button>
    <button aria-pressed={value === 'list'} className={value === 'list' ? 'on' : ''} onClick={() => onChange('list')}>LIST</button>
  </div>
}

/* Choosing several notes: `sel` is null when off, otherwise the chosen ids. */
export function SelectBar({ sel, setSel, notes, notebooks, inTrash }) {
  const chosen = notes.filter(n => sel.has(n.id)), none = !chosen.length, all = chosen.length === notes.length && !none
  const each = async (fn, keep) => { await Promise.all(chosen.map(fn)); if (!keep) setSel(null) }
  const pin = chosen.some(n => !n.pinned)
  return <div className="select-bar" role="toolbar" aria-label="Selected notes">
    <button onClick={() => setSel(null)} title="Stop selecting"><X size={18} /></button>
    <b>{chosen.length} selected</b>
    <button onClick={() => setSel(new Set(all ? [] : notes.map(n => n.id)))}><CheckSquare size={16} /> {all ? 'None' : 'All'}</button>
    <span className="grow" />
    {inTrash ? <button disabled={none} onClick={() => each(n => restoreNote(n.id))}><ArchiveRestore size={16} /> Restore</button> : <>
      <button disabled={none} onClick={() => each(n => patchNote(n.id, { pinned: pin ? 1 : 0 }))}><Star size={16} /> {pin || none ? 'Pin' : 'Unpin'}</button>
      <button disabled={none} onClick={() => { const t = cleanTag(prompt('Tag to add') || ''); if (t) each(n => patchNote(n.id, { tags: [...new Set([...(n.tags || []), t])] })) }}><Tag size={16} /> Tag</button>
      <select disabled={none} value="" title="Move to folder" onChange={e => { const v = e.target.value; each(n => patchNote(n.id, { notebookId: v === '-' ? null : v })) }}>
        <option value="" disabled>Move to...</option><option value="-">No folder</option>{notebooks.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
      </select></>}
    <button className="del" disabled={none} onClick={() => {
      if (!inTrash) { const gone = chosen.map(n => n.id); each(n => trashNote(n.id)); return toast(gone.length > 1 ? gone.length + ' notes moved to trash' : 'Moved to trash', () => gone.forEach(restoreNote)) }
      if (confirm(`Delete ${chosen.length} note${chosen.length > 1 ? 's' : ''} forever? This cannot be undone.`)) each(n => deleteNote(n.id))
    }}><Trash2 size={16} /> {inTrash ? 'Delete forever' : 'Delete'}</button>
  </div>
}
const SelectBtn = ({ notes, setSel }) => notes.length > 0 && <button className="select-btn" onClick={() => setSel(new Set())}><CheckSquare size={17} /> Select</button>
/* Card behaviour: a tap opens or ticks; a long press (or right click) starts selecting. */
const cardProps = (n, sel, setSel, open) => ({
  'aria-pressed': sel ? sel.has(n.id) : undefined,
  ...tap(() => { if (!sel) return open(n.id); const s = new Set(sel); s.delete(n.id) || s.add(n.id); setSel(s) }),
  onContextMenu: e => { e.preventDefault(); if (!sel) setSel(new Set([n.id])) }
})
const Tick = ({ on }) => <i className={'tick' + (on ? ' on' : '')}>{on && <Check size={15} />}</i>

const EMPTY = {
  trash: ['The trash is empty', 'Notes you delete wait here, so you can still bring them back.'],
  pinned: ['Nothing pinned yet', 'Open a note and tap the star to keep it here.'],
  notebook: ['This folder is empty', 'Notes you start while it is open go straight into it.'],
  tag: ['No notes with this tag', 'Add tags from a note\u2019s folder, date and tags button.']
}
const EmptyText = ({ kind }) => { const [a, b] = EMPTY[kind] || ['Your notes will live here', 'Tap New Note to write, draw or start a checklist.']; return <><b>{a}</b><p>{b}</p></> }

/* Grid of cards (Library / Autumnal) */
export function NoteGrid({ theme, notes, open, title, notebooks, toggle, onNew, sel, setSel, inTrash, kind }) {
  const nb = Object.fromEntries(notebooks.map(b => [b.id, b.name]))
  return (
    <div className="grid-wrap">
      <div className="grid-head"><h2 className="grid-title">{title}</h2>{!inTrash && <button className="list-new" onClick={onNew}><Plus size={18} /> New Note</button>}<SelectBtn notes={notes} setSel={setSel} />{toggle}</div>
      {sel && <SelectBar {...{ sel, setSel, notes, notebooks, inTrash }} />}
      {!notes.length && <div className="empty paper"><EmptyText kind={kind} /></div>}
      <div className="note-grid">
        {notes.map((n, i) => {
          const I = TYPE_ICON[n.type] || FileText
          return (
            <div key={n.id} className={'note-card paper-card' + (sel?.has(n.id) ? ' picked-card' : '')} style={{ '--rot': theme === 'autumn' ? `${((i * 37) % 5) - 2}deg` : '0deg' }} {...cardProps(n, sel, setSel, open)}>
              {sel && <Tick on={sel.has(n.id)} />}
              <CardDecor theme={theme} i={i} />
              <h3>{n.pinned ? <Star size={14} /> : null} {n.title || 'Untitled'}</h3>
              <p className="prev">{preview(n)}</p>
              <div className="card-foot">
                <I size={14} /><span>{n.notebookId ? nb[n.notebookId] : ''}</span>
                {(n.tags || []).slice(0, 3).map(t => <span key={t} className="tag">#{t}</span>)}
                <span className="grow" /><small>{new Date(n.updated).toLocaleDateString()}</small>
              </div>
            </div>)
        })}
      </div>
    </div>)
}

/* List column (Ocean / Cottage) */
export function NoteList({ theme, notes, open, activeId, onNew, title, toggle, notebooks, sel, setSel, inTrash, kind }) {
  return (
    <div className="note-list">
      <div className="list-top"><button className="big-new" onClick={onNew}><Plus size={22} /> New Note</button>{toggle}<SelectBtn notes={notes} setSel={setSel} /></div>
      {sel && <SelectBar {...{ sel, setSel, notes, notebooks, inTrash }} />}
      {title && <div className="list-title">{title}</div>}
      {!notes.length && <div className="list-empty"><EmptyText kind={kind} /></div>}
      {notes.map((n, i) => (
        <div key={n.id} className={'list-card' + (n.id === activeId ? ' active' : '') + (sel?.has(n.id) ? ' picked-card' : '')} {...cardProps(n, sel, setSel, open)}>
          {sel && <Tick on={sel.has(n.id)} />}
          <div className="lc-body">
            <h3>{n.title || 'Untitled'} {n.pinned ? <Star size={16} className="star" /> : null}</h3>
            <p>{preview(n) || n.ocrText?.slice(0, 140) || (n.ink?.strokes?.length ? 'Handwritten note' : 'Empty note')}</p>
            <div className="lc-foot">
              <CalendarDays size={15} /><span>{new Date(n.date || n.updated).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
              <span className="grow" />{n.tags?.[0] && <TagPill tag={n.tags[0]} />}
            </div>
          </div>
          <Thumb theme={theme} i={i} />
        </div>))}
    </div>)
}

export function EmptyState({ theme, onNew }) {
  return (
    <div className="empty-state">
      <EmptyBook theme={theme} />
      <h2 className="quote">{quote()}</h2>
      <button className="btn quiet" onClick={onNew}><Plus size={20} /> New Note</button>
    </div>)
}

export function TemplatePicker({ onPick, onClose }) {
  return (
    <Modal label="Start something new" onClose={onClose}>
        <div className="row"><h2>Start something new</h2><span className="grow" /><button onClick={onClose} aria-label="Close"><X /></button></div>
        <div className="tpl-grid">
          {TEMPLATES.map(t => { const I = TYPE_ICON[t.type] || FileText
            return <button key={t.id} className="tpl" onClick={() => onPick(t)}><I size={26} /><b>{t.name}</b></button> })}
        </div>
    </Modal>)
}
