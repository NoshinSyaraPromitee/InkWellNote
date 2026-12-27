import React from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/cinzel/400.css'
import '@fontsource/cinzel/700.css'
import '@fontsource/caveat/400.css'
import '@fontsource/caveat/600.css'
import '@fontsource/kalam/400.css'
import '@fontsource/kalam/700.css'
import '@fontsource/nunito/400.css'
import '@fontsource/nunito/800.css'
import '@fontsource/lora/400.css'
import '@fontsource/lora/600.css'
import '@fontsource/source-sans-3/400.css'
import '@fontsource/source-sans-3/600.css'
import '@fontsource/fraunces/500.css'
import '@fontsource/fraunces/600.css'
import '@fontsource/quicksand/500.css'
import '@fontsource/quicksand/700.css'
import '@fontsource/oswald/500.css'
import '@fontsource/oswald/600.css'
import '@fontsource/newsreader/400.css'
import '@fontsource/newsreader/400-italic.css'
import '@fontsource/dm-serif-display/400.css'
import '@fontsource/dancing-script/600.css'
import '@fontsource/dm-mono/400.css'
import '@fontsource/dm-mono/500.css'
import 'katex/dist/katex.min.css'
import './styles.css'
import './themes.css'
import './fx.css'
import './icons.css'
import './sidebar.css'
import './polish.css'
import './lib/install'
import './lib/icons'
import App from './App.jsx'

localStorage.removeItem('inkwell-thumbs-v2')                                 // old scene snapshots, now real files

/* After a new version is deployed, the offline cache (service worker) updates in the background.
   As soon as it takes over, save any open edit and reload once, so the tablet never keeps running old code. */
if ('serviceWorker' in navigator) {
  let had = !!navigator.serviceWorker.controller, reloading = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!had) { had = true; return }   // first install, nothing old to replace
    if (reloading) return
    reloading = true
    dispatchEvent(new Event('inkwell-flush'))
    setTimeout(() => location.reload(), 600)
  })
}

createRoot(document.getElementById('root')).render(<App />)
