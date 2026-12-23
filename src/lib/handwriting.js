/* Handwriting -> text with TrOCR (Microsoft's transformer OCR, trained on handwriting).
   The model (~65 MB) is downloaded once from Hugging Face and kept in the browser cache, so after
   the first time it works offline. Only the model is downloaded; your writing never leaves the device.
   TrOCR reads one line at a time, so the strokes are first split into lines using their positions. */
import { strokePath } from './ink'
import ortWasm from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url'
import ortMjs from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url'

const MODEL = 'Xenova/trocr-small-handwritten'
let pipeP = null

async function recognizer(onProgress) {
  if (!pipeP) pipeP = (async () => {
    const { pipeline, env } = await import('@huggingface/transformers')
    env.allowLocalModels = false
    env.useWasmCache = false                         // load the engine straight from this app's own files (strict CSP)
    env.backends.onnx.wasm.wasmPaths = { mjs: ortMjs, wasm: ortWasm }
    env.backends.onnx.wasm.numThreads = 1
    const files = {}
    return pipeline('image-to-text', MODEL, {
      device: 'wasm', dtype: 'q8',
      progress_callback: p => {
        if (p.status !== 'progress' || !p.total) return
        files[p.file] = [p.loaded, p.total]
        const [l, t] = Object.values(files).reduce((a, [x, y]) => [a[0] + x, a[1] + y], [0, 0])
        onProgress?.(Math.round(l / t * 100))
      }
    })
  })().catch(e => { pipeP = null; throw e })
  return pipeP
}

/* ---------- split strokes into text lines ---------- */
const box = s => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const [x, y] of s.pts) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y }
  return { s, x0, y0, x1, y1, h: y1 - y0, cy: (y0 + y1) / 2 }
}
const median = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1] || 0 }

export function splitLines(strokes) {
  const items = strokes.filter(s => s.tool !== 'highlighter' && s.tool !== 'shape' && s.pts?.length).map(box)
  if (!items.length) return []
  const H = Math.max(8, median(items.map(i => i.h)))           // typical letter height
  const big = items.filter(i => i.h >= H * .45).sort((a, b) => a.cy - b.cy)
  const small = items.filter(i => i.h < H * .45)                 // dots, commas, accents
  const lines = []
  for (const it of big) {
    const l = lines.find(L => Math.abs(L.cy - it.cy) < H * .75)
    if (l) { l.items.push(it); l.y0 = Math.min(l.y0, it.y0); l.y1 = Math.max(l.y1, it.y1); l.cy = (l.cy * (l.items.length - 1) + it.cy) / l.items.length }
    else lines.push({ items: [it], y0: it.y0, y1: it.y1, cy: it.cy })
  }
  for (const it of small) {                                     // attach to the closest line below or around it
    let best = null, bd = Infinity
    for (const L of lines) { const d = Math.abs(L.cy - it.cy) - (it.cy < L.cy ? H * .5 : 0); if (d < bd) { bd = d; best = L } }
    if (best) best.items.push(it); else lines.push({ items: [it], y0: it.y0, y1: it.y1, cy: it.cy })
  }
  lines.sort((a, b) => a.cy - b.cy)
  // very long lines are cut at the widest gaps so the model never sees a squashed sliver
  const out = []
  for (const L of lines) {
    const its = L.items.sort((a, b) => a.x0 - b.x0)
    let chunk = [], cx0 = its[0].x0, right = -Infinity
    for (const it of its) {
      if (chunk.length && it.x0 > right + H * .6 && right - cx0 > H * 14) { out.push(chunk); chunk = []; cx0 = it.x0 }
      chunk.push(it); right = Math.max(right, it.x1)
    }
    out.push(chunk)
  }
  return out.map(c => c.map(i => i.s))
}

/** One line of strokes as a black-on-white image, about 64 px tall (the size TrOCR's training lines had). */
export function lineCanvas(strokes) {
  const bs = strokes.map(box)
  const x0 = Math.min(...bs.map(b => b.x0)), y0 = Math.min(...bs.map(b => b.y0)), x1 = Math.max(...bs.map(b => b.x1)), y1 = Math.max(...bs.map(b => b.y1))
  const scale = Math.min(3, 64 / Math.max(16, y1 - y0)), pad = 12
  const c = document.createElement('canvas')
  c.width = Math.ceil((x1 - x0) * scale + pad * 2); c.height = Math.ceil((y1 - y0) * scale + pad * 2)
  const x = c.getContext('2d')
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height)
  x.translate(pad, pad); x.scale(scale, scale); x.translate(-x0, -y0)
  x.fillStyle = '#000'
  for (const s of strokes) x.fill(new Path2D(strokePath({ ...s, size: Math.max(2.2 / scale, Math.min(s.size, 6 / scale)) })))
  return c
}

/** Reads all lines; onProgress(percent) reports the one-time model download. */
export async function readHandwriting(strokes, onProgress) {
  const lines = splitLines(strokes)
  if (!lines.length) return ''
  const rec = await recognizer(onProgress)
  const { RawImage } = await import('@huggingface/transformers')
  const out = []
  for (const l of lines) {
    const [r] = await rec(RawImage.fromCanvas(lineCanvas(l)), { max_new_tokens: 64 })
    const t = (r?.generated_text || '').trim()
    if (t) out.push(t)
  }
  return out.join('\n')
}
