import { useEffect, useRef, useState } from 'react'
import { useVault, getFileBlob } from '../lib/db'
import { problem } from '../lib/toast'

/** { [id]: {url,type,name} } object URLs for a note's (decrypted) files */
export function useFileUrls(noteId) {
  const { files } = useVault()
  const mine = files.filter(f => f.noteId === noteId)
  const [map, setMap] = useState({})
  const key = mine.map(f => f.id).join(',')
  useEffect(() => {
    let alive = true
    const m = {}
    ;(async () => {
      for (const f of mine) {
        const blob = await getFileBlob(f.id)
        if (!alive) return
        if (blob) m[f.id] = { url: URL.createObjectURL(blob), type: blob.type, name: f.name }
      }
      if (alive) setMap({ ...m })
    })()
    return () => { alive = false; Object.values(m).forEach(v => URL.revokeObjectURL(v.url)) }
    // eslint-disable-next-line
  }, [key])
  return map
}

/** True while the microphone records, so the app doesn't lock itself in the middle of a lecture. */
export const recording = { on: false, stop: null }

export function useRecorder(onDone) {
  const [rec, setRec] = useState(null)
  const [secs, setSecs] = useState(0)
  const timer = useRef(), live = useRef(null), done = useRef(onDone); done.current = onDone
  useEffect(() => () => live.current?.stop(), [])                         // leaving the note ends and keeps the recording
  const start = async () => {
    if (recording.on) return
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mr = new MediaRecorder(stream)
      const chunks = []
      mr.ondataavailable = e => chunks.push(e.data)
      let saved; const finished = new Promise(r => { saved = r })
      mr.onstop = async () => {
        stream.getTracks().forEach(t => t.stop())
        clearInterval(timer.current); setSecs(0); recording.on = false; live.current = null
        try { await done.current(new Blob(chunks, { type: (mr.mimeType || 'audio/webm').split(';')[0] })) } finally { recording.stop = null; saved() }
      }
      mr.start(); setRec(mr); live.current = mr; recording.on = true; recording.stop = () => { if (mr.state !== 'inactive') mr.stop(); setRec(null); return finished }
      timer.current = setInterval(() => setSecs(s => s + 1), 1000)
    } catch (e) { problem('The microphone is not available: ' + e.message) }
  }
  const stop = () => { rec?.stop(); setRec(null) }
  return { recording: !!rec, secs, start, stop }
}

let agreed = false                                                          // asked once each time the app is opened
export function useDictation(onText) {
  const [on, setOn] = useState(false)
  const r = useRef(null)
  useEffect(() => () => r.current?.stop(), [])
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition
  const start = () => {
    if (!agreed && !confirm("Dictation uses your browser's speech service. Your voice may be sent to the browser's maker (for example Google) to be turned into text.\n\nStart dictation?")) return
    agreed = true
    if (!SR) return problem('Speech recognition is not supported in this browser.')
    const rec = new SR()
    rec.continuous = true; rec.interimResults = false; rec.lang = 'en-US'
    rec.onresult = e => {
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) onText(e.results[i][0].transcript.trim() + ' ')
    }
    rec.onend = () => setOn(false)
    rec.start(); r.current = rec; setOn(true)
  }
  const stop = () => { r.current?.stop(); setOn(false) }
  return { on, start, stop, supported: !!SR }
}
