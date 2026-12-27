/* Score for popping the floating lanterns, bubbles and balloons. Quick pops in a row multiply (up to x5);
   a round ends after 20 quiet seconds, and the best round is remembered on this device. */
import React, { useEffect, useRef, useState } from 'react'

const KEY = 'inkwell-pop-best'
const readBest = () => { try { return +localStorage.getItem(KEY) || 0 } catch { return 0 } }

export default function PopScore() {
  const [s, setS] = useState(null), [bursts, setBursts] = useState([]), g = useRef({ score: 0, combo: 0, last: -1e9, id: 0 })
  useEffect(() => {
    let hide = 0
    const pop = ({ detail: { x, y, points, color } }) => {
      const r = g.current, now = performance.now(), gap = now - r.last
      if (gap > 20000) r.score = 0
      r.combo = gap < 1500 ? Math.min(5, r.combo + 1) : 1; r.last = now
      const won = points * r.combo, old = readBest(), id = ++r.id; r.score += won
      if (r.score > old) try { localStorage.setItem(KEY, r.score) } catch { /* private mode */ }
      navigator.vibrate?.(12)
      setS({ score: r.score, combo: r.combo, best: Math.max(old, r.score), id }); setBursts(b => [...b.slice(-7), { id, x, y, color, won }])
      clearTimeout(hide); hide = setTimeout(() => { setS(null); setBursts([]) }, 6000)
    }
    addEventListener('inkwell-pop', pop); return () => { clearTimeout(hide); removeEventListener('inkwell-pop', pop) }
  }, [])
  return <div className="pop-layer">
    {bursts.map(b => <span key={b.id} className="pop-burst" style={{ left: b.x, top: b.y, '--c': b.color }}><b>+{b.won}</b>{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ '--a': i * 36 + 'deg' }} />)}</span>)}
    {s && <div className="pop-score" role="status"><span>Score</span><b key={s.id}>{s.score}</b>{s.combo > 1 && <em>x{s.combo}</em>}<small>Best {s.best}</small></div>}
  </div>
}
