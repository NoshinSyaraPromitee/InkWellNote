import InstallButton from './InstallButton'
import React, { useEffect, useRef, useState } from 'react'
import { X, Zap, ListChecks, ShieldCheck } from 'lucide-react'
import { changePassphrase, createRecovery, hasRecovery, eraseEverything } from '../lib/db'
import { exportBackup, importBackup } from '../lib/backup'
import { loader } from '../lib/loader'
import { THEMES } from '../lib/themes'
import { strength, RecoveryKey } from './LockGate'
import { posterUrl } from './Decor'

export function QuickCapture({ onSave, onClose, initialChecklist }) {
  const [text, setText] = useState(initialChecklist ? '- [ ] ' : '')
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal paper quick" onClick={e => e.stopPropagation()}>
        <div className="row"><h2><Zap size={20} /> Quick capture</h2><span className="grow" /><button onClick={onClose}><X /></button></div>
        <textarea autoFocus value={text} maxLength={20000} onChange={e => setText(e.target.value)} placeholder="Jot it down before it slips away..."
          onKeyDown={e => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) onSave(text)
            if (e.key === 'Enter' && !e.ctrlKey) {
              const line = text.slice(0, e.target.selectionStart).split('\n').pop()
              if (/^- \[ \] ./.test(line)) { e.preventDefault(); const p = e.target.selectionStart; setText(text.slice(0, p) + '\n- [ ] ' + text.slice(p)) }
            }
          }} />
        <div className="row">
          <button className="btn" onClick={() => setText(t => t + (t && !t.endsWith('\n') ? '\n' : '') + '- [ ] ')}><ListChecks size={16} /> Checklist item</button>
          <span className="grow" />
          <button className="btn primary" onClick={() => onSave(text)}>Save</button>
        </div>
      </div>
    </div>)
}

function PassForm({ fields, submit, label, onDone }) {
  const [v, setV] = useState(fields.map(() => '')), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)
  const go = async e => {
    e.preventDefault(); setMsg(''); setBusy(true)
    try { const r = await submit(v); setV(fields.map(() => '')); setMsg(r || 'Done.'); onDone?.() } catch (x) { setMsg(x.message) }
    setBusy(false)
  }
  return <form className="pass-form" onSubmit={go}>
    {fields.map((f, i) => <input key={i} type="password" placeholder={f} value={v[i]} maxLength={256} autoComplete="off"
      onChange={e => setV(a => a.map((x, k) => k === i ? e.target.value : x))} />)}
    <button className="btn primary" disabled={busy}>{label}</button>
    {msg && <span className="pass-msg">{msg}</span>}
  </form>
}

