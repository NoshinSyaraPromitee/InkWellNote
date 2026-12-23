/* Passphrase screens shown on the lantern splash: create the encrypted vault, or unlock it.
   Wrong guesses are slowed down; the real protection is the PBKDF2 (600k rounds) + AES-256 key. */
import React, { useEffect, useState } from 'react'
import { Lock, Eye, EyeOff } from 'lucide-react'
import { createVault, unlock, eraseEverything } from '../lib/db'
import { cryptoReady } from '../lib/crypto'

const COMMON = ['password', '12345678', '123456789', 'qwertyui', 'iloveyou', '11111111', 'password1', 'abcdefgh', 'inkwellnotes']
export function strength(p) {
  if (!p) return 0
  let s = Math.min(4, Math.floor(p.length / 4))
  s += [/[a-z]/, /[A-Z]/, /\d/, /[^\w\s]/].filter(r => r.test(p)).length
  if (/\s/.test(p.trim()) && p.length >= 14) s += 2 // passphrases of several words are strong
  if (COMMON.includes(p.toLowerCase()) || /^(.)\1+$/.test(p)) s = 0
  return Math.min(4, Math.floor(s / 2))
}
const LABEL = ['Too weak', 'Weak', 'Okay', 'Good', 'Strong']
const KEY = 'inkwell-guard'
const guard = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { fails: 0, until: 0 } } catch { return { fails: 0, until: 0 } } }
const setGuard = g => { try { localStorage.setItem(KEY, JSON.stringify(g)) } catch { /* private mode */ } }

function PassInput({ value, onChange, placeholder, autoFocus, autoComplete }) {
  const [vis, setVis] = useState(false)
  return <div className="lg-pass">
    <input type={vis ? 'text' : 'password'} value={value} placeholder={placeholder} autoFocus={autoFocus} autoComplete={autoComplete}
      spellCheck={false} autoCapitalize="off" maxLength={256} onChange={e => onChange(e.target.value)} />
    <button type="button" onClick={() => setVis(v => !v)} aria-label={vis ? 'Hide' : 'Show'}>{vis ? <EyeOff size={18} /> : <Eye size={18} />}</button>
  </div>
}

export default function LockGate({ hasVault, onUnlocked }) {
  const [p1, setP1] = useState(''), [p2, setP2] = useState('')
  const [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const [wait, setWait] = useState(0), [erase, setErase] = useState(false), [eraseText, setEraseText] = useState('')
  useEffect(() => {
    const tick = () => setWait(Math.max(0, Math.ceil((guard().until - Date.now()) / 1000)))
    tick(); const t = setInterval(tick, 500); return () => clearInterval(t)
  }, [])

  if (!cryptoReady()) return <div className="lg-box"><h2><Lock size={18} /> Secure connection needed</h2>
    <p>Inkwell encrypts your notes, which browsers only allow on <b>https://</b> or <b>localhost</b>. Open it through the USB link (http://localhost:4173) or your https site.</p></div>

  const create = async e => {
    e.preventDefault(); setErr('')
    if (p1.length < 8) return setErr('Use at least 8 characters.')
    if (strength(p1) < 2) return setErr('Please choose a stronger passphrase (a few words works well).')
    if (p1 !== p2) return setErr('The two passphrases do not match.')
    setBusy(true)
    try { await createVault(p1); setP1(''); setP2(''); onUnlocked() } catch (x) { setErr('Could not create the vault: ' + x.message) }
    setBusy(false)
  }
  const open = async e => {
    e.preventDefault(); setErr('')
    if (wait > 0 || !p1) return
    setBusy(true)
    try {
      await unlock(p1); setGuard({ fails: 0, until: 0 }); setP1(''); onUnlocked()
    } catch (x) {
      const g = guard(); g.fails++
      if (g.fails >= 5) g.until = Date.now() + Math.min(3600, 30 * 2 ** (g.fails - 5)) * 1000
      setGuard(g)
      setErr(x.message === 'WRONG_PASSPHRASE' ? `Wrong passphrase (${g.fails} attempt${g.fails > 1 ? 's' : ''}).` : 'Could not unlock: ' + x.message)
    }
    setBusy(false)
  }
  const wipe = async () => { await eraseEverything(); location.reload() }

  if (!hasVault) {
    const s = strength(p1)
    return <form className="lg-box" onSubmit={create}>
      <h2><Lock size={18} /> Create your passphrase</h2>
      <PassInput value={p1} onChange={setP1} placeholder="Passphrase (e.g. three or four words)" autoFocus autoComplete="new-password" />
      <div className={'lg-meter s' + s}><i /><span>{p1 ? LABEL[s] : ' '}</span></div>
      <PassInput value={p2} onChange={setP2} placeholder="Type it again" autoComplete="new-password" />
      {err && <p className="lg-err">{err}</p>}
      <button className="lg-go" disabled={busy}>{busy ? 'Sealing the vault\u2026' : 'Create & enter'}</button>
    </form>
  }
  return <form className="lg-box" onSubmit={open}>
    <h2><Lock size={18} /> Welcome back</h2>
    <PassInput value={p1} onChange={setP1} placeholder="Passphrase" autoFocus autoComplete="current-password" />
    {err && <p className="lg-err">{err}</p>}
    {wait > 0 && <p className="lg-err">Too many attempts - try again in {wait}s.</p>}
    <button className="lg-go" disabled={busy || wait > 0}>{busy ? 'Unlocking\u2026' : 'Unlock'}</button>
    {!erase ? <button type="button" className="lg-link" onClick={() => setErase(true)}>Forgot it?</button>
      : <div className="lg-erase">
        <p>Without the passphrase the notes can't be decrypted. You can erase this device's vault and start again (backups you exported stay usable with their own password).</p>
        <input value={eraseText} onChange={e => setEraseText(e.target.value)} placeholder='Type ERASE to confirm' />
        <button type="button" className="lg-danger" disabled={eraseText !== 'ERASE'} onClick={wipe}>Erase everything</button>
      </div>}
  </form>
}
