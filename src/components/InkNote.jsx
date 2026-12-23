import React, { useState } from 'react'
import { Type, Sigma, FileDown } from 'lucide-react'
import { InkLayer, InkToolbar, useInkTools, useStrokeHistory, strokesToSvg } from './Ink'
import { recognizeStrokes, toLatex } from '../lib/ocr'
import { loader } from '../lib/loader'

const W = 1000

export default function InkNote({ note, update }) {
  const t = useInkTools()
  const strokes = note.ink?.strokes || []
  const set = s => update({ ink: { ...note.ink, strokes: s } })
  const h = useStrokeHistory(strokes, set)
  const [paper, setPaper] = useState(note.ink?.paper || 'lines')
  const [msg, setMsg] = useState('')
  const maxY = strokes.reduce((m, s) => Math.max(m, ...s.pts.map(p => p[1])), 0)
  const height = Math.max(1400, Math.ceil((maxY + 600) / 200) * 200)

  const convert = async math => {
    try {
      const txt = await loader.run('Reading your handwriting', () => recognizeStrokes(strokes, p => loader.label(p < 100 ? `Getting the handwriting reader ${p}%` : 'Reading your handwriting')))
      update(n => ({ body: (n.body ? n.body + '\n' : '') + (math ? `$$ ${toLatex(txt)} $$` : txt), ocrText: txt }))
      setMsg(txt ? 'Added to the text panel below.' : 'Nothing recognised.')
    } catch (e) { setMsg('Failed: ' + e.message) }
  }
  const exportSvg = () => {
    const svg = strokesToSvg(strokes); if (!svg) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })); a.download = note.title + '.svg'; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 3000)
  }
  return (
    <div className="ink-note">
      <InkToolbar {...t} onUndo={h.undo} onRedo={h.redo} onClear={() => confirm('Clear the page?') && h.commit([])}>
        <span className="sep" />
        <select value={paper} onChange={e => { setPaper(e.target.value); update({ ink: { ...note.ink, paper: e.target.value } }) }}>
          <option value="lines">Lined</option><option value="grid">Grid</option><option value="dots">Dots</option><option value="plain">Plain</option>
        </select>
        <button className="txt" onClick={() => convert(false)}><Type size={16} /> To text</button>
        <button className="txt" onClick={() => convert(true)}><Sigma size={16} /> To math</button>
        <button onClick={exportSvg} title="Export SVG"><FileDown size={18} /></button>
      </InkToolbar>
      {msg && <div className="hint">{msg}</div>}
      <div className="ink-page-wrap">
        <InkLayer strokes={strokes} commit={h.commit} tool={t.tool} color={t.color} size={t.size}
          width={W} height={height} className={'ink-page ' + paper + '-bg'} />
      </div>
      <label className="ink-text-label">Converted / typed text</label>
      <textarea className="ink-text" value={note.body || ''} onChange={e => update({ body: e.target.value })} placeholder="Recognised text appears here (editable)..." />
    </div>)
}