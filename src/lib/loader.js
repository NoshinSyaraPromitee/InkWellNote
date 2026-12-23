/* Tiny global store for the paper-fold loading screen. */
import { useSyncExternalStore } from 'react'

let state = { count: 0, label: '' }
const subs = new Set()
const set = s => { state = { ...state, ...s }; subs.forEach(f => f()) }

export const loader = {
  show(label) { set({ count: state.count + 1, label }) },
  hide() { set({ count: Math.max(0, state.count - 1) }) },
  label(label) { set({ label }) },
  async run(label, fn) {
    loader.show(label)
    try { return await fn() } finally { loader.hide() }
  }
}
export const useLoader = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => state)
