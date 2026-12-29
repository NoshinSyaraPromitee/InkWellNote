/* Handwriting -> text for the magic pen: strokes are collected, and after a short pause they are read.
   The ink stays saved on the page until the text is ready, so nothing is lost if reading fails. */
import { useEffect, useRef, useState } from 'react'
import { recognizeStrokes } from '../lib/ocr'
import { strokesBBox } from '../lib/ink'

export function useWriting({ done, wait = 1700 }) {
  const ink = useRef([]), timer = useRef(0), chain = useRef(Promise.resolve()), cb = useRef(done), alive = useRef(true), [status, setStatus] = useState(null)
  cb.current = done
  useEffect(() => { alive.current = true; return () => { alive.current = false; clearTimeout(timer.current) } }, [])
  const convert = (strokes, math) => {
    const b = strokesBBox(strokes); if (!b) return
    const say = (text, bad) => alive.current && setStatus(text && { text, bad, x: b.x0, y: b.y1 + 14 })
    say('Reading...')
    chain.current = chain.current.then(async () => {
      try {
        const text = await recognizeStrokes(strokes, p => say(p < 100 ? `Loading the handwriting reader ${p}%` : 'Reading...'))
        if (!alive.current) return
        if (text.trim()) { say(null); cb.current(text.trim(), strokes, math) } else say("Couldn't read that. Your ink is kept - try writing a little larger.", true)
      } catch (e) { say('Reading failed. Your ink is kept. ' + e.message, true) }
      if (alive.current) setTimeout(() => alive.current && setStatus(s => (s?.bad ? null : s)), 4000)
    })
  }
  const arm = () => { clearTimeout(timer.current); timer.current = setTimeout(() => { const s = ink.current; ink.current = []; convert(s) }, wait) }
  const armed = useRef(arm); armed.current = arm
  const queue = stroke => { if (stroke.tool === 'shape') return; ink.current.push(stroke); arm() }
  useEffect(() => {                                                      // never read while the pen is down: a slow word would be cut into letters
    const down = () => clearTimeout(timer.current), up = () => ink.current.length && armed.current()
    addEventListener('pointerdown', down, true); addEventListener('pointerup', up); addEventListener('pointercancel', up)
    return () => { removeEventListener('pointerdown', down, true); removeEventListener('pointerup', up); removeEventListener('pointercancel', up) }
  }, [])
  return { status, queue, convert }
}
