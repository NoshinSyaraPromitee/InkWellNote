/* Encrypted local vault. Everything in IndexedDB is AES-GCM ciphertext; plaintext only lives in memory
   while the app is unlocked. Each record is bound to its id (AAD) so records can't be swapped. */
import Dexie from 'dexie'
import { useSyncExternalStore } from 'react'
import { ITER, rand, kdf, newDataKey, wrapKey, unwrapKey, encJSON, decJSON, encBytes, decBytes, aad } from './crypto'
import { cleanNote, cleanNotebook, safeType, prepareFile, sanitizeSvg, str } from './safe'

export const idb = new Dexie('inkwell')
idb.version(1).stores({ notes: 'id, notebookId, type, updated, pinned, date, *tags', notebooks: 'id, parentId, name', files: 'id, noteId' })
idb.version(2).stores({ notes: 'id', notebooks: 'id', files: 'id, noteId', meta: 'k' })

export const uid = () => {
  const b = crypto.getRandomValues(new Uint8Array(10))
  return Array.from(b, x => (x % 36).toString(36)).join('') + Date.now().toString(36).slice(-4)
}
export const today = () => new Date().toISOString().slice(0, 10)

/* ---------------- in-memory state ---------------- */
let key = null
const S = { notes: new Map(), notebooks: new Map(), files: new Map() }
let snap = null
const subs = new Set()
const emit = () => { snap = null; subs.forEach(f => f()) }
const subscribe = f => { subs.add(f); return () => subs.delete(f) }
const snapshot = () => snap || (snap = {
  notes: [...S.notes.values()].sort((a, b) => b.updated - a.updated),
  notebooks: [...S.notebooks.values()],
  files: [...S.files.values()]
})
export const useVault = () => useSyncExternalStore(subscribe, snapshot)
export const isUnlocked = () => !!key
export const getNote = id => S.notes.get(id) || null
export const filesOf = noteId => [...S.files.values()].filter(f => f.noteId === noteId)

/* Problems the user must see (a failed save, unreadable records) go out as a window event; the app shows a banner. */
const warn = message => { try { dispatchEvent(new CustomEvent('inkwell-warning', { detail: message })) } catch { /* no window (tests) */ } }

/* ---------------- serialised encrypted writes ---------------- */
const chains = new Map(), pending = new Set()
function schedule(kind, id) {
  const k = kind + id
  const p = (chains.get(k) || Promise.resolve()).then(async () => {
    const table = idb[kind === 'note' ? 'notes' : 'notebooks']
    const map = kind === 'note' ? S.notes : S.notebooks
    const cur = map.get(id)
    if (!cur) return table.delete(id)
    if (!key) throw new Error('Vault is locked')
    await table.put({ id, ...(await encJSON(key, cur, aad(kind, id))) })
  }).catch(e => { console.error('save failed', e); warn(/quota/i.test(String(e?.name) + e?.message) ? "Couldn't save your last change: this device is out of space. Free some up, then keep writing." : "Couldn't save your last change. Export a backup to keep your notes safe.") })
  chains.set(k, p); pending.add(p); p.finally(() => pending.delete(p))
  return p
}
export const flush = () => Promise.allSettled([...pending])

/* ---------------- vault lifecycle ---------------- */
export async function vaultExists() { return !!(await idb.meta.get('vault')) }

/* Recovery key: a second, random key to the same vault (100 bits), so a forgotten passphrase can be reset.
   Only its encrypted form is stored; the key itself is shown once. */
const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'                              // no I, L, O or U, so it can be copied by hand
const cleanCode = c => c.toUpperCase().replace(/[IL]/g, '1').replace(/O/g, '0').replace(/[^0-9A-Z]/g, '')
async function newRecovery(dek) {
  const raw = Array.from(rand(20), b => ABC[b & 31]).join(''), salt = rand(16)
  return { code: raw.match(/.{5}/g).join('-'), recovery: { salt, iter: ITER, wrapped: await wrapKey(dek, await kdf(raw, salt)) } }
}
export const hasRecovery = async () => !!(await idb.meta.get('vault'))?.recovery
export async function createRecovery(pass) {                               // replaces the old recovery key, if any
  const m = await idb.meta.get('vault'); let dek
  try { dek = await unwrapKey(m.wrapped, await kdf(pass, m.salt, m.iter), true) } catch { throw new Error('WRONG_PASSPHRASE') }
  const { code, recovery } = await newRecovery(dek)
  await idb.meta.put({ ...m, recovery }); return code
}
export async function resetPassphrase(code, newPass) {
  const m = await idb.meta.get('vault'), r = m.recovery; let dek
  try { dek = await unwrapKey(r.wrapped, await kdf(cleanCode(code), r.salt, r.iter), true) } catch { throw new Error('WRONG_CODE') }
  const salt = rand(16)
  await idb.meta.put({ ...m, salt, iter: ITER, wrapped: await wrapKey(dek, await kdf(newPass, salt)) })
  await unlock(newPass)
}

