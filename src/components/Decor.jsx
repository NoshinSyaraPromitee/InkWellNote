import React, { useEffect, useMemo, useRef, useState } from 'react'
import { startScene, sceneStill, SCENES } from '../lib/scenes'

function rand(seed) { let s = seed; return () => (s = (s * 9301 + 49297) % 233280) / 233280 }

export function Stars({ count = 60, seed = 7, w = 1200, h = 90 }) {
  const stars = useMemo(() => { const r = rand(seed); return Array.from({ length: count }, () => [r() * w, r() * h, r() * 1.6 + 0.4]) }, [count, seed, w, h])
  return (
    <svg className="stars" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid slice" aria-hidden>
      {stars.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="#f6e7b0" opacity={0.5 + r / 4} />)}
      <polyline points="560,20 600,34 640,26 690,50 720,40" fill="none" stroke="#c9b27a" strokeWidth=".7" opacity=".7" />
      <polyline points="900,60 940,30 990,44 1030,22" fill="none" stroke="#c9b27a" strokeWidth=".7" opacity=".7" />
      <circle cx="800" cy="45" r="30" fill="none" stroke="#c9b27a" strokeWidth=".6" opacity=".4" />
      <circle cx="800" cy="45" r="20" fill="none" stroke="#c9b27a" strokeWidth=".6" opacity=".4" />
      {[[600, 34], [690, 50], [940, 30], [1030, 22]].map(([x, y], i) =>
        <path key={i} d={`M${x} ${y - 6}L${x + 1.5} ${y - 1.5}L${x + 6} ${y}L${x + 1.5} ${y + 1.5}L${x} ${y + 6}L${x - 1.5} ${y + 1.5}L${x - 6} ${y}L${x - 1.5} ${y - 1.5}Z`} fill="#f6e7b0" />)}
    </svg>)
}

export function Candle({ style }) {
  return <div className="candle" style={style}><div className="flame" /><div className="wax" /></div>
}

export function Pines() {
  const trees = [[10, 70, 40], [40, 80, 55], [75, 70, 38], [105, 85, 60], [140, 75, 42], [170, 80, 50], [205, 72, 36]]
  return (
    <svg className="pines" viewBox="0 0 240 90" preserveAspectRatio="none" aria-hidden>
      <path d="M0 90 Q60 60 120 78 T240 70 V90Z" fill="#f6dfb8" opacity=".55" />
      {trees.map(([x, b, h], i) => <path key={i} d={`M${x} ${b - h}L${x + h / 3.2} ${b}H${x - h / 3.2}Z`} fill="#fbe7c6" opacity=".85" />)}
    </svg>)
}

export function MapleLeaf({ color = '#c2461d', size = 48, rot = 0, style }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={{ transform: `rotate(${rot}deg)`, ...style }} className="sticker" aria-hidden>
      <path fill={color} stroke="rgba(0,0,0,.25)" strokeWidth="1.5"
        d="M50 4 L58 26 L74 18 L70 38 L92 34 L80 50 L96 60 L72 64 L76 82 L56 70 L52 96 L48 96 L44 70 L24 82 L28 64 L4 60 L20 50 L8 34 L30 38 L26 18 L42 26 Z" />
      <path d="M50 30 V96 M50 60 L30 46 M50 60 L70 46" stroke="rgba(0,0,0,.3)" strokeWidth="1.5" fill="none" />
    </svg>)
}

export function Acorn({ size = 40, style }) {
  return (
    <svg width={size} height={size} viewBox="0 0 60 60" className="sticker" style={style} aria-hidden>
      <ellipse cx="30" cy="38" rx="14" ry="17" fill="#c27a3a" stroke="#7a4518" strokeWidth="2" />
      <path d="M12 27 Q30 8 48 27 Q30 33 12 27Z" fill="#7a5130" stroke="#4a2c14" strokeWidth="2" />
      <path d="M30 14 Q32 6 37 5" stroke="#4a2c14" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>)
}

export function Owl({ size = 56, style }) {
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" className="sticker" style={style} aria-hidden>
      <ellipse cx="40" cy="46" rx="26" ry="30" fill="#9b6a3f" stroke="#fff" strokeWidth="4" />
      <ellipse cx="40" cy="54" rx="16" ry="18" fill="#e8c69a" />
      <path d="M16 22 L24 32 M64 22 L56 32" stroke="#6b4423" strokeWidth="5" strokeLinecap="round" />
      <circle cx="30" cy="38" r="9" fill="#fff" /><circle cx="50" cy="38" r="9" fill="#fff" />
      <circle cx="30" cy="38" r="4.5" fill="#222" /><circle cx="50" cy="38" r="4.5" fill="#222" />
      <path d="M36 46 L44 46 L40 52Z" fill="#e8962c" />
    </svg>)
}

