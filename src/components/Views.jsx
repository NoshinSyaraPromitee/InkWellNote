import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, Bell } from 'lucide-react'
import { getNote, saveNote, today, dayOf, useVault } from '../lib/db'
import { tap } from '../lib/tap'
import { niceDay, outLinks, collectTasks, toggleMdTask, noteText, snippet, dueWords } from '../lib/text'
import { toast } from '../lib/toast'

/* ---------------- Graph ---------------- */
export function GraphView({ notes, open }) {
  const W = 1000, H = 700
  const { nodes, links } = useMemo(() => {
    const byTitle = Object.fromEntries(notes.map(n => [n.title.trim().toLowerCase(), n.id]))
    const links = []
    notes.forEach(n => outLinks(n).forEach(t => byTitle[t] && byTitle[t] !== n.id && links.push([n.id, byTitle[t]])))
    const nodes = notes.map((n, i) => ({ id: n.id, title: n.title, x: W / 2 + Math.cos(i) * (100 + i * 7), y: H / 2 + Math.sin(i) * (100 + i * 7), vx: 0, vy: 0 }))
    return { nodes, links }
  }, [notes])
  const [, tick] = useState(0)
  const drag = useRef(null), svg = useRef(null)
  useEffect(() => {
    const idx = Object.fromEntries(nodes.map(n => [n.id, n]))
    let frame, steps = 0
    const step = () => {
      for (const a of nodes) for (const b of nodes) {
        if (a === b) continue
        const dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy + 0.01, f = 1800 / d2
        a.vx += dx * f / Math.sqrt(d2); a.vy += dy * f / Math.sqrt(d2)
      }
      for (const [s, t] of links) {
        const a = idx[s], b = idx[t], dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 1, f = (d - 120) * 0.02
        a.vx += dx / d * f; a.vy += dy / d * f; b.vx -= dx / d * f; b.vy -= dy / d * f
      }
      for (const n of nodes) {
        n.vx += (W / 2 - n.x) * 0.004; n.vy += (H / 2 - n.y) * 0.004
        if (drag.current?.n !== n) { n.x += n.vx * 0.5; n.y += n.vy * 0.5 }
        n.vx *= 0.82; n.vy *= 0.82
      }
      tick(t => t + 1)
      if (++steps < 400 || drag.current) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [nodes, links])
  const idx = Object.fromEntries(nodes.map(n => [n.id, n]))
  const deg = {}; links.forEach(([a, b]) => { deg[a] = (deg[a] || 0) + 1; deg[b] = (deg[b] || 0) + 1 })
  const pt = e => { const r = svg.current.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height] }
  return (
    <div className="view-panel paper graph">
      <h2>Knowledge graph</h2>
      <p className="muted">Link notes with [[Note title]]. Tap a star to open it.</p>
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} onPointerMove={e => { if (drag.current) { const [x, y] = pt(e); drag.current.n.x = x; drag.current.n.y = y; drag.current.moved = true } }}
        onPointerUp={() => { const d = drag.current; drag.current = null; if (d && !d.moved) open(d.n.id) }}>
        {links.map(([a, b], i) => <line key={i} x1={idx[a].x} y1={idx[a].y} x2={idx[b].x} y2={idx[b].y} />)}
        {nodes.map(n => <g key={n.id} role="button" tabIndex={0} aria-label={'Open ' + n.title} onKeyDown={e => { if (e.key === 'Enter') open(n.id) }} transform={`translate(${n.x} ${n.y})`} onPointerDown={e => { e.preventDefault(); drag.current = { n } }}>
          <circle r={6 + (deg[n.id] || 0) * 2} /><text y={-12 - (deg[n.id] || 0) * 2}>{n.title.slice(0, 24)}</text></g>)}
      </svg>
    </div>)
}

/* ---------------- Tasks ---------------- */
export function toggleTask(task) {
  const n = getNote(task.noteId)
  if (!n) return
  if (task.kind === 'md') return saveNote({ ...n, body: toggleMdTask(n.body, task.index) })
  return saveNote({ ...n, kanban: { columns: n.kanban.columns.map(c => ({ ...c, cards: c.cards.map(k => k.id === task.cardId ? { ...k, done: !task.done } : k) })) } })
}

export function TaskList({ tasks, open }) {
  return <ul className="tasks">{tasks.map(t =>
    <li key={t.key} className={t.done ? 'done' : ''}>
      <input type="checkbox" aria-label={t.text || 'Task'} checked={t.done} onChange={() => toggleTask(t)} />
      <span className="t-text">{t.text || '(empty)'}</span>
      {t.due && <span className={'due' + (!t.done && t.due < today() ? ' late' : '')}>{dueWords(t.due, today(), t.done)}</span>}
      <a {...tap(() => open(t.noteId))}>{t.noteTitle}</a>
    </li>)}</ul>
}

