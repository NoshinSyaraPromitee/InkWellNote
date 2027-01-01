import React, { useEffect, useRef, useSyncExternalStore } from 'react'
import { X } from 'lucide-react'
import { passTime, toasts, undoToast } from '../lib/toast'

const SHOWN = 3
export default function Toasts() {
  const list = useSyncExternalStore(toasts.sub, toasts.get), box = useRef(null), more = list.length - SHOWN
  useEffect(() => toasts.clear, [])                                        // locking the app must not leave a note's title on screen
  const any = list.length > 0
  useEffect(() => {                                                        // waits while you point at it, tab into it, or look at another window
    if (!any) return
    const t = setInterval(() => { if (!document.hidden && !box.current.matches(':hover,:focus-within')) passTime(250) }, 250)
    return () => clearInterval(t)
  }, [any])
  return <div ref={box} className="toasts" role="status">
    {more > 0 && <small>+{more} more</small>}
    {list.slice(-SHOWN).map(t => <div key={t.id} className="toast">
      <span>{t.text}</span>{t.n > 1 && <b key={t.n}>&times;{t.n}</b>}
      {t.undos.length > 0 && <button className="undo" onClick={() => undoToast(t)}>Undo</button>}
      <button onClick={() => toasts.drop(t)} aria-label="Dismiss"><X size={18} /></button>
    </div>)}
  </div>
}
