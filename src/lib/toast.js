/* Short messages. Say what happened first, because long text gets cut off. Problems that must be read use problem(), which stays until closed. */
let list = [], id = 0
const subs = new Set(), set = l => { list = l; subs.forEach(f => f()) }
export const toasts = { get: () => list, sub: f => { subs.add(f); return () => subs.delete(f) }, clear: () => set([]), drop: t => set(list.filter(x => x.id !== t.id)) }

/** 4 seconds plus 1 for every 10 words, and at least 8 when it can be undone. */
export const readTime = (text, undo) => Math.max(undo ? 8000 : 0, 4000 + Math.floor(text.split(/\s+/).length / 10) * 1000)

export function toast(text, undo) {
  const old = list.find(t => t.text === text), undos = [...(old?.undos || []), ...(undo ? [undo] : [])]      // the same message again: one toast with a count, and one Undo for all of it
  set([...list.filter(t => t !== old), { id: old?.id ?? ++id, text, n: (old?.n || 0) + 1, undos, left: readTime(text, undo) }])
}
export const undoToast = t => { toasts.drop(t); for (const f of [...t.undos].reverse()) f() }
export const passTime = ms => { if (!list.length) return; list.forEach(t => { t.left -= ms }); if (list.some(t => t.left <= 0)) set(list.filter(t => t.left > 0)) }
export const problem = text => { try { dispatchEvent(new CustomEvent('inkwell-warning', { detail: text })) } catch { /* no window (tests) */ } }
