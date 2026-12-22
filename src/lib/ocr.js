import { strokesToCanvas } from './ink'

/* OCR engine + English model are served from this app (public/vendor), never from a CDN. */
const V = '/vendor/tesseract'
let workerP = null
async function tesseract() {
  if (!workerP) workerP = import('tesseract.js').then(({ createWorker }) => createWorker('eng', 1, {
    workerPath: `${V}/worker.min.js`, corePath: `${V}/core`, langPath: `${V}/lang`, workerBlobURL: false, gzip: true
  })).catch(e => { workerP = null; throw e })
  return workerP
}

export async function ocrImage(src) {
  const w = await tesseract()
  const { data } = await w.recognize(src)
  return (data.text || '').trim()
}

/** Handwriting -> text. Uses the browser Handwriting Recognition API when present, else Tesseract. */
export async function recognizeStrokes(strokes) {
  const ink = strokes.filter(s => s.tool !== 'highlighter')
  if (!ink.length) return ''
  if (navigator.createHandwritingRecognizer) {
    try {
      const rec = await navigator.createHandwritingRecognizer({ languages: ['en'] })
      const drawing = rec.startDrawing({ recognitionType: 'text' })
      ink.forEach(s => {
        const st = new HandwritingStroke()
        s.pts.forEach(([x, y], i) => st.addPoint({ x, y, t: i * 8 }))
        drawing.addStroke(st)
      })
      const res = await drawing.getPrediction()
      if (res?.[0]?.text) return res[0].text
    } catch (e) { /* fall through to OCR */ }
  }
  const c = strokesToCanvas(ink)
  return c ? ocrImage(c) : ''
}

const MATH_MAP = [[/\bx\b(?=\s*\d)/g, '\\times '], [/<=/g, '\\le '], [/>=/g, '\\ge '], [/!=/g, '\\ne '],
  [/sqrt\s*\(([^)]*)\)/g, '\\sqrt{$1}'], [/\bpi\b/g, '\\pi '], [/\^(\w+)/g, '^{$1}'], [/(\w+)\s*\/\s*(\w+)/g, '\\frac{$1}{$2}']]

export function toLatex(text) {
  let t = text.replace(/\s+/g, ' ').trim()
  for (const [re, rep] of MATH_MAP) t = t.replace(re, rep)
  return t
}