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

describe('recovery key', () => {
  it('resets a forgotten passphrase and keeps every note', async () => {
    const { db } = await freshVault('correct horse battery staple')
    const n = await db.createNote('doc', { title: 'Kept', body: 'still here' }); await db.flush()
    await expect(db.createRecovery('wrong passphrase')).rejects.toThrow('WRONG_PASSPHRASE')
    const code = await db.createRecovery('correct horse battery staple')
    await db.changePassphrase('correct horse battery staple', 'a second passphrase here')   // the key outlives a passphrase change
    db.lock()
    await expect(db.resetPassphrase('00000-00000-00000-00000', 'my new passphrase')).rejects.toThrow('WRONG_CODE')
    await db.resetPassphrase(code.toLowerCase().replace(/-/g, ' '), 'my new passphrase')
    expect(db.getNote(n.id).body).toBe('still here')
    db.lock()
    await expect(db.unlock('a second passphrase here')).rejects.toThrow('WRONG_PASSPHRASE')
    await db.unlock('my new passphrase')
    expect(db.getNote(n.id).title).toBe('Kept')
  }, 60000)
})

describe('one page for text, ink and boxes', () => {
  const line = { pts: [[10, 20, .5], [90, 60, .5]], color: '#1d1a16', size: 3, tool: 'pen', pressure: true }
  it('keeps drawings and text boxes on a document after locking', async () => {
    const { db } = await freshVault('correct horse battery staple')
    const n = await db.createNote('doc', { title: 'Page', body: 'typed' })
    const box = { id: 'box12345', x: 5, y: 9, w: 200, size: 20, color: '#2b4c9b', text: 'from my pen' }
    await db.patchNote(n.id, { ink: { strokes: [line], paper: 'grid', w: 820 }, boxes: [box] })
    await db.flush(); db.lock(); await db.unlock('correct horse battery staple')
    expect(db.getNote(n.id)).toMatchObject({ body: 'typed', ink: { strokes: [line], paper: 'grid', w: 820 }, boxes: [box] })
  }, 30000)
  it('moves the text of an old ink page below its drawing', async () => {
    const { cleanNote } = await import('./safe.js')
    const n = cleanNote({ id: 'abcd1234', type: 'ink', body: 'old text', ink: { strokes: [line], paper: 'lines' } })
    expect(n.body).toBe(''); expect(n.boxes[0]).toMatchObject({ text: 'old text', y: 100 })
    expect(cleanNote(n)).toEqual(n)
  })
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

describe('eraser', () => {
  const line = { pts: [[0, 0, .5], [100, 0, .5]], color: '#1d1a16', size: 2, tool: 'pen' }, kinds = { pen: true }
  it('cuts a gap where it rubs, takes whole strokes when asked, and leaves other kinds alone', async () => {
    const { eraseInk } = await import('./ink.js')
    const parts = eraseInk([line], 50, 0, 10, { kinds, whole: false })
    expect(parts.map(s => [s.pts[0][0], s.pts.at(-1)[0]])).toEqual([[0, 39.5], [60.5, 100]])
    expect(eraseInk([line], 50, 0, 10, { kinds, whole: true })).toEqual([])
    const keep = [{ ...line, tool: 'shape' }]
    expect(eraseInk(keep, 50, 0, 10, { kinds, whole: true })).toBe(keep)
  })
  it('removes words with their formatting and keeps the other lines in place', async () => {
    const { cutText } = await import('./textEraser.js')
    expect(cutText('one **two** three', [[6, 9]])).toBe('one three')
    expect(cutText('**a b** and **c**', [[2, 3], [4, 5]])).toBe('and **c**')
    expect(cutText('# Title\n- item\nend', [[2, 7], [10, 14]])).toBe('\n\nend')
  })
})

describe('hostile content', () => {
  it('refuses prototype tricks and unknown fields in imported notes', async () => {
    const { safeParse, cleanNote, safeUrl } = await import('./safe.js')
    const n = cleanNote(safeParse('{"id":"abcd1234","type":"doc","body":"hi","__proto__":{"admin":true},"extra":"<b>"}'))
    expect(n.admin).toBeUndefined(); expect(n.extra).toBeUndefined(); expect({}.admin).toBeUndefined()
    expect(safeUrl('javascript:alert(1)')).toBe(null); expect(safeUrl('data:text/html,x')).toBe(null)
  })
})

describe('nothing gets lost', () => {
  const quiet = () => { globalThis.dispatchEvent ??= () => {} }
  it('a save that is still waiting when the app locks never deletes the note', async () => {
    quiet(); const { db } = await freshVault('correct horse battery staple')
    const n = await db.createNote('doc', { title: 'Keep me' })
    const saving = db.patchNote(n.id, { title: 'Keep me too' }); db.patchNote(n.id, { title: 'And me' }); db.lock()
    await saving; await db.flush()
    await db.unlock('correct horse battery staple')
    expect(db.getNote(n.id)).toBeTruthy()
  }, 30000)
  it('deleting a folder moves its sub-folders up instead of hiding them', async () => {
    const { db } = await freshVault('correct horse battery staple')
    await db.addNotebook('Uni'); const uni = db.allData().notebooks[0]
    await db.addNotebook('Maths', uni.id); await db.deleteNotebook(uni.id)
    expect(db.allData().notebooks).toMatchObject([{ name: 'Maths', parentId: null }])
  }, 30000)
})

it('uses the date on the clock, not the one in London', async () => {
  const { dayOf } = await import('./db.js')
  expect(dayOf(new Date(2026, 11, 28, 0, 30))).toBe('2026-12-28')
})

it('ignores blank checkboxes but still ticks the right one', async () => {
  const { collectTasks, toggleMdTask } = await import('./text.js')
  const body = '- [ ] \n- [ ] call home', [t, ...rest] = collectTasks([{ id: 'a', title: 'x', body }])
  expect(rest).toEqual([]); expect(toggleMdTask(body, t.index)).toBe('- [ ] \n- [x] call home')
})
