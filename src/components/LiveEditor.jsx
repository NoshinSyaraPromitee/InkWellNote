/* Live-preview writing surface (like Obsidian): the note is still stored as Markdown, so links, tasks,
   search, backups and publishing keep working - but while you write, the symbols are hidden.
   # Heading shows as a big heading, **bold** as bold, - [ ] as a real checkbox, tables and images render.
   The symbols only appear on the line your cursor is on, so you can still edit them. */
import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { EditorView, Decoration, ViewPlugin, WidgetType, keymap, placeholder as cmPlaceholder } from '@codemirror/view'
import { EditorState, StateField, StateEffect } from '@codemirror/state'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { syntaxTree } from '@codemirror/language'
import { history, defaultKeymap, historyKeymap, indentWithTab } from '@codemirror/commands'
import { renderMarkdown } from '../lib/markdown'
import { safeUrl } from '../lib/safe'

/* ---------- small widgets ---------- */
class Bullet extends WidgetType {
  toDOM() { const s = document.createElement('span'); s.className = 'cm-bullet'; s.textContent = '\u2022'; return s }
  ignoreEvent() { return false }
}
class Check extends WidgetType {
  constructor(on, pos) { super(); this.on = on; this.pos = pos }
  eq(o) { return o.on === this.on && o.pos === this.pos }
  toDOM(view) {
    const b = document.createElement('input')
    b.type = 'checkbox'; b.setAttribute('aria-label', 'Task done'); b.checked = this.on; b.className = 'cm-check'
    b.addEventListener('mousedown', e => e.preventDefault())
    b.addEventListener('click', e => {
      e.preventDefault()
      view.dispatch({ changes: { from: this.pos + 1, to: this.pos + 2, insert: this.on ? ' ' : 'x' } })
    })
    return b
  }
  ignoreEvent() { return true }
}
class Html extends WidgetType {     // rendered table / math block / attached file
  constructor(html, from, cls) { super(); this.html = html; this.from = from; this.cls = cls }
  eq(o) { return o.html === this.html && o.from === this.from }
  toDOM(view) {
    const d = document.createElement('div')
    d.className = 'cm-block md ' + this.cls
    d.innerHTML = this.html            // already sanitised by renderMarkdown (DOMPurify)
    d.addEventListener('mousedown', e => {        // tap to edit the raw text
      if (e.target.closest('a,audio,video,iframe,input')) return
      e.preventDefault(); view.dispatch({ selection: { anchor: this.from } }); view.focus()
    })
    return d
  }
  ignoreEvent(e) { return e.type !== 'mousedown' }
}

const setFiles = StateEffect.define()
const filesField = StateField.define({ create: () => ({}), update: (v, tr) => { for (const e of tr.effects) if (e.is(setFiles)) return e.value; return v } })

/* lines touched by the cursor/selection (and only when the editor has focus) */
function activeLines(state, focused) {
  const set = new Set()
  if (!focused) return set
  for (const r of state.selection.ranges) {
    const a = state.doc.lineAt(r.from).number, b = state.doc.lineAt(r.to).number
    for (let i = a; i <= b; i++) set.add(i)
  }
  return set
}
const touches = (state, act, from, to) => {
  const a = state.doc.lineAt(from).number, b = state.doc.lineAt(to).number
  for (let i = a; i <= b; i++) if (act.has(i)) return true
  return false
}

