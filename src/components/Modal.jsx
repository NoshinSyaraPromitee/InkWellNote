import React, { useEffect, useRef, useState } from 'react'

/* A dialog: Esc or a tap outside closes it, Tab stays inside, and focus goes back where it was. */
export default function Modal({ label, className = '', onClose, children }) {
  const box = useRef(null), close = useRef(onClose), [from] = useState(() => document.activeElement)
  close.current = onClose
  useEffect(() => {
    if (!box.current.contains(document.activeElement)) box.current.focus()
    const key = e => {
      if (e.key === 'Escape') { e.stopPropagation(); return close.current() }
      if (e.key !== 'Tab') return
      const all = [...box.current.querySelectorAll('button:not(:disabled),input,textarea,select,a[href]')], end = e.shiftKey ? all[0] : all.at(-1)
      if (document.activeElement === end || document.activeElement === box.current && e.shiftKey) { e.preventDefault(); (e.shiftKey ? all.at(-1) : all[0])?.focus() }
    }
    addEventListener('keydown', key, true)
    return () => { removeEventListener('keydown', key, true); if (from?.isConnected) from.focus() }
  }, []) // eslint-disable-line
  return <div className="modal-back" onPointerDown={e => { if (e.target === e.currentTarget) onClose() }}>
    <div ref={box} className={'modal paper ' + className} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>{children}</div>
  </div>
}
