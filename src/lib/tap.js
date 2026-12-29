/** Makes anything that isn't a <button> work like one, for the keyboard and screen readers too. */
export const tap = fn => ({
  role: 'button', tabIndex: 0, onClick: fn,
  onKeyDown: e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); fn(e) } }
})
