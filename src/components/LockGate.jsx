/* Passphrase screens shown on the lantern splash: create the encrypted vault, or unlock it.
   Wrong guesses are slowed down; the real protection is the PBKDF2 (600k rounds) + AES-256 key. */
import React, { useEffect, useState } from 'react'
import { Lock, Eye, EyeOff, KeyRound, Copy, Download } from 'lucide-react'
import { createVault, unlock, eraseEverything, hasRecovery, resetPassphrase } from '../lib/db'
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

/* Which version of the terms was accepted on this device. Change the date when the page changes, and everyone is told once. */
const TERMS = '2027-01-02'
export const agreed = () => { try { localStorage.setItem('inkwell-terms', TERMS) } catch { /* private mode */ } }
export const termsAreNew = () => { try { return localStorage.getItem('inkwell-terms') !== TERMS } catch { return false } }

function PassInput({ value, onChange, placeholder, autoFocus, autoComplete }) {
  const [vis, setVis] = useState(false)
  return <div className="lg-pass">
    <input type={vis ? 'text' : 'password'} value={value} placeholder={placeholder} aria-label={placeholder} autoFocus={autoFocus} autoComplete={autoComplete}
      spellCheck={false} autoCapitalize="off" maxLength={256} onChange={e => onChange(e.target.value)} />
    <button type="button" onClick={() => setVis(v => !v)} aria-label={vis ? 'Hide passphrase' : 'Show passphrase'}>{vis ? <EyeOff size={18} /> : <Eye size={18} />}</button>
  </div>
}

/* The recovery key, shown once with ways to keep it. */
export function RecoveryKey({ code }) {
  const [copied, setCopied] = useState(false)
  const save = () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([`Inkwell Notes recovery key\n\n${code}\n\nUse it on the lock screen under "Forgot it?" to set a new passphrase.\nAnyone with this key and your device can open your notes, so keep it private.\n`], { type: 'text/plain' }))
    a.download = 'inkwell-recovery-key.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000)
  }
  return <div className="rec-key">
    <code>{code}</code>
    <span><button type="button" className="btn" onClick={() => navigator.clipboard.writeText(code).then(() => setCopied(true), () => {})}><Copy size={15} /> {copied ? 'Copied' : 'Copy'}</button>
      <button type="button" className="btn" onClick={save}><Download size={15} /> Save as file</button></span>
  </div>
}

