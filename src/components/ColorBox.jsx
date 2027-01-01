/* One box for the pen colour. A tap opens recent colours, a few basics and the custom picker. */
import React, { useRef, useState } from 'react'
import { Pipette } from 'lucide-react'
import { fromDark, penColor, toDark } from '../lib/ink'

const BASIC = ['#1d1a16', '#6b7280', '#a5161b', '#e8590c', '#b8860b', '#2f7a3b', '#0f8b8d', '#2b4c9b', '#7b3fa0', '#d6457a']
const KEY = 'inkwell-colors'
const load = () => { try { const l = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(l) ? l.filter(c => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 10) : [] } catch { return [] } }

export default function ColorBox({ color, setColor }) {
  const box = useRef(null), pop = useRef(null), [recent, setRecent] = useState(load)
  const keep = c => { const l = [c, ...load().filter(x => x !== c)].slice(0, 10); setRecent(l); try { localStorage.setItem(KEY, JSON.stringify(l)) } catch { /* private mode */ } }
  const toggle = e => {
    if (e.newState !== 'open') { if (color !== recent[0]) keep(color); return }      // a custom colour is remembered once, when the panel closes
    const b = box.current.getBoundingClientRect(), p = pop.current
    p.style.left = Math.max(8, Math.min(b.left, innerWidth - p.offsetWidth - 8)) + 'px'
    p.style.top = (b.bottom + 8 + p.offsetHeight > innerHeight ? Math.max(8, b.top - p.offsetHeight - 8) : b.bottom + 8) + 'px'
  }
  const dark = () => box.current && getComputedStyle(box.current).getPropertyValue('--ink-b').trim()
  const pick = c => { setColor(c); keep(c); pop.current.hidePopover() }
  const row = (name, list) => list.length > 0 && <><small>{name}</small><div className="cb-row">{list.map(c => <button key={c} type="button" className={c === color ? 'on' : ''} style={{ background: penColor(c) }} onClick={() => pick(c)} aria-label={'Colour ' + c} />)}</div></>
  return <>
    <button ref={box} type="button" className="color-box" style={{ background: penColor(color) }} onClick={() => pop.current.togglePopover()} title="Pen colour" aria-label={'Pen colour ' + color} />
    <div ref={pop} popover="auto" className="color-pop" onToggle={toggle}>
      {row('Recent', recent)}{row('Basic', BASIC)}
      <label className="cb-custom"><Pipette size={17} /> Custom colour<input type="color" value={dark() ? toDark(color) : color} onChange={e => setColor(dark() ? fromDark(e.target.value) : e.target.value)} /></label>
    </div>
  </>
}
