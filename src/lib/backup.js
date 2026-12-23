/* Password-protected backups (format v3).
   File layout:  "INKWELL3" | 4-byte header length | header JSON | part 0 | part 1 | ...
   header = { kdf params, salt, parts: [{ iv, len }] } (no note content)
   part 0 = gzip(JSON of notes, notebooks and file metadata), AES-256-GCM
   part i = the bytes of attachment i, AES-256-GCM (binary, no base64)
   Attachments are encrypted and read one at a time, so big recordings don't blow up memory.
   v2 (one encrypted JSON) and v1 (plain JSON) backups can still be imported. */
import { allData, getFileBytes, importData, addFileBytes } from './db'
import { ITER, rand, kdf, encBytes, decBytes, b64, unb64, gzip, gunzip, utf8, fromUtf8, aad } from './crypto'
import { safeParse, isId, str, num } from './safe'

const MAGIC = 'INKWELL3'
const MAX_BACKUP = 8 * 1024 * 1024 * 1024
const partAad = i => aad('backup3', String(i))

/** Builds the encrypted backup as a Blob. */
export async function makeBackup(password) {
  const { notes, notebooks, files } = allData()
  const salt = rand(16), key = await kdf(password, salt)
  const parts = [], blobs = []
  const add = async bytes => { const box = await encBytes(key, bytes, partAad(parts.length)); parts.push({ iv: b64(box.iv), len: box.ct.length }); blobs.push(box.ct) }
  const fileMeta = []
  await add(new Uint8Array(0))                                  // placeholder for part 0, filled in below
  for (const f of files) {
    const bytes = await getFileBytes(f.id)
    if (!bytes) continue
    fileMeta.push({ ...f, part: parts.length })
    await add(bytes)
  }
  const index = await gzip(utf8(JSON.stringify({ app: 'inkwell', version: 3, exported: new Date().toISOString(), notes, notebooks, files: fileMeta })))
  const box0 = await encBytes(key, index, partAad(0))
  parts[0] = { iv: b64(box0.iv), len: box0.ct.length }; blobs[0] = box0.ct
  const head = utf8(JSON.stringify({ format: 'inkwell-backup', v: 3, kdf: 'PBKDF2-SHA256', iter: ITER, salt: b64(salt), parts }))
  const len = new Uint8Array(4); new DataView(len.buffer).setUint32(0, head.length)
  return { blob: new Blob([utf8(MAGIC), len, head, ...blobs], { type: 'application/octet-stream' }), notes: notes.length }
}

export async function exportBackup(password) {
  const { blob, notes } = await makeBackup(password)
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `inkwell-backup-${new Date().toISOString().slice(0, 10)}.inkwell`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 3000)
  return notes
}

const bytesOf = async b => new Uint8Array(await b.arrayBuffer())
const clampIter = v => Math.min(5_000_000, Math.max(100_000, num(v, ITER)))
const fileFields = f => ({ name: str(f.name, 200), type: str(f.type, 100), created: num(f.created), text: str(f.text, 1_000_000) })
const lists = d => ({ notes: Array.isArray(d.notes) ? d.notes : [], notebooks: Array.isArray(d.notebooks) ? d.notebooks : [] })

/** Returns the number of notes imported, or 'needs-password' for encrypted backups when no password is given. */
export async function importBackup(file, password) {
  if (file.size > MAX_BACKUP) throw new Error('Backup file is too large.')
  if (fromUtf8(await bytesOf(file.slice(0, 8))) === MAGIC) {
    if (!password) return 'needs-password'
    const hlen = new DataView((await bytesOf(file.slice(8, 12))).buffer).getUint32(0)
    if (hlen > 50_000_000) throw new Error('This is not an Inkwell backup.')
    const head = safeParse(fromUtf8(await bytesOf(file.slice(12, 12 + hlen))))
    if (!head || head.v !== 3 || !Array.isArray(head.parts) || !head.parts.length) throw new Error('This is not an Inkwell backup.')
    const key = await kdf(password, unb64(head.salt), clampIter(head.iter))
    const offs = []; let o = 12 + hlen
    for (const p of head.parts) { offs.push(o); o += num(p.len) }
    const part = async i => decBytes(key, { iv: unb64(head.parts[i].iv), ct: await bytesOf(file.slice(offs[i], offs[i] + num(head.parts[i].len))) }, partAad(i))
    let data
    try { data = safeParse(fromUtf8(await gunzip(await part(0)))) } catch { throw new Error('Wrong backup password, or the file was changed.') }
    const count = await importData(lists(data))
    for (const f of Array.isArray(data.files) ? data.files : []) {      // one attachment in memory at a time
      const i = num(f?.part, -1)
      if (!f || !isId(f.id) || !isId(f.noteId) || i < 1 || i >= head.parts.length) continue
      await addFileBytes(f.noteId, f.id, await part(i), fileFields(f))
    }
    return count
  }

  const outer = safeParse(await file.text())
  let data
  if (outer && outer.format === 'inkwell-backup' && outer.v === 2) {
    if (!password) return 'needs-password'
    const key = await kdf(password, unb64(outer.salt), clampIter(outer.iter))
    let plain
    try { plain = await decBytes(key, { iv: unb64(outer.iv), ct: unb64(outer.data) }, aad('backup', 'v2')) }
    catch { throw new Error('Wrong backup password, or the file was changed.') }
    data = safeParse(fromUtf8(await gunzip(plain)))
  } else if (outer && outer.app === 'inkwell' && outer.version === 1) {
    data = outer // old unencrypted backups from the first version
  } else throw new Error('This is not an Inkwell backup.')

  const files = []
  for (const f of Array.isArray(data.files) ? data.files : []) {
    if (!f || !isId(f.id) || !isId(f.noteId)) continue
    let bytes = null
    if (typeof f.data === 'string') bytes = unb64(f.data)
    else if (typeof f.blob === 'string' && f.blob.startsWith('data:')) bytes = unb64(f.blob.slice(f.blob.indexOf(',') + 1))
    if (bytes) files.push({ id: f.id, noteId: f.noteId, bytes, ...fileFields(f) })
  }
  return importData({ ...lists(data), files })
}
