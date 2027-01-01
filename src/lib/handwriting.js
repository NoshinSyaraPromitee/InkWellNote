/* Handwriting -> text with PP-OCRv6 small (PaddlePaddle, Apache-2.0). The model (21 MB) ships with this app and is
   kept after the first use, so it works offline and nothing is fetched from, or sent to, anyone else.
   It reads one line at a time, so the strokes are first split into lines using their positions. */
import { strokePath } from './ink'
import { charTable, decode, makeWords } from './ctc'
import ortWasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import ortMjs from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url'

const V = '/vendor/handwriting/', H = 48                         // the model reads lines 48 px tall
let readyP = null

async function download(url, onProgress) {
  const r = await fetch(url); if (!r.ok) throw new Error('The handwriting reader could not be loaded. Connect once so it can be saved.')
  const total = +r.headers.get('content-length') || 21159378, parts = [], rd = r.body.getReader()
  let got = 0
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onProgress?.(Math.min(99, Math.round(got / total * 100))) }
  return new Uint8Array(await new Blob(parts).arrayBuffer())
}

function reader(onProgress) {
  return readyP ??= (async () => {
    const json = f => fetch(V + f).then(r => r.json())
    const [ort, model, list, tiers] = await Promise.all([import('onnxruntime-web/wasm'), download(V + 'rec.onnx', onProgress), json('dictionary.json'), json('words.json')])
    ort.env.wasm.wasmPaths = { mjs: ortMjs, wasm: ortWasm }       // this app's own files (strict CSP)
    ort.env.wasm.numThreads = 1
    const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] })
    caches?.delete('transformers-cache')                           // the previous model, 65 MB
    return { ort, session, chars: charTable(list), words: makeWords(tiers) }
  })().catch(e => { readyP = null; throw e })
}

/* ---------- split strokes into text lines ---------- */
const box = s => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, sum = 0
  for (const [x, y] of s.pts) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; sum += y }
  return { s, x0, y0, x1, y1, x: (x0 + x1) / 2, h: y1 - y0, cy: sum / s.pts.length }          // cy: where most of the ink is
}
const median = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1] || 0 }

/* A stroke is compared with the line's nearest letters only, so a sloping line still counts as one. */
const near = (line, it) => line.length < 6 ? line : [...line].sort((a, b) => Math.abs(a.x - it.x) - Math.abs(b.x - it.x)).slice(0, 5)
const away = (line, it) => { const n = near(line, it); return it.cy - n.reduce((a, b) => a + b.cy, 0) / n.length }
const shares = (line, it) => { const n = near(line, it); return (Math.min(it.y1, Math.max(...n.map(b => b.y1))) - Math.max(it.y0, Math.min(...n.map(b => b.y0)))) / Math.max(1, it.h) }

export function splitLines(strokes) {
  const items = strokes.filter(s => s.tool !== 'highlighter' && s.tool !== 'shape' && s.pts?.length).map(box)
  if (!items.length) return []
  const half = median(items.map(i => i.h)) * .45, isBig = i => i.h >= half
  const tall = Math.max(8, median(items.filter(isBig).map(i => i.h)))                          // a typical letter
  let lines = []
  for (const it of items.filter(isBig).sort((a, b) => a.x - b.x)) {
    let best = null, d = tall * .9
    for (const l of lines) { const v = Math.abs(away(l, it)); if (v < d) { d = v; best = l } }
    if (best) best.push(it); else lines.push([it])
  }
  // the tails of g, y and p, and tall letters, can start "lines" of their own: give them back to the line they belong to
  lines.sort((a, b) => b.length - a.length)
  const kept = []
  for (const l of lines) {
    let best = null, d = Infinity
    for (const k of kept) { const v = Math.abs(l.reduce((a, it) => a + away(k, it), 0) / l.length); if (v < d && (v < tall * 1.35 || (l.length < 4 && (l.every(it => shares(k, it) > .3) || (v < tall * 2.5 && l.every(it => it.h < tall * .7)))))) { d = v; best = k } }
    if (best) best.push(...l); else kept.push(l)
  }
  for (const it of items.filter(i => !isBig(i))) {                                             // dots, commas, accents
    let best = null, d = Infinity
    for (const k of kept) { const v = away(k, it), u = v < 0 ? -v * .8 : v; if (u < d) { d = u; best = k } }
    if (best) best.push(it); else kept.push([it])
  }
  return kept.sort((a, b) => median(a.map(i => i.cy)) - median(b.map(i => i.cy))).map(l => l.sort((a, b) => a.x0 - b.x0).map(i => i.s))
}

/** How far a line climbs or drops (its slope), so writing that drifts is straightened before reading. */
function slope(bs) {
  const n = bs.length, mx = bs.reduce((a, b) => a + b.x0 + b.x1, 0) / 2 / n, my = bs.reduce((a, b) => a + b.y1, 0) / n
  let u = 0, v = 0
  for (const b of bs) { const dx = (b.x0 + b.x1) / 2 - mx; u += dx * (b.y1 - my); v += dx * dx }
  const wide = Math.max(...bs.map(b => b.x1)) - Math.min(...bs.map(b => b.x0)), tall = median(bs.map(b => b.h))
  return n > 5 && wide > tall * 6 ? Math.max(-.25, Math.min(.25, u / v)) : 0
}

/** One line of strokes as a dark-on-white picture, 48 px tall. */
export function lineCanvas(strokes) {
  const k = slope(strokes.map(box)), flat = k ? strokes.map(s => ({ ...s, pts: s.pts.map(([x, y, ...r]) => [x, y - k * x, ...r]) })) : strokes
  const bs = flat.map(box)
  const x0 = Math.min(...bs.map(b => b.x0)), y0 = Math.min(...bs.map(b => b.y0)), x1 = Math.max(...bs.map(b => b.x1)), y1 = Math.max(...bs.map(b => b.y1))
  const pad = 3, pen = 2, scale = Math.min(2, (H - pad * 2) / Math.max(12, y1 - y0)), up = (H - (y1 - y0) * scale) / 2
  const c = document.createElement('canvas')
  c.width = Math.max(H, Math.ceil(((x1 - x0) * scale + pad * 4) / 8) * 8); c.height = H
  const x = c.getContext('2d', { willReadFrequently: true })
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, H)
  x.translate(pad * 2, up); x.scale(scale, scale); x.translate(-x0, -y0)
  x.fillStyle = '#222'
  for (const s of flat) x.fill(new Path2D(strokePath({ ...s, kind: undefined, size: pen / scale })))
  return c
}

/** Reads all lines; onProgress(percent) reports the one-time load of the model. */
export async function readHandwriting(strokes, onProgress) {
  const lines = splitLines(strokes)
  if (!lines.length) return ''
  const { ort, session, chars, words } = await reader(onProgress)
  onProgress?.(100)
  const out = []
  for (const l of lines) {
    const c = lineCanvas(l), W = c.width, px = c.getContext('2d').getImageData(0, 0, W, H).data, x = new Float32Array(3 * H * W)
    for (let i = 0; i < H * W; i++) x[i] = x[i + H * W] = x[i + 2 * H * W] = px[i * 4] / 127.5 - 1
    const res = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, H, W]) }), t = res[session.outputNames[0]]
    const text = decode(t.data, t.dims[1], t.dims[2], chars, words)
    if (text) out.push(text)
  }
  return out.join('\n')
}
