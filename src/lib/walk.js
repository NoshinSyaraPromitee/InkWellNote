/* The walk, counted in pages: every BAY pages the view turns to the tree in the courtyard, then back to the wall.
   A stop is the tree (n % (BAY + 1) === 0) or a page. */
export const BAY = 8, TURN = 1.75
const SPAN = 2 * TURN + BAY - 1
export const pageX = i => Math.floor(i / BAY) * SPAN + TURN + (i % BAY + BAY) % BAY
export const stopX = n => { const j = Math.floor(n / (BAY + 1)), k = n - j * (BAY + 1); return k ? pageX(j * BAY + k - 1) : j * SPAN }
export const stopAt = x => { const j = Math.floor(x / SPAN), d = x - j * SPAN; return j * (BAY + 1) + (d < TURN / 2 ? 0 : d > SPAN - TURN / 2 ? BAY + 1 : Math.min(BAY, Math.max(1, Math.round(d - TURN) + 1))) }
/** Where a point on the walk is: the page beside you, and how far the view has turned to the tree (0 to 1). */
export const along = x => {
  const j = Math.round(x / SPAN), d = x - j * SPAN
  if (Math.abs(d) >= TURN) return { page: j * BAY + d - TURN + (d < 0 ? 2 * TURN - 1 : 0), turn: 0 }
  const k = Math.min(1, (TURN - Math.abs(d)) / (TURN * .8)); return { page: j * BAY - .5 + d / (2 * TURN), turn: k * k * (3 - 2 * k) }
}
/** One swipe never flies past the tree: it stops there, and the next swipe goes on. */
export const catchTree = (from, to) => { const j = to > from ? Math.floor(from / SPAN + 1.01) : Math.ceil(from / SPAN - 1.01); return (to - j * SPAN) * Math.sign(to - from) > 0 ? j * SPAN : to }
