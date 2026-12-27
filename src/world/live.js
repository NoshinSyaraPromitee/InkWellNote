/* Runs a theme's world behind the app. Loaded on demand, so three.js never delays the first screen.
   The two most recent worlds are kept, so flipping between two themes (or light and dark) is instant. */
import { createEngine, disposeWorld } from './engine'
import { buildWorld } from './worlds'

export function startLive(canvas, { still, onShown, onLost }) {
  const E = createEngine(canvas, { still, budget: 1100000, fps: 30, rest: true, onLost, onReady: w => onShown(w.key) }), kept = new Map()
  E.U.density = matchMedia('(pointer:coarse)').matches ? .7 : 1            // tablets and phones get lighter grass
  let want = ''
  return {
    async show(theme, night) {
      const key = theme + (night ? '-dark' : ''); want = key
      let w = kept.get(key)
      if (!w) {
        w = await buildWorld(E, theme, night, () => want === key); if (!w) return
        w.key = key; await E.warm(w)
        if (want !== key) { disposeWorld(w); return }
      }
      kept.delete(key); kept.set(key, w); E.show(w)
      for (const k of [...kept.keys()].slice(0, -2)) { disposeWorld(kept.get(k)); kept.delete(k) }
    },
    /** Is there something to pop here? With `pop`, pops it. */
    tap(x, y, pop) {
      const f = E.floats, hit = f?.find(E.camera, canvas.getBoundingClientRect(), x, y)
      if (hit && pop) { E.wake(); f.pop(hit, x, y) }
      return !!hit
    },
    pause: E.pause,
    stop() { want = ''; kept.forEach(disposeWorld); E.stop() }
  }
}
