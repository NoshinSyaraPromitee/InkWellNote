import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

/* Hardened: no eval, no XFA forms, no remote fetching; only real PDFs are accepted. */
export async function openPdf(bytesOrBlob) {
  const data = bytesOrBlob instanceof Uint8Array ? bytesOrBlob.slice() : new Uint8Array(await bytesOrBlob.arrayBuffer())
  if (String.fromCharCode(...data.subarray(0, 5)) !== '%PDF-') throw new Error('Not a PDF file')
  return pdfjs.getDocument({ data, isEvalSupported: false, enableXfa: false, disableAutoFetch: true, disableStream: true, stopAtErrors: false }).promise
}

export async function pdfText(doc) {
  const out = []
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i)
    const c = await p.getTextContent()
    out.push(c.items.map(it => it.str).join(' '))
  }
  return out.join('\n')
}
