// Copies the OCR engine into public/vendor so the app never loads code from a CDN (offline + strict CSP).
import { mkdirSync, copyFileSync, existsSync, statSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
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

// Licences of everything that ships in the app: MIT, Apache, BSD and OFL all ask for their notice to travel along.
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')).packages, seen = new Set(), out = [`INKWELL NOTES - OPEN-SOURCE LICENCES

Inkwell Notes includes the software and fonts below. Each belongs to its authors and is used under its own licence.

Handwriting model (downloaded on first use, not included here): TrOCR small handwritten, by Microsoft
  (Li et al., "TrOCR", arXiv:2109.10282), from https://github.com/microsoft/unilm (MIT licence),
  converted for the browser by Xenova: https://huggingface.co/Xenova/trocr-small-handwritten
Text recognition data: Tesseract OCR "eng" (Apache-2.0), https://github.com/tesseract-ocr/tessdata_best
`]
for (const [dir, p] of Object.entries(lock)) {
  if (!dir || p.dev || !existsSync(dir + '/package.json')) continue
  const pkg = JSON.parse(readFileSync(dir + '/package.json', 'utf8')), key = pkg.name + '@' + pkg.version
  if (seen.has(key) || pkg.name === 'empty-npm-package') continue
  seen.add(key)
  const texts = readdirSync(dir).filter(f => /^(licen[cs]e|notice|copying)/i.test(f) && statSync(dir + '/' + f).isFile()).map(f => readFileSync(dir + '/' + f, 'utf8').trim())
  const who = typeof pkg.author === 'string' ? pkg.author : pkg.author?.name, repo = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url
  out.push(`${'='.repeat(78)}\n${key}  (${pkg.license || p.license || 'see project'})${who ? '\nBy ' + who : ''}${repo ? '\n' + repo : ''}\n\n${texts.join('\n\n') || 'Licence text: https://spdx.org/licenses/' + (pkg.license || p.license) + '.html'}\n`)
}
writeFileSync('public/licenses.txt', out.join('\n'))
console.log('licences:', seen.size, 'packages')
