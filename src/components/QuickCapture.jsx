/* Quick capture: type it, or write it with the pen. Handwriting is saved as ink, or turned into text on request. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { X, Zap, ListChecks, Type, PenLine, Pen, Eraser, Undo2, Redo2, WandSparkles } from 'lucide-react'
import { InkLayer, penState, useStrokeHistory } from './Ink'
import { recognizeStrokes } from '../lib/ocr'

const RUB = { kinds: { pen: true }, whole: true, size: 28 }
const lastWay = () => { try { return localStorage.getItem('inkwell-quick') } catch { return null } }

export default function QuickCapture({ onSave, onClose, initialChecklist, dark }) {
  const [text, setText] = useState(initialChecklist ? '- [ ] ' : '')
  const [way, setW] = useState(() => initialChecklist ? 'type' : lastWay() || (penState.seen ? 'write' : 'type'))
  const setWay = w => { setW(w); try { localStorage.setItem('inkwell-quick', w) } catch { /* private mode */ } }
  const [strokes, setStrokes] = useState([]), { commit, undo, redo } = useStrokeHistory(strokes, setStrokes)
  const [tool, setTool] = useState('pen'), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)
  const box = useRef(null), [pad, setPad] = useState(null)               // measured once, so turning the tablet never moves the ink
  useLayoutEffect(() => { if (way === 'write' && !pad) setPad({ w: box.current.clientWidth, h: Math.round(Math.max(240, Math.min(460, innerHeight * .48))) }) }, [way, pad])
  const full = text.replace(/- \[ \]/g, '').trim() || strokes.length

  const keep = useRef(null); keep.current = () => full && onSave(text, strokes, pad)
  useEffect(() => {                                                       // the app is about to lock: save what is here instead of losing it
    const f = e => { if (e.detail !== 'hidden') keep.current() }
    addEventListener('inkwell-flush', f); return () => removeEventListener('inkwell-flush', f)
  }, [])

  const toText = async () => {
    setBusy(true); setMsg('Reading...')
    try {
      const t = (await recognizeStrokes(strokes, p => setMsg(p < 100 ? `Loading the handwriting reader ${p}%` : 'Reading...'))).trim()
      if (t) { setText(x => x + (x && !x.endsWith('\n') && !x.endsWith('- [ ] ') ? '\n' : '') + t); commit([]); setMsg(''); setWay('type') }
      else setMsg("Couldn't read that. Your ink is kept - try writing a little larger.")
    } catch (e) { setMsg('Reading failed. Your ink is kept. ' + e.message) }
    setBusy(false)
  }
  return (
    <div className="modal-back" onPointerDown={e => { if (e.target === e.currentTarget && !full) onClose() }}>
      <div className={'modal paper quick ' + way}>
        <div className="row"><h2><Zap size={20} /> Quick capture</h2><span className="grow" />
          <span className="seg">{[['type', Type, 'Type'], ['write', PenLine, 'Write']].map(([k, I, label]) => <button key={k} className={way === k ? 'on' : ''} aria-pressed={way === k} disabled={busy} onClick={() => setWay(k)}><I size={17} /> {label}</button>)}</span>
          <button onClick={onClose} aria-label="Close"><X /></button></div>
        {way === 'type'
          ? <textarea autoFocus value={text} maxLength={20000} onChange={e => setText(e.target.value)} placeholder="Jot it down before it slips away..."
            onKeyDown={e => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) onSave(text, strokes, pad)
              if (e.key === 'Enter' && !e.ctrlKey) {
                const line = text.slice(0, e.target.selectionStart).split('\n').pop()
                if (/^- \[ \] ./.test(line)) { e.preventDefault(); const p = e.target.selectionStart; setText(text.slice(0, p) + '\n- [ ] ' + text.slice(p)) }
              }
            }} />
          : <div ref={box} className="quick-pad lines-bg" style={pad && { aspectRatio: `${pad.w} / ${pad.h}` }}>
            {pad && <InkLayer strokes={strokes} commit={commit} tool={tool} color={dark ? '#f3efe6' : '#1d1a16'} size={4} width={pad.w} height={pad.h} enabled={!busy} eraser={RUB} />}
            {!strokes.length && <span>Write here with your pen or finger</span>}
          </div>}
        {msg && <p className="quick-msg" role="status">{msg}</p>}
        <div className="row">
          {way === 'type'
            ? <button className="btn" onClick={() => setText(t => t + (t && !t.endsWith('\n') ? '\n' : '') + '- [ ] ')}><ListChecks size={16} /> Checklist item</button>
            : <>
              <span className="seg"><button className={tool === 'pen' ? 'on' : ''} onClick={() => setTool('pen')} title="Pen"><Pen size={18} /></button><button className={tool === 'eraser' ? 'on' : ''} onClick={() => setTool('eraser')} title="Eraser"><Eraser size={18} /></button></span>
              <button onClick={undo} disabled={busy} title="Undo"><Undo2 size={19} /></button><button onClick={redo} disabled={busy} title="Redo"><Redo2 size={19} /></button>
              <button className="btn" disabled={busy || !strokes.length} onClick={toText}><WandSparkles size={16} /> To text</button>
            </>}
          <span className="grow" />
          <button className="btn primary" disabled={busy || !full} onClick={() => onSave(text, strokes, pad)}>Save</button>
        </div>
      </div>
    </div>)
}