const EMBED = /^!\[\[file:[\w]+(\|[^\]]*)?\]\]$/
/* ---------- block widgets (tables, $$ math $$, attached files) need a StateField ---------- */
function blockDecos(state, focused) {
  const act = activeLines(state, focused), files = state.field(filesField)
  const out = [], doc = state.doc
  syntaxTree(state).iterate({
    enter(n) {
      if (n.name !== 'Table') return
      const from = doc.lineAt(n.from).from, to = doc.lineAt(n.to).to
      if (touches(state, act, from, to)) return false
      out.push(Decoration.replace({ widget: new Html(renderMarkdown(doc.sliceString(from, to), files), from, 'cm-table'), block: true }).range(from, to))
      return false
    }
  })
  for (let i = 1; i <= doc.lines; i++) {
    const line = doc.line(i), t = line.text.trim()
    if (t.startsWith('$$')) {                                   // display math, one or more lines
      let j = i
      if (!(t.length > 4 && t.endsWith('$$'))) { while (j < doc.lines && !doc.line(j + 1).text.trim().endsWith('$$')) j++; if (j < doc.lines) j++ }
      const end = doc.line(j)
      if (!touches(state, act, line.from, end.to)) {
        const src = doc.sliceString(line.from, end.to)
        if (/^\s*\$\$[\s\S]*\S[\s\S]*\$\$\s*$/.test(src) && src.replace(/\$/g, '').trim())
          out.push(Decoration.replace({ widget: new Html(renderMarkdown(src, files), line.from, 'cm-math'), block: true }).range(line.from, end.to))
      }
      i = j; continue
    }
    if (EMBED.test(t)) {
      out.push(Decoration.replace({ widget: new Html(renderMarkdown(t, files), line.from, 'cm-embed'), block: true }).range(line.from, line.to))
    }
  }
  return Decoration.set(out.sort((a, b) => a.from - b.from), true)
}
const focusEffect = StateEffect.define()
const focusField = StateField.define({ create: () => false, update: (v, tr) => { for (const e of tr.effects) if (e.is(focusEffect)) return e.value; return v } })
const blocks = StateField.define({
  create: s => blockDecos(s, false),
  update(v, tr) {
    if (tr.docChanged || tr.selection || tr.effects.some(e => e.is(focusEffect) || e.is(setFiles)) || syntaxTree(tr.state) !== syntaxTree(tr.startState))
      return blockDecos(tr.state, tr.state.field(focusField))
    return v
  },
  provide: f => EditorView.decorations.from(f)
})

/* ---------- inline styling + hidden marks (per visible range) ---------- */
const HEAD = { ATXHeading1: 'cm-h1', ATXHeading2: 'cm-h2', ATXHeading3: 'cm-h3', ATXHeading4: 'cm-h4', ATXHeading5: 'cm-h4', ATXHeading6: 'cm-h4', SetextHeading1: 'cm-h1', SetextHeading2: 'cm-h2' }
const MARK = { StrongEmphasis: 'cm-strong', Emphasis: 'cm-em', Strikethrough: 'cm-strike', InlineCode: 'cm-icode', Link: 'cm-link', FencedCode: 'cm-fence' }
const hide = Decoration.replace({})

