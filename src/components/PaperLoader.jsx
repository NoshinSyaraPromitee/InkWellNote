/* Busy screen in the Foldwild paper-craft style: the backdrop melts between paper colours, three folded-paper
   figures float with soft shadows and lean towards the pointer, and the label stretches like the studio's titles. */
import React, { useEffect, useRef, useState } from 'react'
import { useLoader } from '../lib/loader'

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
const PALETTE = [['#F7C6B2', '#FBDDD0'], ['#B7D3F3', '#D2E3F8'], ['#BEE5D3', '#D7F0E4'], ['#F6E3A1', '#FAEDC4'], ['#CDBBF2', '#DFD3F7']]
const hex2 = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16))
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t))
const rgb = a => `rgb(${a[0]},${a[1]},${a[2]})`
const quint = t => t < .5 ? 16 * t ** 5 : 1 + 16 * (--t) * t * t * t * t

/* faceted paper figures: [points, shade] in a 100x100 box */
const BUTTERFLY = [
  ['50,48 14,10 6,40', 0], ['50,48 6,40 26,52', .18], ['50,48 26,56 10,82', .08], ['50,48 10,82 34,80', .26],
  ['50,48 86,10 94,40', .1], ['50,48 94,40 74,52', .28], ['50,48 74,56 90,82', .16], ['50,48 90,82 66,80', .34],
  ['48,30 52,30 53,72 47,72', .55]]
const FISH = [
  ['10,50 40,26 62,50', 0], ['10,50 62,50 40,74', .22], ['40,26 70,34 62,50', .12], ['40,74 70,66 62,50', .3],
  ['62,50 70,34 82,50', .2], ['62,50 82,50 70,66', .36], ['80,50 96,30 92,50', .1], ['80,50 92,50 96,72', .3], ['36,40 30,30 46,32', .45]]
const LEAF = [
  ['50,6 26,40 50,52', 0], ['50,6 74,40 50,52', .22], ['26,40 22,70 50,52', .12], ['74,40 78,70 50,52', .32],
  ['22,70 50,94 50,52', .2], ['78,70 50,94 50,52', .4], ['49,40 51,40 51,99 49,99', .55]]
const FIGS = [
  { f: BUTTERFLY, c: '#2b4c9b', x: 22, y: 34, w: 21, sp: .9 },
  { f: FISH, c: '#e0603b', x: 62, y: 22, w: 24, sp: 1.15 },
  { f: LEAF, c: '#3f8f5a', x: 70, y: 60, w: 16, sp: 1.3 }]

function Figure({ f, c }) {
  return <svg viewBox="0 0 100 100" aria-hidden>
    {f.map(([pts, s], i) => <polygon key={i} points={pts} fill={c} style={{ filter: `brightness(${1 - s * .55})` }} />)}
    {f.map(([pts], i) => <polygon key={'l' + i} points={pts} fill="none" stroke="rgba(255,255,255,.28)" strokeWidth=".5" />)}
  </svg>
}

/* the stretched title: one thin column of each line is pulled wide, like paper being opened out */
function StretchText({ text }) {
  const ref = useRef(null)
  useEffect(() => {
    const cv = ref.current, DPR = Math.min(devicePixelRatio || 1, 2), fs = Math.min(64, innerWidth * .07)
    const off = document.createElement('canvas'), o = off.getContext('2d')
    o.font = `500 ${fs}px Oswald, sans-serif`
    const w = Math.ceil(o.measureText(text).width) + 4, h = Math.ceil(fs * 1.3)
    off.width = w * DPR; off.height = h * DPR; o.scale(DPR, DPR); o.font = `500 ${fs}px Oswald, sans-serif`
    o.fillStyle = '#1D1B2E'; o.textBaseline = 'middle'; o.fillText(text, 2, h * .52)
    // stretch a thin vertical stroke (like the studio's titles), never a solid letter body
    let cut = Math.round(w * .44)
    try {
      const W = off.width, Hh = off.height, d = o.getImageData(0, 0, W, Hh).data
      let best = 1e9
      for (let px = Math.round(W * .3); px < Math.round(W * .7); px++) {
        let n = 0, y0 = Hh, y1 = 0
        for (let py = 0; py < Hh; py++) if (d[(py * W + px) * 4 + 3] > 128) { n++; if (py < y0) y0 = py; if (py > y1) y1 = py }
        if (n > 0 && n < Hh * .14 && y0 > Hh * .3 && y1 < Hh * .8) { const sc = n + Math.abs(px / W - .45) * Hh * .4; if (sc < best) { best = sc; cut = Math.round(px / DPR) } }
      }
    } catch { /* keep default */ }
    const pad = 180
    cv.width = (w + pad) * DPR; cv.height = h * DPR; cv.style.width = (w + pad) + 'px'; cv.style.height = h + 'px'
    const x = cv.getContext('2d'); let raf = 0
    const draw = now => {
      const i = reduce ? 0 : (Math.sin(now / 520) * .5 + .5) * pad * .9
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height); x.scale(DPR, DPR)
      const x0 = (pad - i) / 2
      x.drawImage(off, 0, 0, cut * DPR, off.height, x0, 0, cut, h)
      if (i > 0) x.drawImage(off, cut * DPR, 0, DPR, off.height, x0 + cut, 0, i, h)
      x.drawImage(off, cut * DPR, 0, (w - cut) * DPR, off.height, x0 + cut + i, 0, w - cut, h)
      raf = requestAnimationFrame(draw)
    }
    document.fonts.load(`500 ${fs}px Oswald`).finally(() => { raf = requestAnimationFrame(draw) })
    return () => cancelAnimationFrame(raf)
  }, [text])
  return <canvas ref={ref} className="pl-title" aria-label={text} />
}