export function WaxSeal() {
  return (
    <svg className="wax-seal" width="90" height="56" viewBox="0 0 90 56" aria-hidden>
      <line x1="0" y1="28" x2="90" y2="28" stroke="#9a8460" strokeWidth="1" />
      <circle cx="45" cy="28" r="22" fill="#a5161b" />
      <circle cx="45" cy="28" r="15" fill="none" stroke="#7d0f13" strokeWidth="2" />
      <ellipse cx="38" cy="20" rx="6" ry="3" fill="#d3474b" opacity=".6" />
    </svg>)
}

export function Quill() {
  return (
    <svg className="quill" width="80" height="60" viewBox="0 0 80 60" aria-hidden>
      <path d="M8 56 Q30 30 74 4 Q60 30 26 48 Z" fill="#efe6d4" stroke="#7d6a4c" strokeWidth="1.2" />
      <path d="M8 56 L60 14" stroke="#7d6a4c" strokeWidth="1" />
    </svg>)
}

export function Constellation({ style }) {
  return (
    <svg width="70" height="50" viewBox="0 0 70 50" style={style} className="sticker" aria-hidden>
      <polyline points="5,40 20,28 34,34 50,14 64,20" fill="none" stroke="#5b4a30" strokeWidth=".8" />
      {[[5, 40], [20, 28], [34, 34], [50, 14], [64, 20]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.8" fill="#5b4a30" />)}
    </svg>)
}

/* Your own looping clip wins if it exists: public/bg/<theme>.mp4 (and optionally <theme>-dark.mp4).
   Otherwise the live WebGL scene for the theme is drawn. */
const clipCache = new Map()
async function findClip(name) {
  if (clipCache.has(name)) return clipCache.get(name)
  let found = null
  for (const ext of ['mp4', 'webm']) {
    try {
      const r = await fetch(`/bg/${name}.${ext}`, { method: 'HEAD', cache: 'no-store' })
      if (r.ok && (r.headers.get('content-type') || '').startsWith('video/')) { found = `/bg/${name}.${ext}`; break }
    } catch { /* offline or missing */ }
  }
  clipCache.set(name, found); return found
}

function useClip(theme, dark) {
  const [clip, setClip] = useState(null)
  useEffect(() => {
    let live = true; setClip(null)
    ;(async () => {
      const d = dark ? await findClip(theme + '-dark') : null
      const c = d ? { src: d, dark: true } : (await findClip(theme)) ? { src: await findClip(theme), dark: false } : null
      if (live) setClip(c)
    })()
    return () => { live = false }
  }, [theme, dark])
  return clip
}

export function LiveScene({ theme, night, motion = true }) {
  const ref = useRef(null), sc = useRef(null)
  useEffect(() => {
    sc.current = startScene(theme, ref.current, { night: night ? 1 : 0, scale: .6, fps: 30, still: !motion })
    sc.current?.preload(Object.values(SCENES))
    return () => { sc.current?.stop(); sc.current = null }
  }, [motion]) // eslint-disable-line
  useEffect(() => { sc.current?.setScene(SCENES[theme]) }, [theme])
  useEffect(() => { sc.current?.set({ night: night ? 1 : 0 }) }, [night])
  return <canvas ref={ref} className="live-scene" aria-hidden />
}

export function Background({ theme, mode, motion = true }) {
  const dark = mode === 'dark'
  const clip = useClip(theme, dark)
  if (clip) return (
    <div className={'bg bg-' + theme + ' has-clip' + (clip.dark ? ' clip-dark' : '')} aria-hidden>
      <video className="bg-clip" src={clip.src} autoPlay={motion} muted loop playsInline preload="auto" disablePictureInPicture />
    </div>)
  return <div className={'bg bg-' + theme + ' is-live'} aria-hidden><LiveScene key={motion ? 'live' : 'still'} theme={theme} night={dark} motion={motion} /></div>
}

export function PaperDecor({ theme }) {
  if (theme === 'library') return <>
    <Quill /><Constellation style={{ position: 'absolute', left: 14, top: 10 }} />
    <Constellation style={{ position: 'absolute', right: 16, bottom: 14 }} />
    <WaxSeal />
  </>
  if (theme === 'autumn') return <>
    <div className="pin" /><MapleLeaf size={64} rot={25} style={{ position: 'absolute', right: -10, top: -14 }} />
    <Owl style={{ position: 'absolute', right: -16, bottom: -18 }} />
    <Acorn style={{ position: 'absolute', left: -14, bottom: -12 }} />
  </>
  return null
}

const STICKERS = [Owl, Acorn, Owl]
export function CardDecor({ theme, i }) {
  if (theme === 'autumn') {
    const S = STICKERS[i % 3]
    const colors = ['#c2461d', '#d9822b', '#8a9a3b', '#a3341a']
    return <>
      <div className="pin" />
      <MapleLeaf size={40} rot={(i * 47) % 90 - 20} color={colors[i % 4]} style={{ position: 'absolute', right: -8, top: -10 }} />
      {i % 2 === 0 && <S size={40} style={{ position: 'absolute', left: -12, bottom: -12 }} />}
    </>
  }
  return <Constellation style={{ position: 'absolute', right: 8, bottom: 6, opacity: .6 }} />
}

/* ===================== OCEAN + COTTAGE ===================== */

function Pine({ x, y, h, c }) {
  return <path d={`M${x} ${y - h} L${x + h * .22} ${y - h * .55} L${x + h * .12} ${y - h * .55} L${x + h * .3} ${y} L${x - h * .3} ${y} L${x - h * .12} ${y - h * .55} L${x - h * .22} ${y - h * .55}Z`} fill={c} />
}

export function Scene() { return null }

export function SidebarDecor({ theme }) {
  if (theme === 'cottage') return (
    <svg className="side-decor" viewBox="0 0 280 260" aria-hidden>
      {[[30, 120, 60], [70, 90, 50], [230, 130, 40], [250, 100, 46]].map(([x, y, h], i) =>
        <path key={i} d={`M${x} 260 Q${x - 10} ${y + h / 2} ${x + 8} ${y}`} stroke="#6f9446" strokeWidth="3" fill="none" />)}
      {[[40, 140], [60, 110], [240, 150], [250, 120], [20, 180]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="14" ry="6" fill="#86ab5a" transform={`rotate(${i * 40 - 30} ${x} ${y})`} />)}
      <rect x="92" y="150" width="22" height="70" rx="8" fill="#f2e6cf" />
      <path d="M50 160 Q103 90 156 160Z" fill="#c8483a" />
      {[[80, 140], [104, 125], [126, 142], [100, 150]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="5" fill="#fff4e6" />)}
      <rect x="160" y="190" width="14" height="40" rx="6" fill="#f2e6cf" />
      <path d="M140 196 Q167 160 194 196Z" fill="#d0584a" />
      <circle cx="160" cy="185" r="3.5" fill="#fff4e6" /><circle cx="176" cy="182" r="3" fill="#fff4e6" />
      <path d="M0 230 Q140 200 280 230 V260 H0Z" fill="#7c9d55" />
    </svg>)
  return null
}

const THUMBS = {
  ocean: [
    ['#7aa4d4', '#2d5a8e', 'waves'], ['#a9c8ec', '#e9f1fb', 'sky'], ['#f2c6b4', '#6f8fb8', 'sunset'], ['#2f6fb0', '#0d2f5a', 'deep']],
  cottage: [
    ['#cfdcc0', '#4f7046', 'hills'], ['#d8e3f0', '#f3efe1', 'meadow'], ['#e9d7b8', '#a77b4f', 'tea'], ['#1d2b4a', '#3a4f6e', 'night']]
}

const SHOTS = {
  ocean: [{ time: 14 }, { time: 31, warm: .9, horizon: .55 }, { time: 47, horizon: .72 }, { time: 63, night: 1, horizon: .55 }, { time: 80, horizon: .4 }],
  cottage: [{ time: 20 }, { time: 44, warm: .9 }, { time: 71 }, { time: 95, night: 1 }, { time: 130 }]
}
/* Scene thumbnails are rendered once, when the tablet is idle, and kept in localStorage,
   so lists open instantly instead of re-rendering shader frames every time. */
const THUMB_KEY = 'inkwell-thumbs-v2'
let thumbStore = null
const store = () => { if (!thumbStore) { try { thumbStore = JSON.parse(localStorage.getItem(THUMB_KEY)) || {} } catch { thumbStore = {} } } return thumbStore }
const idle = (f) => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 2000 }) : setTimeout(f, 250))
const unidle = id => (window.cancelIdleCallback ? cancelIdleCallback(id) : clearTimeout(id))
function SceneThumb({ theme, shot }) {
  const key = theme + (SCENES[theme] || '').length + JSON.stringify(shot)
  const [url, setUrl] = useState(() => store()[key] || null)
  useEffect(() => {
    if (url) return
    const id = idle(() => {
      const u = sceneStill(theme, 100, 116, shot)
      if (!u) return
      const st = store(); st[key] = u
      try { localStorage.setItem(THUMB_KEY, JSON.stringify(st)) } catch { /* storage full: keep in memory */ }
      setUrl(u)
    })
    return () => unidle(id)
  }, [key]) // eslint-disable-line
  return url ? <img className="thumb" src={url} alt="" draggable={false} /> : <div className={'thumb thumb-wait tw-' + theme} />
}

