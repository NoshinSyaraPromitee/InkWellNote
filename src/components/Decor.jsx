import React, { useEffect, useMemo, useRef, useState } from 'react'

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

/* ---------- I'm Just a Girl: stickers with a white cut-out edge ---------- */
const cut = { stroke: '#fff', strokeWidth: 9, strokeLinejoin: 'round', strokeLinecap: 'round', paintOrder: 'stroke' }
const Sticker = ({ size, style, children, vb = '0 0 100 100' }) => <svg width={size} height={size} viewBox={vb} className="sticker girl-sticker" style={style} aria-hidden>{children}</svg>
const LOOP = 'M50 40 C38 22 14 8 8 20 C2 34 6 54 14 58 C26 62 42 52 50 44Z', TAIL = 'M48 44 C42 60 34 74 26 88 L38 82 L44 94 C50 76 52 60 52 46Z', HEART = 'M50 88 C28 70 8 54 10 34 C12 16 36 12 50 32 C64 12 88 16 90 34 C92 54 72 70 50 88Z'
export function Bow({ size = 44, style, plain }) {
  const both = (d, p) => <><path d={d} {...p} /><path d={d} {...p} transform="matrix(-1 0 0 1 100 0)" /></>
  return <Sticker size={size} style={style}>
    {!plain && both(TAIL, cut)}{!plain && both(LOOP, cut)}
    {both(TAIL, { fill: '#ee86a6' })}{both(LOOP, { fill: '#f7a9bf' })}
    {both('M48 41 C36 34 20 26 12 27 C20 32 34 38 46 43Z', { fill: '#fcd6e0' })}{both('M46 45 C34 48 22 50 14 52 C24 54 38 52 48 46Z', { fill: '#dd668d', opacity: .65 })}{both('M47 50 C42 62 37 72 33 82', { stroke: '#d65f86', strokeWidth: 1.8, fill: 'none', opacity: .7 })}
    <rect x="42" y="34" width="16" height="16" rx="6" fill="#ee86a6" /><rect x="44" y="36" width="8" height="5" rx="2.5" fill="#fcd6e0" />
  </Sticker>
}
export const HeartSticker = p => <Sticker size={40} {...p}><path d={HEART} {...cut} /><path d={HEART} fill="#f08fae" /><path d="M24 36 C24 26 34 24 40 30" stroke="#fff" strokeWidth="5" strokeLinecap="round" fill="none" opacity=".8" /></Sticker>
export function TulipSticker(p) {
  const cup = 'M34 22 C36 14 42 18 44 10 C50 4 52 12 56 16 C62 8 68 14 67 24 C68 40 60 48 50 48 C40 48 32 40 34 22Z', stem = 'M50 48 C51 64 50 78 49 94', leaf = 'M50 84 C34 76 28 62 26 50 C40 56 48 68 50 84Z M50 80 C62 72 70 62 73 52 C60 56 52 66 50 80Z'
  return <Sticker size={48} {...p}><path d={cup} {...cut} /><path d={stem} {...cut} fill="none" strokeWidth="13" /><path d={leaf} {...cut} /><path d={stem} stroke="#84aa62" strokeWidth="4" fill="none" /><path d={leaf} fill="#9bc077" /><path d={cup} fill="#f59ab4" /><path d="M44 12 C38 24 40 40 50 47 C60 40 62 26 55 16" fill="#fbc3d1" /></Sticker>
}
export function CupSticker(p) {
  return <Sticker size={50} {...p}><path d="M26 30 L34 92 H66 L74 30Z M22 20 H78 V30 H22Z M58 20 L66 4" {...cut} /><path d="M58 24 L66 4" stroke="#d9557f" strokeWidth="5" strokeLinecap="round" /><path d="M26 30 L34 92 H66 L74 30Z" fill="#f7a9bf" /><path d="M28 44 L34 92 H66 L72 44 Q60 50 50 44 T28 44Z" fill="#ee7f9f" /><rect x="22" y="20" width="56" height="10" rx="5" fill="#fde1e8" /><path d="M50 78 C44 73 40 69 41 64 C42 60 47 60 50 64 C53 60 58 60 59 64 C60 69 56 73 50 78Z" fill="#fff" /></Sticker>
}
export const Gingham = () => <><i className="gingham" aria-hidden />{[[31, 16, 15, -14], [38, 56, 10, 10], [47, 22, 11, 18], [54, 60, 14, -10]].map(([x, y, s, r], i) => <svg key={i} className="g-heart" viewBox="0 0 100 100" width={s} height={s} style={{ left: x + '%', top: y + '%', rotate: r + 'deg', animationDelay: -i * 1.3 + 's' }} aria-hidden><path d={HEART} fill={i % 2 ? 'none' : '#e87098'} stroke="#e87098" strokeWidth="9" /></svg>)}</>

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
let sceneOn = true                                                      // the gallery covers the scene, so it rests meanwhile
addEventListener('inkwell-scene', e => { sceneOn = e.detail })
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

