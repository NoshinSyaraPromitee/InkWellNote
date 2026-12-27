// Copies the OCR engine into public/vendor so the app never loads code from a CDN (offline + strict CSP).
import { mkdirSync, copyFileSync, existsSync, statSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join } from 'node:path'

const files = [
  ['node_modules/tesseract.js/dist/worker.min.js', 'public/vendor/tesseract/worker.min.js'],
  ['node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js', 'public/vendor/tesseract/core/tesseract-core-lstm.wasm.js'],
  ['node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'public/vendor/tesseract/core/tesseract-core-simd-lstm.wasm.js'],
  ['node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js', 'public/vendor/tesseract/core/tesseract-core-relaxedsimd-lstm.wasm.js'],
  ['node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'public/vendor/tesseract/lang/eng.traineddata.gz'],
  ['node_modules/@img-text-selection/model-ppocrv6-small/rec.onnx', 'public/vendor/handwriting/rec.onnx'],
  ['node_modules/@img-text-selection/model-ppocrv6-small/dictionary.json', 'public/vendor/handwriting/dictionary.json']
]
for (const [from, to] of files) {
  if (!existsSync(from)) { console.warn('missing', from); continue }
  if (existsSync(to) && statSync(to).size === statSync(from).size) continue
  mkdirSync(dirname(join('.', to)), { recursive: true })
  copyFileSync(from, to)
  console.log('vendor:', to)
}

// The handwriting model must be exactly the file that was tested.
const sha = createHash('sha256').update(readFileSync('public/vendor/handwriting/rec.onnx')).digest('hex')
if (sha !== '5435fd747c9e0efe15a96d0b378d5bd157e9492ed8fd80edf08f30d02fa24634') throw new Error('The handwriting model is not the expected file. Stopping, to be safe.')

// English words, commonest first, with how strongly the handwriting reader should favour them.
const list = (kind, tier) => JSON.parse(readFileSync(`node_modules/wordlist-english/${kind}-words-${tier}.json`, 'utf8'))
writeFileSync('public/vendor/handwriting/words.json', JSON.stringify([[10, 3], [20, 2.6], [35, 2.2], [40, 1.8], [50, 1.6]].map(([t, w]) => [w, ['english', 'american', 'british'].flatMap(k => list(k, t))])))

// Licences of everything that ships in the app: MIT, Apache, BSD and OFL all ask for their notice to travel along.
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')).packages, seen = new Set(), out = [`INKWELL NOTES - OPEN-SOURCE LICENCES

Inkwell Notes includes the software and fonts below. Each belongs to its authors and is used under its own licence.

Handwriting model: PP-OCRv6 small recognition, by the PaddlePaddle authors (arXiv:2606.13108), Apache-2.0,
  https://huggingface.co/PaddlePaddle/PP-OCRv6_small_rec_onnx
Text recognition data: Tesseract OCR "eng" (Apache-2.0), https://github.com/tesseract-ocr/tessdata_best
`]
for (const [dir, p] of Object.entries(lock)) {
  if (!dir || p.dev || !existsSync(dir + '/package.json')) continue
  const pkg = JSON.parse(readFileSync(dir + '/package.json', 'utf8')), key = pkg.name + '@' + pkg.version
  if (seen.has(key) || pkg.name === 'empty-npm-package') continue
  seen.add(key)
  const texts = readdirSync(dir).filter(f => /^(licen[cs]e|notice|copying|copyright)/i.test(f) && statSync(dir + '/' + f).isFile()).map(f => readFileSync(dir + '/' + f, 'utf8').trim())
  const who = typeof pkg.author === 'string' ? pkg.author : pkg.author?.name, repo = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url
  out.push(`${'='.repeat(78)}\n${key}  (${pkg.license || p.license || 'see project'})${who ? '\nBy ' + who : ''}${repo ? '\n' + repo : ''}\n\n${texts.join('\n\n') || 'Licence text: https://spdx.org/licenses/' + (pkg.license || p.license) + '.html'}\n`)
}
writeFileSync('public/licenses.txt', out.join('\n'))
console.log('licences:', seen.size, 'packages')