function inlineDecos(view) {
  const { state } = view, act = activeLines(state, view.hasFocus)
  const ranges = []                                   // [from, to, deco]
  const lineCls = new Map()
  const addLine = (pos, cls) => { const l = state.doc.lineAt(pos).from; lineCls.set(l, (lineCls.get(l) ? lineCls.get(l) + ' ' : '') + cls) }
  for (const { from, to } of view.visibleRanges) {
    syntaxTree(state).iterate({
      from, to,
      enter(n) {
        const name = n.name
        if (HEAD[name]) { addLine(n.from, HEAD[name]); return }
        if (name === 'Blockquote') { for (let p = n.from; p <= n.to;) { const l = state.doc.lineAt(p); addLine(l.from, /^\s*>\s*["\u201c\u2018']/.test(l.text) ? 'cm-quote cm-hang' : 'cm-quote'); p = l.to + 1 } return }
        if (name === 'FencedCode') { for (let p = n.from; p <= n.to;) { const l = state.doc.lineAt(p); addLine(l.from, 'cm-codeline'); p = l.to + 1 } }
        if (MARK[name] && n.to > n.from) ranges.push([n.from, n.to, Decoration.mark({ class: MARK[name] })])
        if (/^(Link|URL|Code)/.test(name) && touches(state, act, n.from, n.to)) return      // a link or code being edited shows its source; everything else never shows its marks
        if (name === 'HeaderMark') { const end = state.doc.sliceString(n.to, n.to + 1) === ' ' ? n.to + 1 : n.to; ranges.push([n.from, end, hide]) }
        else if (name === 'EmphasisMark' || name === 'StrikethroughMark' || name === 'CodeMark' && n.node.parent?.name === 'InlineCode') ranges.push([n.from, n.to, hide])
        else if (name === 'QuoteMark') { const end = state.doc.sliceString(n.to, n.to + 1) === ' ' ? n.to + 1 : n.to; ranges.push([n.from, end, hide]) }
        else if (name === 'LinkMark' || name === 'URL' && n.node.parent?.name === 'Link') ranges.push([n.from, n.to, hide])
        else if (name === 'ListMark') {
          const item = n.node.parent, isTask = item?.getChild('Task')
          const bullet = /[-*+]/.test(state.doc.sliceString(n.from, n.to))
          const end = state.doc.sliceString(n.to, n.to + 1) === ' ' ? n.to + 1 : n.to
          if (isTask) ranges.push([n.from, end, hide])
          else if (bullet) ranges.push([n.from, end, Decoration.replace({ widget: new Bullet() })])
        }
        else if (name === 'TaskMarker') {
          const on = /x/i.test(state.doc.sliceString(n.from, n.to))
          const end = state.doc.sliceString(n.to, n.to + 1) === ' ' ? n.to + 1 : n.to
          ranges.push([n.from, end, Decoration.replace({ widget: new Check(on, n.from) })])
          if (on) { const l = state.doc.lineAt(n.from); if (end < l.to) ranges.push([end, l.to, Decoration.mark({ class: 'cm-done' })]) }
        }
      }
    })
    const text = state.doc.sliceString(from, to)
    for (const m of text.matchAll(/\*\*([^*\n]*)\*\*/g)) {                  // "**bold **" while a space was just typed: still bold, still no stars
      const a = from + m.index, b = a + m[0].length; if (!m[1] || (m[1] === m[1].trim())) continue
      ranges.push([a, b, Decoration.mark({ class: 'cm-strong' })], [a, a + 2, hide], [b - 2, b, hide])
    }
    // [[wiki links]], @dates and $inline math$ are not Markdown syntax, so find them by pattern
    for (const m of text.matchAll(/\[\[(?!file:)([^\]\n]+)\]\]/g)) {
      const a = from + m.index, b = a + m[0].length
      ranges.push([a, b, Decoration.mark({ class: 'cm-wiki' })])
      if (!touches(state, act, a, b)) { ranges.push([a, a + 2, hide]); ranges.push([b - 2, b, hide]) }
    }
    for (const m of text.matchAll(/(^|\s)(@\d{4}-\d{2}-\d{2})/g)) {
      const a = from + m.index + m[1].length
      ranges.push([a, a + m[2].length, Decoration.mark({ class: 'cm-date' })])
    }
    for (const m of text.matchAll(/(^|[^$\\])\$([^$\n]+?)\$(?!\$)/g)) {
      const a = from + m.index + m[1].length
      ranges.push([a, a + m[2].length + 2, Decoration.mark({ class: 'cm-imath' })])
    }
  }
  const out = []
  for (const [pos, cls] of lineCls) out.push(Decoration.line({ class: cls }).range(pos))
  // replaced ranges must not overlap each other
  const reps = ranges.filter(r => r[2] === hide || r[2].spec.widget).sort((x, y) => x[0] - y[0] || y[1] - x[1])
  let end = -1
  for (const r of reps) { if (r[0] >= end && r[1] > r[0] || r[0] >= end && r[2].spec.widget) { out.push(r[2].range(r[0], r[1])); end = Math.max(end, r[1]) } }
  for (const r of ranges) if (!(r[2] === hide || r[2].spec.widget) && r[1] > r[0]) out.push(r[2].range(r[0], r[1]))
  try { return Decoration.set(out, true) } catch { return Decoration.none }
}

const livePlugin = ViewPlugin.fromClass(class {
  constructor(view) { this.decorations = inlineDecos(view) }
  update(u) {
    if (u.docChanged || u.viewportChanged || u.selectionSet || u.focusChanged || syntaxTree(u.state) !== syntaxTree(u.startState))
      this.decorations = inlineDecos(u.view)
  }
}, {
  decorations: v => v.decorations,
  provide: p => EditorView.atomicRanges.of(v => { const d = v.plugin(p)?.decorations; return d ? d.update({ filter: (a, b, x) => x === hide || !!x.spec.widget }) : Decoration.none })      // the cursor steps over what is hidden
})

/* ---------- formatting commands ---------- */
function wrap(view, before, after = before, ph = '') {
  const { from, to } = view.state.selection.main
  const sel = view.state.sliceDoc(from, to)
  if (sel.startsWith(before) && sel.endsWith(after) && sel.length >= before.length + after.length) {
    view.dispatch({ changes: { from, to, insert: sel.slice(before.length, sel.length - after.length) } }); return true
  }
  const text = sel || ph
  view.dispatch({ changes: { from, to, insert: before + text + after }, selection: { anchor: from + before.length, head: from + before.length + text.length } })
  return true
}
const PREFIX = /^(\s*)(#{1,6} |[-*+] \[[ xX]\] |[-*+] |\d+\. |> )?/, TASK = /^\s*[-*+] \[[ xX]\] /
const textStart = l => { const m = l.text.match(PREFIX); return m[2] ? l.from + m[0].length : l.from }      // where the words begin, after a tick box, bullet or heading mark
/* The cursor never stands in front of a tick box or a hidden mark: words typed there would break it. */
const behindMarks = EditorState.transactionFilter.of(tr => {
  if (!tr.selection && !tr.docChanged) return tr
  const r = tr.newSelection.main, at = r.empty ? textStart(tr.newDoc.lineAt(r.head)) : 0
  return r.head < at && r.empty ? [tr, { selection: { anchor: at }, sequential: true }] : tr
})
const stepBack = view => {                        // Left arrow at the first word: on to the line above
  const r = view.state.selection.main, l = view.state.doc.lineAt(r.head)
  if (!r.empty || l.number === 1 || r.head === l.from || r.head !== textStart(l)) return false
  view.dispatch({ selection: { anchor: l.from - 1 }, scrollIntoView: true }); return true
}
const joinNext = view => {                        // Delete at the end of a line pulls up the next line's words, not its mark
  const r = view.state.selection.main, l = view.state.doc.lineAt(r.head)
  if (!r.empty || r.head !== l.to || l.number === view.state.doc.lines) return false
  const to = textStart(view.state.doc.line(l.number + 1)); if (to === l.to + 1 || !l.length) return false
  view.dispatch({ changes: { from: l.to, to } }); return true
}
/** The Checklist button only ever adds: this line gets a box, or, if it has one, a new box opens below. Backspace removes one. */
const addTask = view => {
  const { state } = view, r = state.selection.main, l = state.doc.lineAt(r.head)
  if (!r.empty || !TASK.test(l.text)) return linePrefix(view, '- [ ] ')
  if (l.to === textStart(l)) return true                    // an empty box is already waiting
  const ins = '\n' + l.text.match(/^\s*/)[0] + '- [ ] '
  view.dispatch({ changes: { from: l.to, insert: ins }, selection: { anchor: l.to + ins.length }, scrollIntoView: true }); return true
}
function linePrefix(view, prefix) {
  const { state } = view, changes = []
  const seen = new Set()
  for (const r of state.selection.ranges) {
    for (let p = r.from; p <= r.to;) {
      const l = state.doc.lineAt(p)
      if (!seen.has(l.number)) {
        seen.add(l.number)
        const m = l.text.match(PREFIX), cur = m[2] || ''
        const next = cur === prefix ? '' : prefix          // same button again removes it
        changes.push({ from: l.from + m[1].length, to: l.from + m[1].length + cur.length, insert: next })
      }
      p = l.to + 1
    }
  }
  view.dispatch({ changes })
  return true
}
const MARKS = ['**', '~~', '*', '_']
const eraseMark = view => {                       // Backspace after something hidden takes the formatting away, not half of it
  const { state } = view, r = state.selection.main; if (!r.empty) return false
  const l = state.doc.lineAt(r.head), at = r.head - l.from, m = l.text.match(PREFIX), start = m[1].length + (m[2] || '').length
  if (m[2] && at > 0 && at <= start) { view.dispatch({ changes: { from: l.from + m[1].length, to: l.from + start } }); return true }
  const pic = EMBED.test(l.text.trim()) ? l : at === 0 && l.number > 1 && EMBED.test(state.doc.line(l.number - 1).text.trim()) ? state.doc.line(l.number - 1) : null
  if (pic) { view.dispatch({ changes: { from: pic.from, to: Math.min(state.doc.length, pic.to + 1) } }); return true }
  for (let n = syntaxTree(state).resolveInner(r.head, -1); n; n = n.parent) {
    if (!['StrongEmphasis', 'Emphasis', 'Strikethrough'].includes(n.name)) continue
    const k = MARKS.find(k => state.sliceDoc(n.from, n.from + k.length) === k && state.sliceDoc(n.to - k.length, n.to) === k).length
    if (r.head !== n.to && r.head !== n.from + k) continue
    if (r.head === n.to) { view.dispatch({ changes: n.to - n.from > 2 * k + 1 ? { from: n.to - k - 1, to: n.to - k } : { from: n.from, to: n.to } }); return true }      // the last letter of the bold word
    view.dispatch({ changes: [{ from: n.from, to: n.from + k }, { from: n.to - k, to: n.to }] }); return true
  }
  return false
}
const besidePicture = (view, from, to, text) => {   // typing next to a picture starts a new line
  const l = view.state.doc.lineAt(from); if (from !== to || !EMBED.test(l.text.trim())) return false
  const before = from === l.from; view.dispatch({ changes: { from: before ? l.from : l.to, insert: before ? text + '\n' : '\n' + text }, selection: { anchor: before ? l.from + text.length : l.to + 1 + text.length } }); return true
}
const continueList = view => {                     // Enter inside a list starts the next item
  const { state } = view, r = state.selection.main
  if (!r.empty) return false
  const l = state.doc.lineAt(r.head)
  const m = l.text.match(/^(\s*)([-*+] \[[ xX]\] |[-*+] |(\d+)\. |> )(.*)$/)
  if (!m || r.head < l.from + m[1].length + m[2].length) return false
  if (!m[4].trim() && !TASK.test(l.text)) { view.dispatch({ changes: { from: l.from, to: l.to, insert: '' } }); return true }   // an empty bullet ends the list; a tick box always stays, and Enter gives one more
  let next = m[2]
  if (/\[[xX]\]/.test(next)) next = next.replace(/\[[xX]\]/, '[ ]')
  if (m[3]) next = (+m[3] + 1) + '. '
  view.dispatch({ changes: { from: r.head, insert: '\n' + m[1] + next }, selection: { anchor: r.head + 1 + m[1].length + next.length } })
  return true
}

const theme = EditorView.theme({
  '&': { background: 'transparent', color: 'inherit', fontSize: 'var(--body-size)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--font-body)', lineHeight: '1.65', overflow: 'visible' },
  '.cm-content': { padding: '6px 2px 24vh', caretColor: 'var(--accent)' },
  '.cm-line': { padding: '0 2px' },
  '.cm-cursor': { borderLeftColor: 'var(--accent)', borderLeftWidth: '2px' }
})

/* Undo belongs to the page (typing and drawing in one list), so the editor only passes it on. */
const outside = cb => {
  const undo = () => { cb.current.onUndo(); return true }, redo = () => { cb.current.onRedo(); return true }
  return [keymap.of([{ key: 'Mod-z', run: undo, shift: redo, preventDefault: true }, { key: 'Mod-y', run: redo, preventDefault: true }]),
    EditorView.domEventHandlers({ beforeinput: e => { const f = { historyUndo: undo, historyRedo: redo }[e.inputType]; if (!f) return false; e.preventDefault(); return f() } })]
}

const LiveEditor = forwardRef(function LiveEditor({ value, onChange, files, placeholder, onDropFiles, onPasteFiles, onDropLink, onCaret, onUndo, onRedo }, ref) {
  const host = useRef(null), view = useRef(null), cb = useRef({})
  cb.current = { onChange, onDropFiles, onPasteFiles, onDropLink, onCaret, onUndo, onRedo }

  useEffect(() => {
    const v = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value || '',
        extensions: [
          onUndo ? outside(cb) : history(), EditorView.lineWrapping, theme,
          markdown({ base: markdownLanguage, addKeymap: false }),      // its own Enter and Backspace rules took tick boxes away
          filesField, focusField, blocks, livePlugin,
          EditorView.focusChangeEffect.of((_, focusing) => focusEffect.of(focusing)),
          cmPlaceholder(placeholder || ''), EditorView.inputHandler.of(besidePicture), behindMarks,
          keymap.of([
            { key: 'Enter', run: continueList },
            { key: 'Backspace', run: eraseMark },
            { key: 'Delete', run: joinNext },
            { key: 'ArrowLeft', run: stepBack },
            { key: 'Mod-b', run: v => wrap(v, '**', '**', 'bold') },
            { key: 'Mod-i', run: v => wrap(v, '*', '*', 'italic') },
            ...defaultKeymap, ...historyKeymap, indentWithTab
          ]),
          EditorView.updateListener.of(u => {
            if (u.docChanged) cb.current.onChange?.(u.state.doc.toString())
            if ((u.docChanged || u.selectionSet) && u.view.hasFocus) u.view.requestMeasure({ read: v => v.coordsAtPos(v.state.selection.main.head), write: r => r && cb.current.onCaret?.(r) })
          }),
          EditorView.domEventHandlers({
            drop: (e, v) => {
              const fs = [...(e.dataTransfer?.files || [])]
              if (fs.length) { e.preventDefault(); cb.current.onDropFiles?.(fs); return true }
              const url = safeUrl((e.dataTransfer?.getData('text/uri-list') || '').split('\n')[0])
              if (url && cb.current.onDropLink) {
                e.preventDefault()
                const pos = v.posAtCoords({ x: e.clientX, y: e.clientY })
                if (pos != null) v.dispatch({ selection: { anchor: pos } })
                cb.current.onDropLink(url, e.dataTransfer.getData('text/plain')); return true
              }
              return false
            },
            paste: e => { const fs = [...(e.clipboardData?.files || [])]; if (fs.length) { e.preventDefault(); cb.current.onPasteFiles?.(fs); return true } return false }
          }),
          EditorView.contentAttributes.of({ spellcheck: 'true', autocapitalize: 'sentences', 'aria-label': 'Note text' })
        ]
      })
    })
    view.current = v
    return () => v.destroy()
  }, []) // eslint-disable-line

  // changes made elsewhere (scan, task toggled in Read mode, undo from another device...)
  useEffect(() => {
    const v = view.current
    if (!v) return
    const cur = v.state.doc.toString(), next = value || ''
    if (cur !== next) {
      let a = 0, b = 0; const most = Math.min(cur.length, next.length)                                   // only the part that differs, so the cursor and the rest stay where they are
      while (a < most && cur[a] === next[a]) a++
      while (b < most - a && cur[cur.length - 1 - b] === next[next.length - 1 - b]) b++
      v.dispatch({ changes: { from: a, to: cur.length - b, insert: next.slice(a, next.length - b) } })
    }
  }, [value])
  useEffect(() => { view.current?.dispatch({ effects: setFiles.of(files || {}) }) }, [files])

  useImperativeHandle(ref, () => ({
    wrap: (b, a, ph) => { const v = view.current; wrap(v, b, a, ph); v.focus() },
    line: prefix => { const v = view.current; prefix === '- [ ] ' ? addTask(v) : linePrefix(v, prefix); v.focus() },
    insert: text => {
      const v = view.current, { from, to } = v.state.selection.main
      v.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length } }); v.focus()
    },
    insertBlock: text => {            // on its own line(s)
      const v = view.current, { from, to } = v.state.selection.main
      const before = from > 0 && v.state.sliceDoc(from - 1, from) !== '\n' ? '\n' : ''
      const ins = before + text + '\n'
      v.dispatch({ changes: { from, to, insert: ins }, selection: { anchor: from + ins.length } }); v.focus()
    },
    posAt: (node, offset) => view.current.posAtDOM(node, offset),
    focus: () => view.current?.focus(),
    focusEnd: () => { const v = view.current; v.dispatch({ selection: { anchor: v.state.doc.length } }); v.focus() },
    task: () => {                     // one more tick box at the end
      const v = view.current, last = v.state.doc.line(v.state.doc.lines), ins = /^\s*- \[ \] ?$/.test(last.text) ? '' : (last.text.trim() ? '\n' : '') + '- [ ] '
      v.dispatch({ changes: { from: last.to, insert: ins }, selection: { anchor: last.to + ins.length } }); v.focus()
    },
    measure: () => view.current?.requestMeasure()
  }), [])

  return <div className="live-editor" ref={host} />
})

export default LiveEditor