export function Thumb({ theme, i }) {
  const shots = SHOTS[theme]
  if (shots) return <SceneThumb theme={theme} shot={shots[i % shots.length]} />
  const list = THUMBS[theme]; if (!list) return null
  const [a, b, kind] = list[i % list.length]
  const id = `t${theme}${i % list.length}`
  return (
    <svg className="thumb" viewBox="0 0 100 116" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient></defs>
      <rect width="100" height="116" fill={`url(#${id})`} />
      {kind === 'waves' && [0, 1, 2, 3, 4].map(k => <path key={k} d={`M-5 ${50 + k * 14} q12 -8 25 0 t25 0 t25 0 t25 0 t25 0`} stroke="#dbe9f7" strokeWidth="2" fill="none" opacity=".7" />)}
      {kind === 'sky' && <g fill="#fff">{[[60, 70, 18], [76, 62, 20], [86, 76, 16], [48, 80, 12]].map(([x, y, r], k) => <circle key={k} cx={x} cy={y} r={r} />)}</g>}
      {kind === 'sunset' && <><rect y="70" width="100" height="46" fill="#5d7fae" /><ellipse cx="50" cy="72" rx="30" ry="3" fill="#fbe1c9" /></>}
      {kind === 'deep' && [20, 40, 60].map(x => <path key={x} d={`M${x} 0 L${x + 14} 116`} stroke="#9fd0ff" strokeWidth="6" opacity=".15" />)}
      {kind === 'hills' && <><path d="M0 70 L30 40 L55 66 L80 36 L100 60 V116 H0Z" fill="#9db58e" opacity=".8" />{[20, 45, 75].map(x => <Pine key={x} x={x} y={110} h={50} c="#3d5a35" />)}</>}
      {kind === 'meadow' && <><path d="M0 80 Q50 66 100 80 V116 H0Z" fill="#9fbf74" />{[15, 35, 55, 75, 90, 25, 65].map((x, k) => <circle key={k} cx={x} cy={90 + (k * 7) % 20} r="3" fill="#fff" />)}</>}
      {kind === 'tea' && <><ellipse cx="50" cy="86" rx="34" ry="8" fill="#f4ede0" /><path d="M30 60 H70 V78 Q50 92 30 78Z" fill="#fff" /><ellipse cx="50" cy="60" rx="20" ry="5" fill="#9b6a3f" /><path d="M70 64 q10 2 0 12" stroke="#fff" strokeWidth="4" fill="none" /><path d="M47 70 l3 3 l3 -3 a2 2 0 0 0 -3 -2 a2 2 0 0 0 -3 2" fill="#e07a7a" /></>}
      {kind === 'night' && <><circle cx="62" cy="34" r="12" fill="#fff3c4" /><circle cx="68" cy="30" r="11" fill={a} />{[15, 40, 80].map(x => <Pine key={x} x={x} y={116} h={46} c="#14203a" />)}{[[20, 20], [85, 55], [35, 45]].map(([x, y], k) => <circle key={k} cx={x} cy={y} r="1" fill="#fff" />)}</>}
    </svg>)
}

