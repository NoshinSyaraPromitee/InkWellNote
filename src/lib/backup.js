/* Password-protected backups: gzip(JSON) -> AES-256-GCM with a PBKDF2 key from the backup password. */
import { allData, getFileBytes, importData } from './db'
import { ITER, rand, kdf, encBytes, decBytes, b64, unb64, gzip, gunzip, utf8, fromUtf8, aad } from './crypto'
import { safeParse, isId, str, num } from './safe'

const MAX_BACKUP = 1024 * 1024 * 1024

export async function exportBackup(password) {
  const { notes, notebooks, files } = allData()
  const fileOut = []
  for (const f of files) {
    const bytes = await getFileBytes(f.id)
    if (bytes) fileOut.push({ ...f, data: b64(bytes) })
  }
  const payload = gzip(utf8(JSON.stringify({ app: 'inkwell', version: 2, exported: new Date().toISOString(), notes, notebooks, files: fileOut })))
  const salt = rand(16), key = await kdf(password, salt)
  const box = await encBytes(key, await payload, aad('backup', 'v2'))
  const wrapper = { format: 'inkwell-backup', v: 2, kdf: 'PBKDF2-SHA256', iter: ITER, salt: b64(salt), iv: b64(box.iv), data: b64(box.ct) }
  const blob = new Blob([JSON.stringify(wrapper)], { type: 'application/octet-stream' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `inkwell-backup-${new Date().toISOString().slice(0, 10)}.inkwell`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 3000)
  return notes.length
}

/** Returns 'needs-password' for encrypted backups when no password is given. */
export async function importBackup(file, password) {
  if (file.size > MAX_BACKUP) throw new Error('Backup file is too large.')
  const outer = safeParse(await file.text())
  let data
  if (outer && outer.format === 'inkwell-backup' && outer.v === 2) {
    if (!password) return 'needs-password'
    const iter = Math.min(5_000_000, Math.max(100_000, num(outer.iter, ITER)))
    const key = await kdf(password, unb64(outer.salt), iter)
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
    if (bytes) files.push({ id: f.id, noteId: f.noteId, bytes, name: str(f.name, 200), type: str(f.type, 100), created: num(f.created), text: str(f.text, 1_000_000) })
  }
  return importData({ notes: Array.isArray(data.notes) ? data.notes : [], notebooks: Array.isArray(data.notebooks) ? data.notebooks : [], files })
}