export async function createVault(pass) {
  const salt = rand(16), kek = await kdf(pass, salt), dek = await newDataKey()
  const wrapped = await wrapKey(dek, kek)
  key = await unwrapKey(wrapped, kek)
  const { code, recovery } = await newRecovery(dek)
  await idb.meta.put({ k: 'vault', v: 1, salt, iter: ITER, wrapped, recovery, created: Date.now() })
  await migratePlain()
  await loadAll()
  return code
}

export async function unlock(pass) {
  const m = await idb.meta.get('vault')
  const kek = await kdf(pass, m.salt, m.iter)
  try { key = await unwrapKey(m.wrapped, kek) } catch { throw new Error('WRONG_PASSPHRASE') }
  await migratePlain()
  await loadAll()
}

export async function changePassphrase(oldPass, newPass) {
  const m = await idb.meta.get('vault')
  let dek
  try { dek = await unwrapKey(m.wrapped, await kdf(oldPass, m.salt, m.iter), true) } catch { throw new Error('WRONG_PASSPHRASE') }
  const salt = rand(16)
  await idb.meta.put({ ...m, salt, iter: ITER, wrapped: await wrapKey(dek, await kdf(newPass, salt)) })
}

export function lock() {
  key = null
  S.notes.clear(); S.notebooks.clear(); S.files.clear()
  emit()
}

export async function eraseEverything() {
  lock()
  idb.close()
  await Dexie.delete('inkwell')
  try { localStorage.clear(); sessionStorage.clear() } catch { /* ignore */ }
  if (globalThis.caches) for (const k of await caches.keys()) await caches.delete(k)
}

async function loadAll() {
  S.notes.clear(); S.notebooks.clear(); S.files.clear()
  let bad = 0                                  // unreadable records stay in storage untouched, but the user is told
  for (const r of await idb.notes.toArray()) {
    try { const n = cleanNote(await decJSON(key, r, aad('note', r.id))); if (n) S.notes.set(n.id, n) } catch { bad++ }
  }
  for (const r of await idb.notebooks.toArray()) {
    try { const b = cleanNotebook(await decJSON(key, r, aad('notebook', r.id))); if (b) S.notebooks.set(b.id, b) } catch { bad++ }
  }
  for (const r of await idb.files.toArray()) {
    try { const m = await decJSON(key, r.m, aad('filemeta', r.id)); S.files.set(r.id, { ...m, id: r.id, noteId: r.noteId }) } catch { bad++ }
  }
  emit()
  if (bad) warn(`${bad} saved item${bad > 1 ? 's' : ''} could not be decrypted and ${bad > 1 ? 'are' : 'is'} hidden. Nothing was deleted - export a backup before changing anything.`)
}

/** Encrypt anything left in plaintext by the previous (unencrypted) version of the app. */
async function migratePlain() {
  for (const r of await idb.notes.toArray()) {
    if (r.ct) continue
    const n = cleanNote(r)
    if (n) await idb.notes.put({ id: n.id, ...(await encJSON(key, n, aad('note', n.id))) })
    else await idb.notes.delete(r.id)
  }
  for (const r of await idb.notebooks.toArray()) {
    if (r.ct) continue
    const b = cleanNotebook(r)
    if (b) await idb.notebooks.put({ id: b.id, ...(await encJSON(key, b, aad('notebook', b.id))) })
    else await idb.notebooks.delete(r.id)
  }
  for (const r of await idb.files.toArray()) {
    if (r.m) continue
    if (!(r.blob instanceof Blob)) { await idb.files.delete(r.id); continue }
    await putFile(r.id, r.noteId, new Uint8Array(await r.blob.arrayBuffer()),
      { name: str(r.name, 200), type: safeType(r.type), size: r.blob.size, created: r.created || Date.now(), text: str(r.text, 1_000_000) })
  }
}

