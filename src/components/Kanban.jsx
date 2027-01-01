import React, { useState } from 'react'
import { Plus, Trash2, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { uid } from '../lib/db'
import { toast } from '../lib/toast'

export default function Kanban({ note, update }) {
  const cols = note.kanban.columns
  const set = columns => update({ kanban: { columns } })
  const [drag, setDrag] = useState(null)

  const editCol = (ci, patch) => set(cols.map((c, i) => i === ci ? { ...c, ...patch } : c))
  const editCard = (ci, id, patch) => editCol(ci, { cards: cols[ci].cards.map(k => k.id === id ? { ...k, ...patch } : k) })
  const moveCard = (from, id, to, beforeId) => {
    if (to < 0 || to >= cols.length) return
    const card = cols[from].cards.find(k => k.id === id)
    const next = cols.map(c => ({ ...c, cards: c.cards.filter(k => k.id !== id) }))
    const tgt = next[to].cards
    const idx = beforeId ? tgt.findIndex(k => k.id === beforeId) : -1
    idx < 0 ? tgt.push(card) : tgt.splice(idx, 0, card)
    set(next)
  }
  return (
    <div className="kanban">
      {cols.map((c, ci) => (
        <div key={c.id} className="kcol" onDragOver={e => e.preventDefault()}
          onDrop={() => drag && moveCard(drag.ci, drag.id, ci)}>
          <div className="kcol-head">
            <input aria-label="Column name" value={c.title} onChange={e => editCol(ci, { title: e.target.value })} />
            <span className="count">{c.cards.length}</span>
            <button aria-label={'Delete column ' + c.title} onClick={() => { set(cols.filter((_, i) => i !== ci)); toast('Column deleted', () => update(n => ({ kanban: { columns: n.kanban.columns.toSpliced(ci, 0, c) } }))) }}><X size={14} /></button>
          </div>
          {c.cards.map(k => (
            <div key={k.id} className="kcard paper-card" draggable onDragStart={() => setDrag({ ci, id: k.id })}
              onDragOver={e => e.preventDefault()} onDrop={e => { e.stopPropagation(); drag && moveCard(drag.ci, drag.id, ci, k.id); setDrag(null) }}>
              <textarea aria-label="Card text" value={k.text} rows={2} onChange={e => editCard(ci, k.id, { text: e.target.value })} />
              <div className="kcard-foot">
                <input type="date" aria-label="Due date" value={k.due || ''} onChange={e => editCard(ci, k.id, { due: e.target.value })} />
                <button aria-label="Move card left" onClick={() => moveCard(ci, k.id, ci - 1)}><ChevronLeft size={14} /></button>
                <button aria-label="Move card right" onClick={() => moveCard(ci, k.id, ci + 1)}><ChevronRight size={14} /></button>
                <button aria-label="Delete card" onClick={() => { editCol(ci, { cards: c.cards.filter(x => x.id !== k.id) }); toast('Card deleted', () => update(n => ({ kanban: { columns: n.kanban.columns.map(x => x.id === c.id ? { ...x, cards: x.cards.toSpliced(c.cards.indexOf(k), 0, k) } : x) } }))) }}><Trash2 size={14} /></button>
              </div>
            </div>))}
          <button className="add-card" onClick={() => editCol(ci, { cards: [...c.cards, { id: uid(), text: '' }] })}><Plus size={14} /> Add card</button>
        </div>))}
      <button className="kcol add-col" onClick={() => set([...cols, { id: uid(), title: 'New column', cards: [] }])}><Plus /> Column</button>
    </div>)
}
