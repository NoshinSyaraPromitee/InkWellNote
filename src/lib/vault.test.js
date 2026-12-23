/* Guards the two things that must never silently break: the encrypted vault and backups.
   Run: npm test */
import 'fake-indexeddb/auto'
import { describe, it, expect, vi } from 'vitest'

let current = null
async function freshVault(pass) {          // a brand-new, empty device
  if (current) current.db.idb.close()
  vi.resetModules()
  await new Promise(r => { const q = indexedDB.deleteDatabase('inkwell'); q.onsuccess = q.onerror = q.onblocked = () => r() })
  current = { db: await import('./db.js'), backup: await import('./backup.js') }
  await current.db.createVault(pass)
  return current
}
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4, 5, 6, 7, 8, 250, 251, 252])

describe('encrypted vault', () => {
  it('stores only ciphertext and needs the right passphrase', async () => {
    const { db } = await freshVault('correct horse battery staple')
    const n = await db.createNote('doc', { title: 'Secret plan', body: '## Heading\n- [ ] task' })
    await db.flush()
    const raw = await db.idb.notes.get(n.id)
    expect(new TextDecoder().decode(raw.ct)).not.toContain('Secret plan')

    db.lock()
    expect(db.getNote(n.id)).toBe(null)
    await expect(db.unlock('wrong passphrase here')).rejects.toThrow('WRONG_PASSPHRASE')
    await db.unlock('correct horse battery staple')
    expect(db.getNote(n.id)).toMatchObject({ title: 'Secret plan', body: '## Heading\n- [ ] task' })
  }, 30000)
})

describe('backups', () => {
  it('round-trips notes and attachments, and never overwrites newer edits', async () => {
    const a = await freshVault('first device passphrase')
    const n = await a.db.createNote('doc', { title: 'Lecture', body: 'Original text' })
    const f = await a.db.addFile(n.id, new Blob([PNG], { type: 'image/png' }), 'photo.png')
    await a.db.flush()
    const { blob } = await a.backup.makeBackup('backup password')
    const file = new File([blob], 'b.inkwell')

    const b = await freshVault('second device passphrase')
    await expect(b.backup.importBackup(file, 'not the password')).rejects.toThrow('Wrong backup password')
    expect(await b.backup.importBackup(file, 'backup password')).toBe(1)
    expect(b.db.getNote(n.id).body).toBe('Original text')
    expect([...await b.db.getFileBytes(f.id)]).toEqual([...PNG])

    await new Promise(r => setTimeout(r, 5))
    await b.db.patchNote(n.id, { body: 'Edited after the backup' })
    await b.backup.importBackup(file, 'backup password')
    expect(b.db.getNote(n.id).body).toBe('Edited after the backup')
  }, 60000)
})

describe('handwriting line splitting', () => {
  it('finds each written line, keeps i-dots with their line, and orders top to bottom', async () => {
    const { splitLines } = await import('./handwriting.js')
    const word = (x, y, w = 60, h = 30) => ({ pts: [[x, y], [x + w / 2, y + h], [x + w, y]], size: 3, tool: 'pen' })
    const dot = (x, y) => ({ pts: [[x, y], [x + 2, y + 2]], size: 3, tool: 'pen' })
    const strokes = [word(0, 200), word(80, 205), word(0, 100), dot(30, 90), word(90, 98), word(0, 10)]
    const lines = splitLines(strokes)
    expect(lines.length).toBe(3)
    expect(lines.map(l => l.length)).toEqual([1, 3, 2])        // line 2 = two words + the dot
    expect(lines[1]).toContain(strokes[3])
  })
})