export const posterUrl = (theme, night) => `/scenes/${theme}${night ? '-dark' : ''}.jpg`

/* The poster (a frame of the scene) shows at once; the live 3D scene fades in over it when it is ready.
   Without WebGL the poster simply stays. */
export function LiveScene({ theme, night, motion = true }) {
  const ref = useRef(null), live = useRef(null), [shown, setShown] = useState(''), [run, setRun] = useState(0)
  const key = theme + (night ? '-dark' : ''), want = useRef([theme, night]); want.current = [theme, night]
  useEffect(() => {
    let alive = true
    const pause = e => live.current?.pause(!e.detail)
    addEventListener('inkwell-scene', pause)
    import('../world/live').then(({ startLive }) => {
      if (!alive) return
      live.current = startLive(ref.current, { still: !motion, onShown: k => alive && setShown(k), onLost: () => { if (alive) { setShown(''); if (run < 5) setTimeout(() => alive && setRun(run + 1), 700) } } }); live.current.show(...want.current); if (!sceneOn) live.current.pause(true)
    }).catch(e => console.warn('live scene unavailable, showing the poster', e))
    return () => { alive = false; removeEventListener('inkwell-scene', pause); live.current?.stop(); live.current = null }
  }, [motion, run])
  useEffect(() => { const t = setTimeout(() => live.current?.show(theme, night), 120); return () => clearTimeout(t) }, [theme, night])   // picture first, then the moving scene
  return <><canvas key={run} ref={ref} className="live-scene" aria-hidden /><img className={'scene-poster' + (shown === key ? ' gone' : '')} src={posterUrl(theme, night)} alt="" aria-hidden /></>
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
  if (theme === 'girl') return <>
    <Bow size={104} style={{ position: 'absolute', left: '50%', top: -44, marginLeft: -52, zIndex: 3 }} />
    <TulipSticker size={86} style={{ position: 'absolute', right: -20, bottom: -22, rotate: '14deg' }} />
    <HeartSticker size={46} style={{ position: 'absolute', left: -16, bottom: 44, rotate: '-16deg' }} />
  </>
  return null
}

const GIRLY = [Bow, HeartSticker, TulipSticker, CupSticker]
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
  if (theme === 'girl') { const S = GIRLY[i % 4]; return <><i className="washi" /><S size={i % 4 === 1 ? 44 : 58} style={{ position: 'absolute', right: -14, top: -20, rotate: (i * 37) % 30 - 12 + 'deg' }} /></> }
  return <Constellation style={{ position: 'absolute', right: 8, bottom: 6, opacity: .6 }} />
}

/* the theme's own scene at the foot of the sidebar (colours in sidebar.css) */
export const SidebarDecor = ({ theme, mode }) => <div className="side-art" style={{ backgroundImage: `url(${posterUrl(theme, mode === 'dark')})` }} aria-hidden />

/* note thumbnails: different corners of the theme's scene */
const SPOTS = { ocean: ['82% 60%', '30% 90%', '40% 40%', '95% 80%', '8% 55%'], cottage: ['88% 45%', '12% 35%', '40% 95%', '62% 70%', '5% 80%'] }
export function Thumb({ theme, i }) {
  const p = SPOTS[theme]; if (!p) return null
  return <span className="thumb" style={{ backgroundImage: `url(${posterUrl(theme, i % 4 === 3)})`, backgroundSize: 'auto 190%', backgroundPosition: p[i % p.length] }} />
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