export function EmptyBook({ theme }) {
  const c = theme === 'ocean' ? '#2d4f7c' : '#3f6b3a'
  return (
    <svg width="150" height="120" viewBox="0 0 150 120" aria-hidden>
      <path d="M75 10 V22 M55 16 l6 9 M95 16 l-6 9" stroke={theme === 'ocean' ? c : '#d9b44a'} strokeWidth="3" strokeLinecap="round" />
      <path d="M20 40 Q48 32 75 46 Q102 32 130 40 V100 Q102 92 75 106 Q48 92 20 100Z" fill={theme === 'ocean' ? 'none' : '#f4eedd'} stroke={c} strokeWidth="4" strokeLinejoin="round" />
      <path d="M75 46 V106" stroke={c} strokeWidth="3" />
      <path d="M12 46 V108 Q44 100 75 112 Q106 100 138 108 V46" fill="none" stroke={c} strokeWidth="4" />
      {theme === 'cottage' && [0, 1, 2, 3].map(k => <g key={k}><line x1="32" y1={56 + k * 10} x2="66" y2={54 + k * 10} stroke="#9aa98a" strokeWidth="2" /><line x1="84" y1={54 + k * 10} x2="118" y2={56 + k * 10} stroke="#9aa98a" strokeWidth="2" /></g>)}
    </svg>)
}