export default function PaperLoader() {
  const { count, label } = useLoader()
  const [show, setShow] = useState(false)
  const root = useRef(null), card = useRef(null)
  // only appear for tasks that take a moment, so quick jobs don't flash
  useEffect(() => {
    if (count > 0) { const t = setTimeout(() => setShow(true), 250); return () => clearTimeout(t) }
    const t = setTimeout(() => setShow(false), 0); return () => clearTimeout(t)
  }, [count])
  useEffect(() => {
    if (!show) return
    const el = root.current, figs = [...el.querySelectorAll('.pl-fig')], shd = [...el.querySelectorAll('.pl-shd')]
    let raf = 0, k = 0, t0 = performance.now(), from = hex2(PALETTE[0][0]), to = from, cf = hex2(PALETTE[0][1]), ct = cf
    const mouse = { x: 0, y: 0 }, md = figs.map(() => ({ x: 0, y: 0 }))
    const onMove = e => { mouse.x = -(e.clientX - innerWidth / 2); mouse.y = -(e.clientY - innerHeight / 2) }
    addEventListener('pointermove', onMove)
    const tick = now => {
      const p = Math.min(1, (now - t0) / 1600)
      if (p >= 1 && !reduce) { k = (k + 1) % PALETTE.length; from = to; cf = ct; to = hex2(PALETTE[k][0]); ct = hex2(PALETTE[k][1]); t0 = now }
      const e = quint(Math.min(1, (now - t0) / 1600))
      el.style.background = rgb(mix(from, to, e)); if (card.current) card.current.style.background = rgb(mix(cf, ct, e))
      const t = reduce ? 0 : now / 1000
      FIGS.forEach((F, i) => {
        md[i].x += (mouse.x * .02 * F.sp - md[i].x) * .06; md[i].y += (mouse.y * .02 * F.sp - md[i].y) * .06
        const bob = Math.sin(t * 1.3 * F.sp + i * 2) * 14, sway = Math.sin(t * .8 + i) * 6
        figs[i].style.transform = `translate3d(${md[i].x + sway}px,${md[i].y + bob}px,0) rotate(${Math.sin(t * .9 + i) * 7}deg)`
        shd[i].style.transform = `translate3d(${md[i].x * .6}px,0,0) scale(${1 - bob / 90})`
        shd[i].style.opacity = .5 - bob / 60
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); removeEventListener('pointermove', onMove) }
  }, [show])
  if (!show) return null
  return (
    <div className={'paper-loader' + (count > 0 ? '' : ' out')} ref={root} role="status" aria-live="polite">
      <div className="pl-card" ref={card}>
        {FIGS.map((F, i) => <React.Fragment key={i}>
          <div className="pl-shd" style={{ left: `${F.x + F.w * .19}%`, top: `${F.y + F.w * 1.05}%`, width: `${F.w * .62}%` }} />
          <div className="pl-fig" style={{ left: `${F.x}%`, top: `${F.y}%`, width: `${F.w}%` }}><Figure f={F.f} c={F.c} /></div>
        </React.Fragment>)}
      </div>
      <div className="pl-copy">
        <StretchText text={(label || 'Folding your notes').toUpperCase()} />
        <div className="pl-track"><i /></div>
        <p>Working on it... everything stays on this device.</p>
      </div>
    </div>)
}
