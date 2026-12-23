/* One-click install. Chrome fires `beforeinstallprompt` when the site can be installed as an app;
   we keep that event and replay it when the "Get the app" button is pressed.
   An Android package (APK) is offered too, if one has been put at /downloads/inkwell.apk. */
import { useSyncExternalStore } from 'react'

const state = { prompt: null, installed: false, apk: null }
const subs = new Set()
const emit = () => { snap = { ...state }; subs.forEach(f => f()) }
let snap = { ...state }

export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true

if (typeof window !== 'undefined') {
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); state.prompt = e; emit() })
  addEventListener('appinstalled', () => { state.prompt = null; state.installed = true; emit() })
  fetch('/downloads/inkwell.apk', { method: 'HEAD', cache: 'no-store' })
    .then(r => { const t = r.headers.get('content-type') || ''; if (r.ok && !t.startsWith('text/')) { state.apk = '/downloads/inkwell.apk'; emit() } })
    .catch(() => {})
}

export function useInstall() {
  return useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => snap)
}

/** Shows the browser's install dialog. Returns 'accepted' | 'dismissed' | 'unavailable'. */
export async function installApp() {
  const p = state.prompt
  if (!p) return 'unavailable'
  p.prompt()
  const { outcome } = await p.userChoice
  state.prompt = null; if (outcome === 'accepted') state.installed = true; emit()
  return outcome
}
