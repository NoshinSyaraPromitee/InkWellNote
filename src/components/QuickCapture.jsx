/* Quick capture: type it, or write it with the pen. Handwriting is saved as ink, or turned into text on request. */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { X, Zap, ListChecks, Type, PenLine, Pen, Eraser, Undo2, Redo2, WandSparkles } from 'lucide-react'
import { InkLayer, penState, useStrokeHistory } from './Ink'
import { recognizeStrokes } from '../lib/ocr'
import { quote } from '../lib/quotes'
import Modal from './Modal'
import LiveEditor from './LiveEditor'

const RUB = { kinds: { pen: true }, whole: true, size: 28 }
const lastWay = () => { try { return localStorage.getItem('inkwell-quick') } catch { return null } }

export default function QuickCapture({ onSave, onClose, initialChecklist }) {
  const [text, setText] = useState(initialChecklist ? '- [ ] ' : '')
  const [way, setW] = useState(() => initialChecklist ? 'type' : lastWay() || (penState.seen ? 'write' : 'type'))
  const setWay = w => { setW(w); try { localStorage.setItem('inkwell-quick', w) } catch { /* private mode */ } }
  const [strokes, setStrokes] = useState([]), { commit, undo, redo, canUndo, canRedo } = useStrokeHistory(strokes, setStrokes)
  const [tool, setTool] = useState('pen'), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)
  const ed = useRef(null); useEffect(() => { if (way === 'type') ed.current?.focusEnd() }, [way])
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
    <Modal label="Quick capture" className={'quick ' + way} onClose={() => { if (!full) onClose() }}>
        <div className="row"><h2><Zap size={20} /> Quick capture</h2><span className="grow" />
          <span className="seg">{[['type', Type, 'Type'], ['write', PenLine, 'Write']].map(([k, I, label]) => <button key={k} className={way === k ? 'on' : ''} aria-pressed={way === k} disabled={busy} onClick={() => setWay(k)}><I size={17} /> {label}</button>)}</span>
          <button onClick={onClose} aria-label="Close"><X /></button></div>
        {way === 'type'
          ? <div className="quick-type" onKeyDownCapture={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.stopPropagation(); if (full) onSave(text, strokes, pad) } }}><LiveEditor ref={ed} value={text} onChange={setText} placeholder={quote()} /></div>
          : <div ref={box} className="quick-pad lines-bg" style={pad && { aspectRatio: `${pad.w} / ${pad.h}` }}>
            {pad && <InkLayer strokes={strokes} commit={commit} tool={tool} color="#1d1a16" size={4} width={pad.w} height={pad.h} enabled={!busy} eraser={RUB} />}
            {!strokes.length && <span>{quote()}</span>}
          </div>}
        {msg && <p className="quick-msg" role="status">{msg}</p>}
        <div className="row">
          {way === 'type'
            ? <button className="btn" onClick={() => ed.current.task()}><ListChecks size={16} /> Checklist item</button>
            : <>
              <span className="seg"><button className={tool === 'pen' ? 'on' : ''} onClick={() => setTool('pen')} title="Pen"><Pen size={18} /></button><button className={tool === 'eraser' ? 'on' : ''} onClick={() => setTool('eraser')} title="Eraser"><Eraser size={18} /></button></span>
              <button onClick={undo} disabled={busy || !canUndo} title="Undo"><Undo2 size={19} /></button><button onClick={redo} disabled={busy || !canRedo} title="Redo"><Redo2 size={19} /></button>
              <button className="btn" disabled={busy || !strokes.length} onClick={toText}><WandSparkles size={16} /> To text</button>
            </>}
          <span className="grow" />
          <button className="btn primary" disabled={busy || !full} onClick={() => onSave(text, strokes, pad)}>Save</button>
        </div>
    </Modal>)
}
