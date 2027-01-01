/** Plain searchable text for any note type */
export function noteText(n) {
  const parts = [n.title, n.body || '', (n.tags || []).join(' '), n.ocrText || '', ...(n.boxes || []).map(b => b.text)]
  if (n.board) parts.push(...n.board.items.map(i => [i.text, i.url].filter(Boolean).join(' ')))
  if (n.kanban) n.kanban.columns.forEach(c => parts.push(c.title, ...c.cards.map(k => k.text)))
  if (n.table) n.table.rows.forEach(r => parts.push(...Object.values(r.cells || {}).map(String)))
  if (n.pdf) parts.push(n.pdf.text || '')
  return parts.join('\n')
}

export const WIKI_RE = /\[\[([^\]|#]+)(?:\|[^\]]*)?\]\]/g

export function outLinks(n) {
  const t = noteText(n), set = new Set()
  let m
  WIKI_RE.lastIndex = 0
  while ((m = WIKI_RE.exec(t))) if (!m[1].startsWith('file:')) set.add(m[1].trim().toLowerCase())
  return [...set]
}

export function backlinks(note, all) {
  const key = note.title.trim().toLowerCase()
  return all.filter(n => n.id !== note.id && outLinks(n).includes(key))
}

/** Tasks: "- [ ] text @2026-11-20" in docs + kanban cards */
export function collectTasks(notes) {
  const out = []
  for (const n of notes) {
    if (n.body) {
      let idx = 0
      n.body.split('\n').forEach(line => {
        const m = line.match(/^\s*[-*] \[( |x|X)\] (.*)$/)
        if (!m) return
        const due = (m[2].match(/@(\d{4}-\d{2}-\d{2})/) || [])[1] || null
        const text = plain(m[2].replace(/@\d{4}-\d{2}-\d{2}/, '')), index = idx++
        if (text || due) out.push({ key: n.id + ':' + index, noteId: n.id, noteTitle: n.title, kind: 'md', index, done: m[1] !== ' ', text, due })      // blank boxes from templates are not tasks
      })
    }
    if (n.kanban) {
      const last = n.kanban.columns[n.kanban.columns.length - 1]
      n.kanban.columns.forEach(c => c.cards.forEach(k => out.push({
        key: k.id, noteId: n.id, noteTitle: n.title, kind: 'kanban', cardId: k.id,
        done: !!k.done || c.id === last.id, text: k.text, due: k.due || null })))
    }
  }
  return out
}

export function toggleMdTask(body, index) {
  let i = -1
  return body.split('\n').map(line => {
    const m = line.match(/^(\s*[-*] \[)( |x|X)(\] .*)$/)
    if (!m) return line
    i++
    return i === index ? m[1] + (m[2] === ' ' ? 'x' : ' ') + m[3] : line
  }).join('\n')
}

export function snippet(text, q, len = 120) {
  const i = text.toLowerCase().indexOf(q.toLowerCase())
  if (i < 0) return text.slice(0, len)
  const s = Math.max(0, i - 40)
  return (s ? '...' : '') + text.slice(s, s + len).replace(/\n/g, ' ')
}

/** A due date in words, so late tasks don't rely on a red colour alone. */
export function dueWords(due, now, done) {
  const days = Math.round((Date.parse(due) - Date.parse(now)) / 864e5), date = new Date(due + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
  if (done) return date
  return days < -1 ? `Overdue by ${-days} days` : days === -1 ? 'Overdue since yesterday' : days === 0 ? 'Due today' : days === 1 ? 'Due tomorrow' : 'Due ' + date
}

/** Words without formatting marks, for titles, tasks and previews. */
export const plain = s => s.replace(/!\[\[[^\]]*\]\]/g, '').replace(/\[\[([^\]]*)\]\]/g, '$1').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/^\s*(?:#{1,6}\s+|>\s?|[-*+]\s+(?:\[[ xX]\]\s*)?|\d+\.\s+)+/gm, '').replace(/\*\*|~~|`|\$\$/g, '').replace(/(^|\s)[*_](\S[^*_\n]*?)[*_](?=\s|[.,!?]|$)/gm, '$1$2').trim()
/** 2 January 2027 */
export const niceDay = d => new Date(d + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
