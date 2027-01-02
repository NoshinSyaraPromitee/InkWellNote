/* The bar above a canvas: one button folds the whole thing away, and the way back always stays. */
import React, { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronDown, ChevronUp, Maximize, Redo2, Undo2, ZoomIn, ZoomOut } from 'lucide-react'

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

/* Undo and Redo have their own place, so they stay put when the toolbar folds, and rise above an on-screen keyboard. */
const FIELD = 'input:not([type=range]),textarea,select,[contenteditable=true]', keep = e => e.preventDefault()      // keep: the text you are typing in stays active
export function UndoBar({ h }) {
  const box = useRef(null), latest = useRef(h); latest.current = h
  useEffect(() => {
    const key = e => {
      const k = e.key.toLowerCase(); if (!(e.ctrlKey || e.metaKey) || e.altKey || !'zy'.includes(k) || e.defaultPrevented || e.target.closest?.(FIELD)) return
      e.preventDefault(); k === 'y' || e.shiftKey ? latest.current.redo() : latest.current.undo()
    }
    const v = window.visualViewport, lift = () => { box.current.style.translate = `0 ${-Math.max(0, v.scale > 1.01 ? 0 : innerHeight - v.height - v.offsetTop)}px` }
    addEventListener('keydown', key); v?.addEventListener('resize', lift); v?.addEventListener('scroll', lift)
    return () => { removeEventListener('keydown', key); v?.removeEventListener('resize', lift); v?.removeEventListener('scroll', lift) }
  }, [])
  return <div ref={box} className="cv-undo" role="group" aria-label="Undo and redo" onMouseDown={keep}>
    <button onClick={h.undo} aria-disabled={!h.canUndo} title="Undo"><Undo2 size={20} /></button>
    <button onClick={h.redo} aria-disabled={!h.canRedo} title="Redo"><Redo2 size={20} /></button>
  </div>
}
