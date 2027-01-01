import { marked } from 'marked'
import katex from 'katex'
import DOMPurify from 'dompurify'

marked.setOptions({ gfm: true, breaks: true })

const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

function tex(src, display) {
  try { return katex.renderToString(src, { displayMode: display, throwOnError: false, trust: false, maxSize: 50, maxExpand: 500 }) }
  catch { return esc(src) }
}

function youtubeId(url) {
  const m = url.match(/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([\w-]{11})(?:[?&#]|$)/)
  return m && m[1]
}

/* Nothing is asked from YouTube until the video is tapped. */
globalThis.document?.addEventListener('click', e => {
  const a = e.target.closest?.('a.yt-load'), id = a && youtubeId(a.href)
  if (!id) return
  e.preventDefault(); e.stopPropagation()
  const f = document.createElement('iframe')
  f.title = 'YouTube video'; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'
  f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation')
  f.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1`
  a.replaceWith(f)
}, true)

/* ---------- XSS guard: everything rendered from Markdown passes through these rules ---------- */
const SAFE_HREF = /^(?:https?:|mailto:)/i
const SAFE_SRC = /^(?:blob:|data:image\/(?:png|jpe?g|gif|webp);base64,)/i
DOMPurify.addHook('uponSanitizeElement', (node, data) => {
  if (data.tagName === 'input' && node.getAttribute?.('type') !== 'checkbox') node.remove()
})
DOMPurify.addHook('afterSanitizeAttributes', node => {
  if (node.tagName === 'A') {
    const href = node.getAttribute('href')
    if (href && !(SAFE_HREF.test(href) || (href.startsWith('blob:') && node.hasAttribute('download')))) node.removeAttribute('href')
    if (node.getAttribute('href')) { node.setAttribute('target', '_blank'); node.setAttribute('rel', 'noopener noreferrer nofollow') }
  }
  if ((node.tagName === 'IMG' || node.tagName === 'AUDIO' || node.tagName === 'VIDEO') && node.hasAttribute('src') && !SAFE_SRC.test(node.getAttribute('src'))) node.removeAttribute('src')
  if (node.tagName === 'BLOCKQUOTE' && /^\s*["\u201c\u2018']/.test(node.textContent)) node.classList.add('hang')
  // inline styles are only kept on maths (KaTeX needs them)
  if (node.hasAttribute?.('style') && !(node.closest && node.closest('.katex'))) node.removeAttribute('style')
})
const PURIFY = {
  ADD_ATTR: ['data-wiki', 'data-task', 'target', 'download'],
  FORBID_TAGS: ['style', 'form', 'button', 'textarea', 'select', 'object', 'embed', 'base', 'meta', 'link'],
  FORBID_ATTR: ['srcset', 'action', 'formaction', 'xlink:href'],
  // DOMPurify's default rule plus blob: (attachments); the hooks above narrow href/src further
  ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|blob):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i,
  ALLOW_DATA_ATTR: false
}

/** fileUrls: { [fileId]: { url, type, name } } */
export function renderMarkdown(src, fileUrls = {}) {
  src = (src || '').replace(/\*\*(\s*)([^*\n]*?\S)(\s*)\*\*/g, '$1**$2**$3')      // spaces just inside the stars would leave them showing
  const stash = []
  const keep = html => { stash.push(html); return `@@K${stash.length - 1}@@` }
  let s = (src || '').replace(/@@K\d+@@/g, '')
  s = s.replace(/```[\s\S]*?```/g, m => keep(marked.parse(m)))
  s = s.replace(/\$\$([\s\S]+?)\$\$/g, (_, t) => keep(tex(t, true)))
  s = s.replace(/(^|[^\\$])\$([^$\n]+?)\$/g, (_, p, t) => p + keep(tex(t, false)))
  s = s.replace(/!\[\[file:([\w]+)(?:\|([^\]]*))?\]\]/g, (_, id, name) => {
    const f = fileUrls[id]
    if (!f) return keep(`<span class="missing">[attachment ${esc(name || id)}]</span>`)
    if (f.type.startsWith('image/')) return keep(`<img src="${f.url}" alt="${esc(name || f.name)}">`)
    if (f.type.startsWith('audio/')) return keep(`<div class="audio"><span>${esc(name || f.name)}</span><audio controls aria-label="${esc(name || f.name)}" src="${f.url}"></audio></div>`)
    if (f.type.startsWith('video/')) return keep(`<video controls aria-label="${esc(name || f.name)}" src="${f.url}"></video>`)
    return keep(`<a href="${f.url}" download="${esc(f.name)}">${esc(f.name)}</a>`)
  })
  s = s.replace(/\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g, (_, t, label) =>
    keep(`<a class="wikilink" data-wiki="${esc(t.trim())}">${esc(label || t)}</a>`))
  s = s.replace(/^\s*(https?:\/\/\S+)\s*$/gm, (line, url) => {
    const id = youtubeId(url)
    return id ? keep(`<div class="embed"><a class="yt-load" href="https://www.youtube.com/watch?v=${id}"><b>Play YouTube video</b><small>Loads from YouTube, so Google will see this visit</small></a></div>`) : line
  })
  let html = marked.parse(s)
  let ti = 0
  html = html.replace(/<input (checked="" )?disabled="" type="checkbox">/g, (_, c) =>
    `<input type="checkbox" data-task="${ti++}" ${c ? 'checked' : ''}>`)
  html = html.replace(/@@K(\d+)@@/g, (_, i) => stash[+i] ?? '')
  return DOMPurify.sanitize(html, PURIFY)
}

/** Standalone HTML for "Publish": everything escaped + sanitised, strict CSP inside the file. */
export function publishHtml(title, md, drawing) {
  const body = renderMarkdown(md), maths = body.includes('class="katex')     // only maths needs the outside style sheet
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'${maths ? ' https://cdn.jsdelivr.net; font-src https://cdn.jsdelivr.net' : ''}; img-src data:">
<title>${esc(title)}</title>
${maths ? '<link rel="stylesheet" crossorigin="anonymous" integrity="sha384-WwGtaC6ywCHxA5cstpj/3+xIZvTez8dq2IcBQaXRkenHZ7FVVq1ZROtURwfbtTlG" href="https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/katex.min.css">' : ''}
<style>body{max-width:760px;margin:40px auto;padding:0 20px;font:17px/1.7 Georgia,serif;color:#2b2218;background:#f6eedb}h1,h2,h3{font-family:Georgia,serif}table{border-collapse:collapse}td,th{border:1px solid #c9b48a;padding:6px 10px}img,video,svg{max-width:100%;height:auto}code,pre{background:#efe3c6;padding:2px 5px;border-radius:4px}</style></head>
<body><h1>${esc(title)}</h1>${body}${drawing || ''}</body></html>`
}
