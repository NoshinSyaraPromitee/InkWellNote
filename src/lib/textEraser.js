/* Eraser for typed text and text boxes. While you rub, the touched words (or whole lines) are only marked;
   they go away when the pen lifts, so text never slides under the eraser. */
const near = (r, x, y, R) => (Math.max(r.left - x, 0, x - r.right)) ** 2 + (Math.max(r.top - y, 0, y - r.bottom)) ** 2 < R * R
const textNodes = el => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), out = []; while (w.nextNode()) if (!w.currentNode.parentElement.closest('[contenteditable=false]')) out.push(w.currentNode); return out }

/* Everything on the page that can be rubbed out, with where it is on screen. */
export function eraserTargets(page, whole) {
  const out = [], add = (node, from, to, more) => { const g = document.createRange(); g.setStart(node, from); g.setEnd(node, to); const rects = [...g.getClientRects()]; if (rects.length) out.push({ node, from, to, rects, ...more }) }
  for (const root of [...page.querySelectorAll('.cm-line'), ...page.querySelectorAll('.tbox')]) {
    const box = root.dataset.box || null
    if (whole || root.querySelector('.katex')) {                          // a line, a box, or a formula goes as one
      const g = document.createRange(); g.selectNodeContents(root); const rects = [...g.getClientRects()].filter(r => r.width)
      if (rects.length && root.textContent.trim()) out.push({ root, box, all: true, rects })
      continue
    }
    let before = ''
    for (const node of textNodes(root)) {
      for (const m of node.data.matchAll(/\S+/g)) add(node, m.index, m.index + m[0].length, { box, word: m[0], nth: count(before + node.data.slice(0, m.index), m[0]) })
      before += node.data
    }
  }
  return out
}
export const touched = (targets, x, y, R) => targets.filter(t => t.rects.some(r => near(r, x, y, R)))

const count = (text, w) => { let n = 0; for (let i = text.indexOf(w); i >= 0; i = text.indexOf(w, i + 1)) n++; return n }
const find = (text, w, nth) => { let i = text.indexOf(w); while (nth-- > 0 && i >= 0) i = text.indexOf(w, i + 1); return i }

/* Cut [from, to] ranges out of Markdown, together with formatting marks that would be left with nothing inside. */
export function cutText(text, ranges) {
  const list = []
  for (const r of [...ranges].sort((a, b) => a[0] - b[0])) { const p = list.at(-1); if (p && /^[^\S\n]*$/.test(text.slice(p[1], r[0]))) p[1] = Math.max(p[1], r[1]); else list.push([...r]) }
  for (let [a, b] of list.reverse()) {
    while (a > 0 && '*_~`$'.includes(text[a - 1]) && text[a - 1] === text[b]) { a--; b++ }
    if (text[b] === ' ' && (a === 0 || /\s/.test(text[a - 1]))) b++
    text = text.slice(0, a) + text.slice(b)
    const s = text.lastIndexOf('\n', a - 1) + 1, e = (text.indexOf('\n', a) + 1 || text.length + 1) - 1
    if (/^\s*(#{1,6}|>|[-*+]( \[[ xX]\])?|\d+\.)?\s*$/.test(text.slice(s, e))) text = text.slice(0, s) + text.slice(e)   // only a bullet or # left: clear the line, keep its place
  }
  return text
}

/* Returns { body, boxes } without the rubbed-out targets. posAt turns a place on screen into a place in the text. */
export function rubOut(targets, body, boxes, posAt) {
  const lines = targets.filter(t => !t.box).map(t => {
    if (!t.all) return [posAt(t.node, t.from), posAt(t.node, t.to)]
    const p = posAt(t.root, 0), end = body.indexOf('\n', p); return [body.lastIndexOf('\n', p - 1) + 1, end < 0 ? body.length : end]
  })
  const left = boxes.map(b => {
    const mine = targets.filter(t => t.box === b.id); if (!mine.length) return b
    if (mine.some(t => t.all)) return null
    const text = cutText(b.text, mine.map(t => { const i = find(b.text, t.word, t.nth); return i < 0 ? null : [i, i + t.word.length] }).filter(Boolean))
    return text.trim() ? { ...b, text } : null
  }).filter(Boolean)
  return { body: lines.length ? cutText(body, lines) : body, boxes: left }
}
