/* The landing / lock screen. It sits on top of the theme's live scene (the same canvas the app uses,
   so the scene is already running when you unlock), with a lock-screen clock and a frosted passphrase card. */
import React, { useEffect, useState } from 'react'
import LockGate from './LockGate'
import InstallButton from './InstallButton'

export const BUILD = '4.6'
const fmtTime = d => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const fmtDate = d => d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })

function Clock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 15000); return () => clearInterval(t) }, [])
  return <div className="gate-clock">
    <time className="gc-time">{fmtTime(now)}</time>
    <span className="gc-date">{fmtDate(now)}</span>
  </div>
}

export default function Gate({ theme, mode, hasVault, intro, ready, leaving, onUnlocked }) {
  return <div className={`landing theme-${theme} mode-${mode}${intro ? ' intro' : ''}${leaving ? ' leaving' : ''}`}>
    <div className="gate-shade" />
    <div className="gate-top">
      <Clock />
    </div>
    <div className="gate-center">
      <h1 className="gate-title">Inkwell <span>Notes</span></h1>
      {ready && hasVault !== null && <LockGate hasVault={hasVault} onUnlocked={onUnlocked} />}
      {ready && hasVault !== null && <div className="lg-install"><InstallButton variant="gate" /></div>}
    </div>
    <a className="gate-privacy" href="/privacy.html" target="_blank" rel="noopener">Terms and conditions &middot; Privacy policy</a>
    <span style={{ position: 'absolute', right: 14, bottom: 10, fontSize: 12, opacity: .9, letterSpacing: '.06em', textShadow: '0 1px 6px rgba(0,0,0,.5)' }}>v{BUILD}</span>
  </div>
}
