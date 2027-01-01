/* Input hardening: everything that comes from outside (backups, shares, pasted links, files)
   is parsed and copied field-by-field so nothing unexpected reaches the app. */
import DOMPurify from 'dompurify'
import { PENS } from './ink'

const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype'])
export const safeParse = text => JSON.parse(text, (k, v) => (BAD_KEYS.has(k) ? undefined : v))

export const str = (v, max = 500) => (typeof v === 'string' ? v.slice(0, max) : '')
export const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
export const bool = v => v === true
export const arr = (v, max, fn) => (Array.isArray(v) ? v.slice(0, max).map(fn).filter(x => x != null) : [])
export const isId = v => typeof v === 'string' && /^[a-z0-9]{4,40}$/i.test(v)
export const id = v => (isId(v) ? v : null)
export const color = (v, d = '#1d1a16') => (typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v) ? v : d)
export const date = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)
const oneOf = (v, list, d) => (list.includes(v) ? v : d)

export function safeUrl(u) {
  if (typeof u !== 'string' || u.length > 2048) return null
  try {
    const url = new URL(u.trim())
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.href : null
  } catch { return null }
}

export const cleanTitle = t => str(t, 300).replace(/\*\*|~~|`/g, '').replace(/^\s*(?:#{1,6}\s+|[-*] \[[ xX]\]\s*)/, '')
const TYPES = ['doc', 'ink', 'canvas', 'kanban', 'table', 'pdf']
const stroke = s => s && typeof s === 'object' ? {
  pts: arr(s.pts, 20000, p => Array.isArray(p) ? [num(p[0]), num(p[1]), num(p[2], .5)] : null),
  color: color(s.color), size: Math.min(400, Math.max(1, num(s.size, 4))),
  tool: oneOf(s.tool, ['pen', 'highlighter', 'shape'], 'pen'), pressure: bool(s.pressure),
  ...(Object.hasOwn(PENS, s.kind) ? { kind: s.kind } : {})
} : null
const strokes = v => arr(v, 5000, stroke)

function board(b) {
  if (!b || typeof b !== 'object') return undefined
  return {
    items: arr(b.items, 2000, i => i && isId(i.id) ? {
      id: i.id, type: oneOf(i.type, ['text', 'node', 'image', 'link'], 'text'),
      x: num(i.x), y: num(i.y), w: Math.max(40, num(i.w, 220)), h: Math.max(30, num(i.h, 140)),
      text: str(i.text, 20000), color: color(i.color, '#fff7c2'), fileId: id(i.fileId),
      url: safeUrl(i.url) || '', title: str(i.title, 300)
    } : null),
    strokes: strokes(b.strokes),
    edges: arr(b.edges, 4000, e => e && isId(e.id) && isId(e.from) && isId(e.to) ? { id: e.id, from: e.from, to: e.to } : null),
    view: { x: num(b.view?.x), y: num(b.view?.y), z: Math.min(4, Math.max(.15, num(b.view?.z, 1))) }
  }
}
function kanban(k) {
  if (!k || typeof k !== 'object') return undefined
  return { columns: arr(k.columns, 50, c => c && isId(c.id) ? { id: c.id, title: str(c.title, 120),
    cards: arr(c.cards, 1000, d => d && isId(d.id) ? { id: d.id, text: str(d.text, 5000), due: date(d.due), done: bool(d.done) } : null) } : null) }
}
const COLTYPES = ['text', 'number', 'checkbox', 'date', 'select', 'url']
function table(t) {
  if (!t || typeof t !== 'object') return undefined
  const columns = arr(t.columns, 60, c => c && isId(c.id) ? { id: c.id, name: str(c.name, 80), type: oneOf(c.type, COLTYPES, 'text'),
    ...(Array.isArray(c.options) ? { options: arr(c.options, 50, o => str(o, 60)) } : {}) } : null)
  const ids = new Set(columns.map(c => c.id))
  return { columns, rows: arr(t.rows, 5000, r => {
    if (!r || !isId(r.id)) return null
    const cells = {}
    for (const [k, v] of Object.entries(r.cells || {})) {
      if (!ids.has(k)) continue
      cells[k] = typeof v === 'boolean' ? v : typeof v === 'number' && Number.isFinite(v) ? v : str(v, 2000)
    }
    return { id: r.id, cells }
  }) }
}
function pdf(p) {
  if (!p || typeof p !== 'object') return undefined
  const ann = {}
  for (const [k, v] of Object.entries(p.ann || {})) if (/^\d{1,5}$/.test(k)) ann[k] = strokes(v)
  return { fileId: id(p.fileId), pages: num(p.pages), text: str(p.text, 3_000_000), ann }
}

export const cleanTag = t => str(t, 60).trim().toLowerCase().replace(/[^\p{L}\p{N}_-]/gu, '').slice(0, 40)

export function cleanNote(n) {
  if (!n || typeof n !== 'object' || !isId(n.id)) return null
  const type = oneOf(n.type, TYPES, 'doc')
  const out = {
    id: n.id, type, title: cleanTitle(n.title) || 'Untitled', body: str(n.body, 3_000_000),
    tags: arr(n.tags, 40, t => cleanTag(t) || null),
    notebookId: id(n.notebookId), pinned: n.pinned ? 1 : 0, created: num(n.created, Date.now()),
    updated: num(n.updated, Date.now()), date: date(n.date), trashed: num(n.trashed, 0), ocrText: str(n.ocrText, 1_000_000)
  }
  if (type === 'ink' || (type === 'doc' && (n.ink || n.boxes))) {           // every page can carry ink and free text boxes
    out.ink = { strokes: strokes(n.ink?.strokes), paper: oneOf(n.ink?.paper, ['lines', 'grid', 'dots', 'plain'], type === 'ink' ? 'lines' : 'plain') }
    const w = num(n.ink?.w); if (w > 0) out.ink.w = Math.min(4000, Math.max(200, w))
    out.boxes = arr(n.boxes, 1000, b => b && isId(b.id) ? { id: b.id, x: num(b.x), y: num(b.y), w: Math.max(40, num(b.w, 220)), size: Math.min(120, Math.max(10, num(b.size, 20))), color: color(b.color), text: str(b.text, 20000), ...(isId(b.img) ? { img: b.img, h: Math.min(8000, Math.max(20, num(b.h, 220))) } : {}) } : null)
    if (type === 'ink' && !out.ink.w && out.ink.strokes.length) {          // pages from before v2.8 kept their text under the drawing: put it there
      out.ink.w = 1000
      if (out.body.trim() && out.body.length <= 20000) {
        const low = out.ink.strokes.reduce((m, q) => q.pts.reduce((k, p) => Math.max(k, p[1]), m), 0)
        out.boxes.push({ id: 'oldtext1', x: 20, y: low + 40, w: 960, size: 22, color: '#1d1a16', text: out.body }); out.body = ''
      }
    }
  }
  if (type === 'canvas') out.board = board(n.board) || { items: [], strokes: [], edges: [], view: { x: 0, y: 0, z: 1 } }
  if (type === 'kanban') out.kanban = kanban(n.kanban) || { columns: [] }
  if (type === 'table') out.table = table(n.table) || { columns: [], rows: [] }
  if (type === 'pdf') out.pdf = pdf(n.pdf) || { fileId: null, pages: 0, text: '', ann: {} }
  return out
}
export const cleanNotebook = b => b && isId(b.id) ? { id: b.id, name: str(b.name, 80) || 'Folder', parentId: id(b.parentId) } : null

/* ---------- files ---------- */
export const MAX_FILE = 150 * 1024 * 1024
const MEDIA = /^(image\/(png|jpeg|gif|webp|svg\+xml)|audio\/[\w.+-]+|video\/[\w.+-]+|application\/pdf)$/
export const safeType = t => (typeof t === 'string' && MEDIA.test(t) ? t : 'application/octet-stream')

export function sniffType(bytes, claimed = '') {
  const h = bytes.subarray(0, 16), s = String.fromCharCode(...h)
  if (s.startsWith('%PDF')) return 'application/pdf'
  if (h[0] === 0x89 && s.slice(1, 4) === 'PNG') return 'image/png'
  if (h[0] === 0xff && h[1] === 0xd8) return 'image/jpeg'
  if (s.startsWith('GIF8')) return 'image/gif'
  if (s.startsWith('RIFF') && s.slice(8, 12) === 'WEBP') return 'image/webp'
  if (/^(audio|video)\//.test(claimed)) return safeType(claimed)
  if (claimed === 'image/svg+xml' || /^\s*(<\?xml|<svg)/i.test(new TextDecoder().decode(bytes.subarray(0, 200)))) return 'image/svg+xml'
  return 'application/octet-stream'
}

/** SVGs can carry scripts: keep only drawing elements. */
export function sanitizeSvg(text) {
  return DOMPurify.sanitize(text, { USE_PROFILES: { svg: true, svgFilters: true }, FORBID_TAGS: ['style', 'foreignObject', 'a', 'use'] })
}

/** Read, size-check, type-sniff and (for SVG) sanitise an incoming file. */
export async function prepareFile(blob) {
  if (blob.size > MAX_FILE) throw new Error(`File is too large (max ${MAX_FILE / 1048576} MB).`)
  let bytes = new Uint8Array(await blob.arrayBuffer())
  const type = sniffType(bytes, blob.type)
  if (type === 'image/svg+xml') bytes = new TextEncoder().encode(sanitizeSvg(new TextDecoder().decode(bytes)))
  return { bytes, type }
}
