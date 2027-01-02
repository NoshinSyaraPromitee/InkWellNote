import { useReducer, useRef } from 'react'

const MAX = 100, PAUSE = 1200
/** One undo list for a whole canvas. Call remember() just before a change. With a key, quick changes of the same kind
    (typing, recolouring) become one step until you pause or have typed about a sentence. */
export function makeHistory(apply) {
  let past = [], future = [], last = {}
  const h = {
    now: null, apply,
    remember(key, size = 0, from = h.now) {
      const t = Date.now()
      if (key && last.key === key && t - last.t < PAUSE && Math.abs(size - last.size) <= 30) { last.t = t; return }
      if (past.at(-1) !== from) past.push(from)
      if (past.length > MAX) past.shift()
      future = []; last = { key, t, size }
    },
    undo: () => { if (past.length) { future.push(h.now); go(past.pop()) } },
    redo: () => { if (future.length) { past.push(h.now); go(future.pop()) } },
    get canUndo() { return past.length > 0 }, get canRedo() { return future.length > 0 }
  }
  const go = s => { last = {}; h.now = s; h.apply(s) }
  return h
}

export function useHistory(state, apply) {
  const ref = useRef(null), [, redraw] = useReducer(x => x + 1, 0)
  const h = ref.current ||= makeHistory()
  h.now = state; h.apply = s => { apply(s); redraw() }; h.redraw = redraw
  return h
}
