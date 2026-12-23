/* AES-256-GCM + PBKDF2-SHA256 via the browser's Web Crypto API (keys never leave memory). */
const te = new TextEncoder(), td = new TextDecoder()
export const ITER = 600000 // OWASP 2023 recommendation for PBKDF2-HMAC-SHA256
export const rand = n => crypto.getRandomValues(new Uint8Array(n))
export const cryptoReady = () => !!(globalThis.isSecureContext && globalThis.crypto && crypto.subtle)

export async function kdf(pass, salt, iter = ITER) {
  const base = await crypto.subtle.importKey('raw', te.encode(pass.normalize('NFKC')), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey'])
}
export const newDataKey = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])
export async function wrapKey(dek, kek) {
  const iv = rand(12)
  return { iv, w: new Uint8Array(await crypto.subtle.wrapKey('raw', dek, kek, { name: 'AES-GCM', iv })) }
}
export function unwrapKey({ iv, w }, kek, extractable = false) {
  return crypto.subtle.unwrapKey('raw', w, kek, { name: 'AES-GCM', iv }, { name: 'AES-GCM', length: 256 }, extractable, ['encrypt', 'decrypt'])
}
export async function encBytes(key, bytes, aad) {
  const iv = rand(12)
  return { iv, ct: new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, bytes)) }
}
export async function decBytes(key, box, aad) {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.iv, additionalData: aad }, key, box.ct))
}
export const aad = (kind, id) => te.encode('inkwell:' + kind + ':' + id)
export const encJSON = (key, obj, ad) => encBytes(key, te.encode(JSON.stringify(obj)), ad)
export const decJSON = async (key, box, ad) => JSON.parse(td.decode(await decBytes(key, box, ad)))

export function b64(bytes) {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
export function unb64(str) {
  const s = atob(str), out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out
}
async function pipe(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer())
}
export const gzip = bytes => globalThis.CompressionStream ? pipe(bytes, new CompressionStream('gzip')) : bytes
export const gunzip = bytes => (bytes[0] === 0x1f && bytes[1] === 0x8b) ? pipe(bytes, new DecompressionStream('gzip')) : bytes
export const utf8 = s => te.encode(s)
export const fromUtf8 = b => td.decode(b)