export default function LockGate({ hasVault, onUnlocked }) {
  const [agree, setAgree] = useState(false), [p1, setP1] = useState(''), [p2, setP2] = useState('')
  const [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const [wait, setWait] = useState(0), [forgot, setForgot] = useState(false), [erase, setErase] = useState(false), [eraseText, setEraseText] = useState('')
  const [code, setCode] = useState(''), [newKey, setNewKey] = useState(''), [canReset, setCanReset] = useState(false)
  useEffect(() => { if (hasVault) hasRecovery().then(setCanReset, () => {}) }, [hasVault])
  useEffect(() => {
    const tick = () => setWait(Math.max(0, Math.ceil((guard().until - Date.now()) / 1000)))
    tick(); const t = setInterval(tick, 500); return () => clearInterval(t)
  }, [])

  if (!cryptoReady()) return <div className="lg-box"><h2><Lock size={18} /> Secure connection needed</h2>
    <p>Inkwell encrypts your notes, which browsers only allow on <b>https://</b> or <b>localhost</b>. Open it through the USB link (http://localhost:4173) or your https site.</p></div>

  const weak = () => p1.length < 8 ? 'Use at least 8 characters.' : strength(p1) < 2 ? 'Please choose a stronger passphrase (a few words works well).' : p1 !== p2 ? 'The two passphrases do not match.' : ''
  const missed = () => {                                                  // wrong passphrase or recovery key: slow down guessing
    const g = guard(); g.fails++
    if (g.fails >= 5) g.until = Date.now() + Math.min(3600, 30 * 2 ** (g.fails - 5)) * 1000
    setGuard(g); return `(${g.fails} attempt${g.fails > 1 ? 's' : ''})`
  }
  const create = async e => {
    e.preventDefault(); const no = weak() || (!agree && 'Please tick the box to agree to the terms first.'); setErr(no || ''); if (no) return
    setBusy(true); agreed()
    try { const k = await createVault(p1); setP1(''); setP2(''); setNewKey(k) } catch (x) { setErr('Could not create the vault: ' + x.message) }
    setBusy(false)
  }
  const open = async e => {
    e.preventDefault(); setErr('')
    if (wait > 0 || !p1) return
    setBusy(true)
    try {
      await unlock(p1); setGuard({ fails: 0, until: 0 }); setP1(''); onUnlocked()
    } catch (x) {
      setErr(x.message === 'WRONG_PASSPHRASE' ? `Wrong passphrase ${missed()}.` : 'Could not unlock: ' + x.message)
    }
    setBusy(false)
  }
  const reset = async e => {
    e.preventDefault(); if (wait > 0) return
    setErr(weak()); if (weak()) return
    setBusy(true)
    try { await resetPassphrase(code, p1); setGuard({ fails: 0, until: 0 }); setP1(''); setP2(''); setCode(''); onUnlocked() } catch (x) { setErr(x.message === 'WRONG_CODE' ? `That recovery key is not right ${missed()}.` : 'Could not reset: ' + x.message) }
    setBusy(false)
  }
  const wipe = async () => { await eraseEverything(); location.reload() }

  if (newKey) return <div className="lg-box">
    <h2><KeyRound size={18} /> Your recovery key</h2>
    <p>If you ever forget your passphrase, this key lets you set a new one. It is shown only now, so save it somewhere safe.</p>
    <RecoveryKey code={newKey} />
    <button className="lg-go" onClick={() => { setNewKey(''); onUnlocked() }}>I saved it, open my notes</button>
  </div>
  if (!hasVault) {
    const s = strength(p1)
    return <form className="lg-box" onSubmit={create}>
      <h2><Lock size={18} /> Create your passphrase</h2>
      <PassInput value={p1} onChange={setP1} placeholder="Passphrase (e.g. three or four words)" autoFocus autoComplete="new-password" />
      <div className={'lg-meter s' + s}><i /><span>{p1 ? LABEL[s] : ' '}</span></div>
      <PassInput value={p2} onChange={setP2} placeholder="Type it again" autoComplete="new-password" />
      {err && <p className="lg-err" role="alert">{err}</p>}
      <label className="lg-agree"><input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} /><span>I agree to the <a href="/privacy.html#terms" target="_blank" rel="noopener">Terms and conditions</a> and have read the <a href="/privacy.html#privacy" target="_blank" rel="noopener">Privacy policy</a>.</span></label>
      <button className="lg-go" disabled={busy}>{busy ? 'Sealing the vault\u2026' : 'Create & enter'}</button>
      <p className="lg-terms">Free, no account needed. Your notes stay on this device.</p>
    </form>
  }
  const back = () => { setForgot(false); setErase(false); setErr(''); setP1(''); setP2('') }
  if (forgot) return <form className="lg-box" onSubmit={reset}>
    <h2><KeyRound size={18} /> Reset passphrase</h2>
    {canReset ? <>
      <div className="lg-pass"><input aria-label="Recovery key" value={code} onChange={e => setCode(e.target.value)} placeholder="Recovery key" autoFocus autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={60} /></div>
      <PassInput value={p1} onChange={setP1} placeholder="New passphrase" autoComplete="new-password" />
      <PassInput value={p2} onChange={setP2} placeholder="New passphrase again" autoComplete="new-password" />
      {err && <p className="lg-err" role="alert">{err}</p>}
      {wait > 0 && <p className="lg-err" role="alert">Too many attempts - try again in {wait}s.</p>}
      <button className="lg-go" disabled={busy || wait > 0 || !code.trim()}>{busy ? 'Resetting\u2026' : 'Reset and open'}</button>
    </> : <p>This vault has no recovery key yet, so the passphrase can't be reset. If you remember it later, unlock and create a key in Settings.</p>}
    {!erase ? <button type="button" className="lg-link" onClick={() => setErase(true)}>{canReset ? 'I lost the recovery key too' : 'Start again without my notes'}</button>
      : <div className="lg-erase">
        <p>Without the passphrase or the recovery key, the notes can't be decrypted. You can erase this device's vault and start again (backups you exported stay usable with their own password).</p>
        <input aria-label="Type ERASE to confirm" value={eraseText} onChange={e => setEraseText(e.target.value)} placeholder='Type ERASE to confirm' />
        <button type="button" className="lg-danger" disabled={eraseText !== 'ERASE'} onClick={wipe}>Erase everything</button>
      </div>}
    <button type="button" className="lg-link" onClick={back}>Back</button>
  </form>
  return <form className="lg-box" onSubmit={open}>
    <h2><Lock size={18} /> Welcome back</h2>
    <PassInput value={p1} onChange={setP1} placeholder="Passphrase" autoFocus autoComplete="current-password" />
    {err && <p className="lg-err" role="alert">{err}</p>}
    {wait > 0 && <p className="lg-err" role="alert">Too many attempts - try again in {wait}s.</p>}
    <button className="lg-go" disabled={busy || wait > 0}>{busy ? 'Unlocking\u2026' : 'Unlock'}</button>
    <button type="button" className="lg-link" onClick={() => { setForgot(true); setErr(''); setP1('') }}>Forgot it?</button>
  </form>
}
