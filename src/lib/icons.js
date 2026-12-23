/* Living icons: every Lucide icon acts out what it is (clock hands turn, the bin lid lifts, pages flutter)
   when touched or hovered, and now and then one on screen stirs by itself. The movements are in icons.css. */
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const play = svg => {
  if (!svg || calm.matches || svg.classList.contains('ico-go')) return
  svg.classList.add('ico-go'); setTimeout(() => svg.classList.remove('ico-go'), 1000)
}
const iconOf = e => e.target.closest?.('button,a,.nav-item,.list-card,.note-card,label.search')?.querySelector('svg.lucide')
addEventListener('pointerdown', e => play(iconOf(e)), { passive: true })
addEventListener('pointerover', e => { if (e.pointerType === 'mouse' && !e.target.closest?.('.list-card,.note-card')) play(iconOf(e)) }, { passive: true })
setInterval(() => {
  if (document.hidden) return
  const seen = [...document.querySelectorAll('.nav-item svg.lucide,.app-header svg.lucide,.fab svg.lucide,.logo svg.lucide')].filter(s => s.getBoundingClientRect().width)
  play(seen[Math.floor(Math.random() * seen.length)])
}, 3200)
