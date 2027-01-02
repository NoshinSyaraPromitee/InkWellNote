import { expect, test, vi } from 'vitest'
import { makeHistory } from './useHistory'

test('history: steps in order, typing in one step until a pause, a new change ends redo', () => {
  vi.useFakeTimers()
  const h = makeHistory(() => {}), to = (s, ...k) => { h.remember(...k); h.now = s }
  h.now = ''
  to('a', 'type', 1); to('ab', 'type', 2); vi.advanceTimersByTime(2000); to('abc', 'type', 3); to('abc+ink')
  h.undo(); expect(h.now).toBe('abc'); h.undo(); expect(h.now).toBe('ab'); h.undo(); expect(h.now).toBe(''); expect(h.canUndo).toBe(false); h.undo(); expect(h.now).toBe('')
  h.redo(); h.redo(); expect(h.now).toBe('abc'); to('other'); expect(h.canRedo).toBe(false)
  h.undo(); expect(h.now).toBe('abc'); vi.useRealTimers()
})
