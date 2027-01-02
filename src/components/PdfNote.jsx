import React, { useEffect, useRef, useState } from 'react'
import { getFileBytes } from '../lib/db'
import { openPdf } from '../lib/pdf'
import { UndoBar } from './CanvasTop'
import { InkLayer, InkToolbar, useInkTools, useStrokeHistory } from './Ink'

const W = 1000

function Page({ doc, num, strokes, commit, t }) {
  const canvas = useRef(null)
  const [h, setH] = useState(1294)
  const [vis, setVis] = useState(false)
  const box = useRef(null)
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setVis(true), { rootMargin: '600px' })
    io.observe(box.current); return () => io.disconnect()
  }, [])
  useEffect(() => {
    if (!vis) return
    let task
    doc.getPage(num).then(page => {
      const vp1 = page.getViewport({ scale: 1 })
      const scale = (W / vp1.width) * Math.min(2, window.devicePixelRatio || 1)
      const vp = page.getViewport({ scale })
      const c = canvas.current
      c.width = vp.width; c.height = vp.height
      setH(W * vp1.height / vp1.width)
      task = page.render({ canvasContext: c.getContext('2d'), viewport: vp, canvas: c })
    })
    return () => task?.cancel?.()
  }, [vis, doc, num])
  return (
    <div className="pdf-page" ref={box} style={{ aspectRatio: `${W} / ${h}` }}>
      <canvas ref={canvas} role="img" aria-label={'PDF page ' + num} />
      <InkLayer strokes={strokes} commit={commit} tool={t.tool} kind={t.kind} color={t.color} size={t.size} eraser={t.eraser} shape={t.shape} width={W} height={h} className="pdf-ink" />
      <span className="page-num">{num}</span>
    </div>)
}

export default function PdfNote({ note, update }) {
  const t = useInkTools()
  const [doc, setDoc] = useState(null)
  const [err, setErr] = useState('')
  const ann = note.pdf?.ann || {}
  const h = useStrokeHistory(ann, a => update(n => ({ pdf: { ...n.pdf, ann: a } })))
  useEffect(() => {
    let alive = true, d0
    getFileBytes(note.pdf.fileId).then(b => b ? openPdf(b) : Promise.reject(new Error('PDF file missing')))
      .then(d => { d0 = d; if (alive) setDoc(d); else d.loadingTask.destroy() }).catch(e => alive && setErr(e.message))
    return () => { alive = false; d0?.loadingTask.destroy() }
  }, [note.pdf.fileId])
  return (
    <div className="pdf-note">
      <div className="tool-dock"><InkToolbar {...t} /></div>
      {err && <div className="hint">{err}</div>}
      {!doc && !err && <div className="hint">Opening PDF...</div>}
      <div className="pdf-pages">
        {doc && Array.from({ length: doc.numPages }, (_, i) =>
          <Page key={i} doc={doc} num={i + 1} t={t} strokes={ann[i + 1] || []} commit={s => h.commit({ ...ann, [i + 1]: s })} />)}
      </div>
      <UndoBar h={h} />
    </div>)
}