export function SettingsView({ settings, setSettings, lockNow }) {
  const file = useRef(null)
  const [msg, setMsg] = useState('')
  const [pendingFile, setPendingFile] = useState(null)
  const [eraseText, setEraseText] = useState('')
  const [recovery, setRecovery] = useState(null), [recCode, setRecCode] = useState('')
  useEffect(() => { hasRecovery().then(setRecovery, () => {}) }, [])
  const set = patch => setSettings({ ...settings, ...patch })
  const needStrong = p => { if (p.length < 8 || strength(p) < 2) throw new Error('Use a stronger password (8+ characters, a few words works well).') }

  const doImport = async (f, password) => {
    const r = await loader.run('Unfolding your backup', () => importBackup(f, password))
    if (r === 'needs-password') { setPendingFile(f); return 'This backup is password-protected - enter its password.' }
    setPendingFile(null); const done = `Imported ${r} note${r === 1 ? '' : 's'}.`; setMsg(done); return done
  }
  return (
    <div className="view-panel paper settings">
      <h2>Settings</h2>
      <h3>Theme</h3>
      <div className="theme-pick">
        {Object.entries(THEMES).map(([k, t]) => <button key={k} className={'theme-swatch ts-' + k + (settings.theme === k ? ' on' : '')} onClick={() => set({ theme: k })}>
          <span className="sw" style={{ background: `url(${posterUrl(k, settings.mode === 'dark')}) 62% 50%/cover` }} /><b>{t.name}</b></button>)}
      </div>
      <h3>Appearance</h3>
      <div className="row">
        <label><input type="radio" checked={settings.mode !== 'dark'} onChange={() => set({ mode: 'light' })} /> Light</label>
        <label><input type="radio" checked={settings.mode === 'dark'} onChange={() => set({ mode: 'dark' })} /> Dark</label>
      </div>
      <div className="row">
        <span>Note library opens as</span>
        <label><input type="radio" checked={settings.homeView !== 'list'} onChange={() => set({ homeView: 'gallery' })} /> 3D gallery</label>
        <label><input type="radio" checked={settings.homeView === 'list'} onChange={() => set({ homeView: 'list' })} /> List</label>
      </div>
      <label><input type="checkbox" checked={settings.splash !== false} onChange={e => set({ splash: e.target.checked })} /> Play the intro when the app opens</label>
      <label><input type="checkbox" checked={settings.liveBg !== false} onChange={e => set({ liveBg: e.target.checked })} /> Moving background (turn off to save battery)</label>
      <h3>App</h3>
      <p className="muted">Install Inkwell on this tablet so it opens like a normal app, full screen and offline.</p>
      <div className="row"><InstallButton variant="settings" /></div>
      <h3>Your name</h3>
      <input className="name-input" value={settings.userName || ''} maxLength={60} placeholder="Shown as your avatar initial" onChange={e => set({ userName: e.target.value })} />
      <h3>Stylus</h3>
      <label><input type="checkbox" checked={settings.penOnly} onChange={e => set({ penOnly: e.target.checked })} /> Pen-only drawing (fingers scroll / pan). Turns on automatically the first time your stylus touches the screen.</label>

      <h3><ShieldCheck size={18} /> Security</h3>
      <p className="muted">Notes, drawings, PDFs and recordings are encrypted on this device (AES-256-GCM). The key is made from your passphrase and only kept in memory while the app is unlocked.</p>
      <div className="row">
        <span>Lock automatically after</span>
        <select value={settings.autoLock} onChange={e => set({ autoLock: +e.target.value })}>
          {[[1, '1 minute'], [5, '5 minutes'], [15, '15 minutes'], [30, '30 minutes'], [60, '1 hour'], [0, 'Never']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <span>of inactivity</span>
        <button className="btn" onClick={lockNow}>Lock now</button>
      </div>
      <label><input type="checkbox" checked={!!settings.lockOnHide} onChange={e => set({ lockOnHide: e.target.checked })} /> Lock as soon as I switch to another app</label>
      <label><input type="checkbox" checked={!!settings.blurOnHide} onChange={e => set({ blurOnHide: e.target.checked })} /> Hide note contents in the app switcher</label>
      <h4>Change passphrase</h4>
      <PassForm fields={['Current passphrase', 'New passphrase', 'New passphrase again']} label="Change" submit={async ([a, b, c]) => {
        needStrong(b); if (b !== c) throw new Error('The new passphrases do not match.')
        try { await loader.run('Re-sealing the vault', () => changePassphrase(a, b)) } catch (x) { throw new Error(x.message === 'WRONG_PASSPHRASE' ? 'Current passphrase is wrong.' : x.message) }
        return 'Passphrase changed.'
      }} />
      <h4>Recovery key</h4>
      <p className="muted">{recovery ? 'You have a recovery key. Creating a new one makes the old one stop working.' : 'You have no recovery key yet. Without one, a forgotten passphrase cannot be reset.'} Use it on the lock screen under "Forgot it?".</p>
      {recCode ? <><RecoveryKey code={recCode} /><p className="muted">Save it now: it is shown only once.</p></>
        : <PassForm fields={['Current passphrase']} label={recovery ? 'Create a new key' : 'Create recovery key'} submit={async ([a]) => {
          try { setRecCode(await loader.run('Cutting your key', () => createRecovery(a))); setRecovery(true) } catch (x) { throw new Error(x.message === 'WRONG_PASSPHRASE' ? 'Current passphrase is wrong.' : x.message) }
        }} />}

      <h3>Backup &amp; move notes</h3>
      <p className="muted">Backups are encrypted with their own password, so they're safe to keep on Google Drive or a USB stick. Import them here or on another device.</p>
      <h4>Export an encrypted backup</h4>
      <PassForm fields={['Backup password', 'Backup password again']} label="Export backup" submit={async ([a, b]) => {
        needStrong(a); if (a !== b) throw new Error('The passwords do not match.')
        const n = await loader.run('Folding your backup', () => exportBackup(a))
        return `Saved ${n} notes to your Downloads folder.`
      }} />
      <h4>Import a backup</h4>
      <div className="row">
        <button className="btn" onClick={() => file.current.click()}>Choose backup file</button>
        <input ref={file} type="file" accept=".inkwell,.json,application/json,application/octet-stream" hidden onChange={async e => {
          const f = e.target.files[0]; e.target.value = ''
          if (!f) return
          try { setMsg(await doImport(f)) } catch (x) { setMsg('Import failed: ' + x.message) }
        }} />
        {msg && <span className="pass-msg">{msg}</span>}
      </div>
      {pendingFile && <PassForm fields={['Backup password']} label="Unlock & import" submit={([p]) => doImport(pendingFile, p)} />}

      <h3>Storage</h3>
      <button className="btn" onClick={async () => { const ok = await navigator.storage?.persist?.(); setMsg(ok ? 'Storage is persistent - the browser will not clear your notes.' : 'Browser declined persistent storage (install the app to improve this).') }}>Make storage persistent</button>

      <h3>About</h3>
      <p className="muted">Your notes stay encrypted on this device. <a href="/privacy.html" target="_blank" rel="noopener">Privacy and terms</a> &middot; <a href="/licenses.txt" target="_blank" rel="noopener">Open-source licences</a></p>
      <h3 className="danger-h">Erase this device</h3>
      <p className="muted">Deletes the vault, settings and offline cache from this device. Export a backup first if you want to keep anything.</p>
      <div className="row">
        <input className="name-input" value={eraseText} onChange={e => setEraseText(e.target.value)} placeholder="Type ERASE to confirm" />
        <button className="btn danger" disabled={eraseText !== 'ERASE'} onClick={async () => { await eraseEverything(); location.reload() }}>Erase everything</button>
      </div>
    </div>)
}