export function TasksView({ notes, open, onNew }) {
  const [showDone, setShowDone] = useState(false)
  const all = collectTasks(notes)
  const list = all.filter(t => showDone || !t.done).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'))
  const notify = async () => {
    if (!('Notification' in window)) return toast('Notifications do not work in this browser')
    if ((await Notification.requestPermission()) !== 'granted') return toast('Notifications are blocked. Allow them in your browser settings.')
    const due = all.filter(t => !t.done && t.due && t.due <= today())
    new Notification(due.length ? `${due.length} task${due.length > 1 ? 's' : ''} due today` : 'Nothing due today', { body: 'Inkwell Notes', icon: '/icon-192.png' })
  }
  return (
    <div className="view-panel paper">
      <div className="row"><h2>Tasks</h2><span className="grow" /><button className="btn primary" onClick={onNew}><Plus size={16} /> New checklist</button></div>
      <div className="row">
        <label><input type="checkbox" checked={showDone} onChange={e => setShowDone(e.target.checked)} /> show completed</label>
        <button className="btn" onClick={notify}><Bell size={16} /> Remind me now</button>
      </div>
      <TaskList tasks={list} open={open} />
      {!list.length && <div className="nothing"><b>{all.length ? 'All done' : 'No tasks yet'}</b><p>{all.length ? 'Every task is ticked off. Turn on \u201cshow completed\u201d to see them.' : 'Tick boxes from all your notes gather here. Start with a new checklist.'}</p></div>}
    </div>)
}

/* ---------------- Calendar ---------------- */
export function CalendarView({ notes, open, createDaily }) {
  const [cur, setCur] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const [day, setDay] = useState(today())
  const tasks = collectTasks(notes)
  const start = new Date(cur); start.setDate(1 - ((cur.getDay() + 6) % 7))
  const cells = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d })
  const onDay = d => ({
    notes: notes.filter(n => n.date === d || (!n.date && dayOf(new Date(n.updated)) === d)),
    tasks: tasks.filter(t => t.due === d)
  })
  const sel = onDay(day)
  return (
    <div className="view-panel paper calendar">
      <div className="row">
        <button className="btn" aria-label="Previous month" onClick={() => setCur(new Date(cur.getFullYear(), cur.getMonth() - 1, 1))}><ChevronLeft size={16} /></button>
        <h2>{cur.toLocaleString(undefined, { month: 'long', year: 'numeric' })}</h2>
        <button className="btn" aria-label="Next month" onClick={() => setCur(new Date(cur.getFullYear(), cur.getMonth() + 1, 1))}><ChevronRight size={16} /></button>
      </div>
      <div className="cal-grid">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <b key={d}>{d}</b>)}
        {cells.map(d => { const k = dayOf(d), o = onDay(k)
          return <button key={k} title={`${d.toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}: ${o.notes.length} notes, ${o.tasks.filter(t => !t.done).length} open tasks`} aria-pressed={k === day} className={`cal-cell${d.getMonth() !== cur.getMonth() ? ' out' : ''}${k === today() ? ' today' : ''}${k === day ? ' sel' : ''}`} onClick={() => setDay(k)}>
            <span>{d.getDate()}</span>
            {o.notes.length > 0 && <i className="dot n">{o.notes.length}</i>}
            {o.tasks.filter(t => !t.done).length > 0 && <i className="dot t">{o.tasks.filter(t => !t.done).length}</i>}
          </button> })}
      </div>
      <div className="day-detail">
        <div className="row"><h3>{niceDay(day)}</h3><button className="btn" onClick={() => createDaily(day)}><Plus size={16} /> Daily note</button></div>
        {sel.notes.map(n => <div key={n.id} className="link-row" {...tap(() => open(n.id))}>{n.title}</div>)}
        <TaskList tasks={sel.tasks} open={open} />
        {!sel.notes.length && !sel.tasks.length && <div className="nothing"><b>A free day</b><p>Add a daily note, or give a task this date to see it here.</p></div>}
      </div>
    </div>)
}

/* ---------------- Search ---------------- */
export function SearchView({ notes, q, open, onNew }) {
  const { files } = useVault()
  if (!q.trim()) return <div className="view-panel paper"><h2>Search</h2><p className="muted">Type in the search box. Searches typed notes, handwriting text, PDFs, scans, boards and tables.</p></div>
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const res = notes.map(n => {
    const text = noteText(n) + '\n' + files.filter(f => f.noteId === n.id && f.text).map(f => f.text).join('\n')
    const low = text.toLowerCase()
    if (!words.every(w => low.includes(w))) return null
    const score = words.reduce((s, w) => s + (n.title.toLowerCase().includes(w) ? 10 : 0) + low.split(w).length, 0)
    return { n, score, snip: snippet(text.replace(/^\s*(#+|>|[-*+]( \[[ xX]\])?)\s+/gm, '').replace(/\*\*|\s*@\d{4}-\d{2}-\d{2}/g, ''), words[0]) }
  }).filter(Boolean).sort((a, b) => b.score - a.score)
  return (
    <div className="view-panel paper">
      <h2>{res.length} result{res.length === 1 ? '' : 's'} for "{q}"</h2>
      {!res.length && <div className="nothing"><b>Nothing found</b><p>Check the spelling or try just one word. Handwriting is found only after it has been read.</p><button className="btn primary" onClick={() => onNew(q)}><Plus size={16} /> New note with this title</button></div>}
      {res.map(({ n, snip }) => <div key={n.id} className="result" {...tap(() => open(n.id))}>
        <b>{n.title}</b> <span className="type-pill">{n.type}</span><p>{snip.split(new RegExp(`(${words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi')).map((x, i) => i % 2 ? <mark key={i}>{x}</mark> : x)}</p></div>)}
    </div>)
}
