import React, { useState } from 'react'
import { Plus, Trash2, ArrowUpDown } from 'lucide-react'
import { uid } from '../lib/db'
import { safeUrl } from '../lib/safe'
import { toast } from '../lib/toast'

const TYPES = ['text', 'number', 'checkbox', 'date', 'select', 'url']

export default function TableNote({ note, update }) {
  const { columns, rows } = note.table
  const set = patch => update({ table: { ...note.table, ...patch } })
  const [sort, setSort] = useState(null)
  const [filter, setFilter] = useState('')

  const setCell = (rid, cid, v) => set({ rows: rows.map(r => r.id === rid ? { ...r, cells: { ...r.cells, [cid]: v } } : r) })
  const setCol = (cid, patch) => set({ columns: columns.map(c => c.id === cid ? { ...c, ...patch } : c) })

  let view = rows.filter(r => !filter || Object.values(r.cells || {}).join(' ').toLowerCase().includes(filter.toLowerCase()))
  if (sort) view = [...view].sort((a, b) => {
    const x = a.cells?.[sort.id] ?? '', y = b.cells?.[sort.id] ?? ''
    const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))
    return sort.dir * r
  })

  const cell = (r, c) => {
    const v = r.cells?.[c.id]
    if (c.type === 'checkbox') return <input aria-label={c.name} type="checkbox" checked={!!v} onChange={e => setCell(r.id, c.id, e.target.checked)} />
    if (c.type === 'number') return <input aria-label={c.name} type="number" value={v ?? ''} onChange={e => setCell(r.id, c.id, e.target.value === '' ? '' : +e.target.value)} />
    if (c.type === 'date') return <input aria-label={c.name} type="date" value={v || ''} onChange={e => setCell(r.id, c.id, e.target.value)} />
    if (c.type === 'select') return (
      <select aria-label={c.name} value={v || ''} onChange={e => setCell(r.id, c.id, e.target.value)}>
        <option value="" />{(c.options || []).map(o => <option key={o}>{o}</option>)}
      </select>)
    if (c.type === 'url') {
      const href = safeUrl(v)
      return <span className="url-cell"><input aria-label={c.name} value={v || ''} onChange={e => setCell(r.id, c.id, e.target.value)} />{href && <a href={href} target="_blank" rel="noopener noreferrer">open</a>}</span>
    }
    return <input aria-label={c.name} value={v || ''} onChange={e => setCell(r.id, c.id, e.target.value)} />
  }

  return (
    <div className="table-note">
      <div className="toolbar">
        <input aria-label="Filter rows" className="filter" placeholder="Filter rows..." value={filter} onChange={e => setFilter(e.target.value)} />
        <button className="txt" onClick={() => set({ rows: [...rows, { id: uid(), cells: {} }] })}><Plus size={16} /> Row</button>
        <button className="txt" onClick={() => set({ columns: [...columns, { id: uid(), name: 'Column', type: 'text' }] })}><Plus size={16} /> Column</button>
      </div>
      <div className="table-scroll">
        <table className="db">
          <thead><tr>
            {columns.map(c => <th key={c.id}>
              <div className="th">
                <input aria-label="Column name" value={c.name} onChange={e => setCol(c.id, { name: e.target.value })} />
                <button aria-label={'Sort by ' + c.name} onClick={() => setSort(s => ({ id: c.id, dir: s?.id === c.id ? -s.dir : 1 }))}><ArrowUpDown size={13} /></button>
              </div>
              <div className="th-meta">
                <select aria-label="Column type" value={c.type} onChange={e => setCol(c.id, { type: e.target.value })}>{TYPES.map(t => <option key={t}>{t}</option>)}</select>
                {c.type === 'select' && <input aria-label="Choices, separated by commas" className="opts" placeholder="a, b, c" defaultValue={(c.options || []).join(', ')}
                  onBlur={e => setCol(c.id, { options: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })} />}
                <button aria-label={'Delete column ' + c.name} onClick={() => { set({ columns: columns.filter(x => x.id !== c.id) }); toast('Column deleted', () => update(n => ({ table: { ...n.table, columns: n.table.columns.toSpliced(columns.indexOf(c), 0, c) } }))) }}><Trash2 size={12} /></button>
              </div>
            </th>)}
            <th />
          </tr></thead>
          <tbody>
            {view.map(r => <tr key={r.id}>
              {columns.map(c => <td key={c.id}>{cell(r, c)}</td>)}
              <td><button aria-label="Delete row" onClick={() => { set({ rows: rows.filter(x => x.id !== r.id) }); toast('Row deleted', () => update(n => ({ table: { ...n.table, rows: n.table.rows.toSpliced(rows.indexOf(r), 0, r) } }))) }}><Trash2 size={14} /></button></td>
            </tr>)}
          </tbody>
          <tfoot><tr>
            {columns.map(c => <td key={c.id} className="sum">
              {c.type === 'number' && 'Sum ' + view.reduce((s, r) => s + (+r.cells?.[c.id] || 0), 0)}
              {c.type === 'checkbox' && view.filter(r => r.cells?.[c.id]).length + '/' + view.length}
            </td>)}<td />
          </tr></tfoot>
        </table>
      </div>
    </div>)
}
