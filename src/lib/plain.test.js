import { expect, test } from 'vitest'
import { plain, collectTasks } from './text'
import { cleanTitle } from './safe'
import { toDark, fromDark } from './ink'

test('titles and previews show words, never marks', () => {
  expect(plain('- [ ] **Buy** milk')).toBe('Buy milk')
  expect(plain('## **Plan** for `x`')).toBe('Plan for x')
  expect(plain('> [site](https://a.b) and [[Other note]]')).toBe('site and Other note')
  expect(plain('snake_case 2 * 3 * 4, 2027-01-02')).toBe('snake_case 2 * 3 * 4, 2027-01-02')
  expect(cleanTitle('**2 January 2027**')).toBe('2 January 2027')
  expect(cleanTitle('- [ ] **Buy milk**')).toBe('Buy milk')
  expect(cleanTitle('C# notes #1')).toBe('C# notes #1')
  expect(collectTasks([{ id: 'a', title: 't', body: '- [ ] **call** mum @2027-01-05' }])[0]).toMatchObject({ text: 'call mum', due: '2027-01-05' })
})

test('ink has a readable negative, and picking on dark round-trips', () => {
  const light = h => [1, 3, 5].reduce((a, i, k) => a + parseInt(h.slice(i, i + 2), 16) * [.21, .72, .07][k], 0)
  for (const c of ['#1d1a16', '#1f3a8a', '#8a1c1c', '#14532d']) expect(light(toDark(c))).toBeGreaterThan(130)
  const far = (a, b) => Math.max(...[1, 3, 5].map(i => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16))))
  for (const c of ['#e8e4dc', '#9db7ff', '#ffb0a8']) expect(far(toDark(fromDark(c)), c)).toBeLessThan(40)
})