/* ---------------- notes ---------------- */
export function blankNote(type = 'doc', extra = {}) {
  const now = Date.now()
  const base = { id: uid(), type, title: 'Untitled', body: '', tags: [], notebookId: null, pinned: 0, created: now, updated: now, date: null }
  if (type === 'ink') base.ink = { strokes: [] }
  if (type === 'canvas') base.board = { items: [], strokes: [], edges: [], view: { x: 0, y: 0, z: 1 } }
  if (type === 'kanban') base.kanban = { columns: [
    { id: uid(), title: 'To do', cards: [] }, { id: uid(), title: 'Doing', cards: [] }, { id: uid(), title: 'Done', cards: [] }] }
  if (type === 'table') base.table = { columns: [{ id: uid(), name: 'Name', type: 'text' }, { id: uid(), name: 'Done', type: 'checkbox' }], rows: [] }
  return { ...base, ...extra }
}
export function saveNote(note) {
  const n = { ...note, updated: Date.now() }
  S.notes.set(n.id, n); emit()
  return schedule('note', n.id)
}
export async function createNote(type, extra) { const n = blankNote(type, extra); await saveNote(n); return n }
export const patchNote = (id, patch) => { const n = S.notes.get(id); return n ? saveNote({ ...n, ...patch }) : null }
export const trashNote = id => patchNote(id, { trashed: Date.now() })
export const restoreNote = id => patchNote(id, { trashed: 0 })
export async function deleteNote(id) {
  for (const f of filesOf(id)) { S.files.delete(f.id); await idb.files.delete(f.id) }
  S.notes.delete(id); emit()
  await schedule('note', id)
}

/* ---------------- notebooks ---------------- */
export function addNotebook(name, parentId = null) {
  const b = cleanNotebook({ id: uid(), name, parentId })
  S.notebooks.set(b.id, b); emit(); return schedule('notebook', b.id)
}
export function updateNotebook(id, patch) {
  const b = S.notebooks.get(id); if (!b) return
  S.notebooks.set(id, cleanNotebook({ ...b, ...patch })); emit(); return schedule('notebook', id)
}
export async function deleteNotebook(id) {
  S.notebooks.delete(id); emit(); await schedule('notebook', id)
  for (const n of [...S.notes.values()]) if (n.notebookId === id) saveNote({ ...n, notebookId: null })
}

/* ---------------- files (encrypted bytes + encrypted metadata) ---------------- */
async function putFile(id, noteId, bytes, meta) {
  if (!key) throw new Error('Vault is locked')
  const m = await encJSON(key, meta, aad('filemeta', id))
  const b = await encBytes(key, bytes, aad('file', id))
  await idb.files.put({ id, noteId, m, b })
  S.files.set(id, { ...meta, id, noteId }); emit()
  return S.files.get(id)
}
export async function addFile(noteId, blob, name, extra = {}) {
  const { bytes, type } = await prepareFile(blob)
  return putFile(uid(), noteId, bytes, { name: str(name || blob.name || 'file', 200), type, size: bytes.length, created: Date.now(), text: str(extra.text, 1_000_000) })
}
export async function addFileBytes(noteId, fileId, bytes, meta) {
  if (safeType(meta.type) === 'image/svg+xml') bytes = new TextEncoder().encode(sanitizeSvg(new TextDecoder().decode(bytes)))  // SVGs from backups can carry scripts
  return putFile(fileId, noteId, bytes, { name: str(meta.name, 200), type: safeType(meta.type), size: bytes.length, created: meta.created || Date.now(), text: str(meta.text, 1_000_000) })
}
export async function updateFileMeta(id, patch) {
  const r = await idb.files.get(id), cur = S.files.get(id)
  if (!r || !cur || !key) return
  const { id: _i, noteId, ...meta } = { ...cur, ...patch }
  await idb.files.put({ ...r, m: await encJSON(key, meta, aad('filemeta', id)) })
  S.files.set(id, { ...meta, id, noteId }); emit()
}
export async function getFileBytes(id) {
  const r = await idb.files.get(id)
  if (!r || !key) return null
  return decBytes(key, r.b, aad('file', id))
}
export async function getFileBlob(id) {
  const bytes = await getFileBytes(id), meta = S.files.get(id)
  return bytes ? new Blob([bytes], { type: safeType(meta?.type) }) : null
}

/* ---------------- bulk (backups) ---------------- */
export const allData = () => snapshot()
export async function importData({ notes = [], notebooks = [], files = [] }) {
  if (!key) throw new Error('Vault is locked')
  let count = 0
  for (const raw of notebooks) { const b = cleanNotebook(raw); if (b) { S.notebooks.set(b.id, b); schedule('notebook', b.id) } }
  for (const raw of notes) {
    const n = cleanNote(raw)
    if (!n || (S.notes.get(n.id)?.updated || 0) > n.updated) continue   // never replace a newer version of the same note
    S.notes.set(n.id, n); schedule('note', n.id); count++
  }
  for (const f of files) {
    if (!f || typeof f.id !== 'string' || !(f.bytes instanceof Uint8Array)) continue
    await addFileBytes(f.noteId, f.id, f.bytes, f)
  }
  emit(); await flush()
  return count
}
