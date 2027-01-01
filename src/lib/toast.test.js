import { expect, test } from 'vitest'
import { passTime, readTime, toast, toasts, undoToast } from './toast'

test('toasts: long enough, counted instead of repeated, one Undo takes back all', () => {
  expect(readTime('Copied')).toBe(4000); expect(readTime('word '.repeat(20).trim())).toBe(6000); expect(readTime('Gone', true)).toBe(8000)
  const back = []
  toast('Card deleted', () => back.push(1)); toast('Copied'); toast('Card deleted', () => back.push(2))
  expect(toasts.get().map(t => [t.text, t.n])).toEqual([['Copied', 1], ['Card deleted', 2]])
  passTime(4000); expect(toasts.get().map(t => t.text)).toEqual(['Card deleted'])
  undoToast(toasts.get()[0]); expect(back).toEqual([2, 1]); expect(toasts.get()).toEqual([])
})
