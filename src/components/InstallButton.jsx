import React, { useState } from 'react'
import { Download, Smartphone, X } from 'lucide-react'
import { useInstall, installApp, isStandalone } from '../lib/install'

/* "Get the app": installs Inkwell to the tablet's home screen in one tap (Chrome / Edge),
   or downloads the Android APK when one is published. Hidden inside the installed app. */
export default function InstallButton({ variant = 'header' }) {
  const { prompt, installed, apk } = useInstall()
  const [help, setHelp] = useState(false)
  if (isStandalone() || (installed && !apk)) return null
  const go = async () => {
    if (prompt) { await installApp(); return }
    if (apk) { location.href = apk; return }
    setHelp(true)
  }
  return <span className={'install ' + variant}>
    <button className="install-btn" onClick={go} title="Install Inkwell on this device">
      <Download size={18} /><span>{installed ? 'Installed' : 'Get the app'}</span>
    </button>
    {apk && prompt && variant !== 'header' && <a className="install-apk" href={apk} download><Smartphone size={15} /> Android APK</a>}
    {help && <span className="install-help" role="dialog">
      <button className="ih-x" onClick={() => setHelp(false)} aria-label="Close"><X size={15} /></button>
      <b>Install Inkwell</b>
      Open this page in <b>Chrome</b>, tap the <b>&#8942;</b> menu, then <b>Install app</b> (or <b>Add to Home screen</b>).
      {apk && <a href={apk} download>Or download the Android APK</a>}
    </span>}
  </span>
}
