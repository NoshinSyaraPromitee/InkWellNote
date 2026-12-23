// Copies the OCR engine into public/vendor so the app never loads code from a CDN (offline + strict CSP).
import { mkdirSync, copyFileSync, existsSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'

const files = [
  ['node_modules/tesseract.js/dist/worker.min.js', 'public/vendor/tesseract/worker.min.js'],
  ['node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js', 'public/vendor/tesseract/core/tesseract-core-lstm.wasm.js'],
  ['node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'public/vendor/tesseract/core/tesseract-core-simd-lstm.wasm.js'],
  ['node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js', 'public/vendor/tesseract/core/tesseract-core-relaxedsimd-lstm.wasm.js'],
  ['node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'public/vendor/tesseract/lang/eng.traineddata.gz']
]
for (const [from, to] of files) {
  if (!existsSync(from)) { console.warn('missing', from); continue }
  if (existsSync(to) && statSync(to).size === statSync(from).size) continue
  mkdirSync(dirname(join('.', to)), { recursive: true })
  copyFileSync(from, to)
  console.log('vendor:', to)
}
