/* The bar above a canvas: one button folds the whole thing away, and the way back always stays. */
import React, { useEffect, useState } from 'react'
import { ArrowLeft, ChevronDown, ChevronUp, Maximize, ZoomIn, ZoomOut } from 'lucide-react'

const KEY = 'inkwell-bar'
export default function CanvasTop({ head, close, children, barRef }) {
  const [open, setOpen] = useState(() => { try { return localStorage.getItem(KEY) !== 'shut' } catch { return true } })
  useEffect(() => { dispatchEvent(new CustomEvent('inkwell-scene', { detail: false })); return () => { dispatchEvent(new CustomEvent('inkwell-scene', { detail: true })) } }, [])      // the 3D scene is covered: let it rest
  const flip = () => { setOpen(!open); try { localStorage.setItem(KEY, open ? 'shut' : 'open') } catch { /* private mode */ } }
  return <div className={'cv-top' + (open ? '' : ' shut')} ref={barRef}>
    {open ? <>{head}<div className="cv-tools">{children}</div></> : <button className="icon" onClick={close} title="Back"><ArrowLeft /></button>}
    <button className="cv-fold" onClick={flip} aria-expanded={open} title={open ? 'Hide the toolbar' : 'Show the toolbar'}>{open ? <ChevronUp size={20} /> : <ChevronDown size={22} />}</button>
  </div>
}
export const ZoomBar = ({ z, zoomBy, home, fit }) => <div className="cv-zoom">
  <button onClick={() => zoomBy(1 / 1.25)} title="Zoom out"><ZoomOut size={18} /></button>
  <button onClick={home} title="Back to the start">{Math.round(z * 100)}%</button>
  <button onClick={() => zoomBy(1.25)} title="Zoom in"><ZoomIn size={18} /></button>
  <button onClick={fit} title="Show everything"><Maximize size={18} /></button>
</div>
