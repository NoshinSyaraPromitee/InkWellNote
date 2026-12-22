/* Theme dressing for the 3D note gallery: wall + floor surfaces and objects hung between the prints.
   Everything is painted procedurally on 2D canvases (no image downloads, works offline under the CSP). */
import * as THREE from 'three'

const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')] }
const lin = (x, x0, y0, x1, y1, stops) => { const g = x.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g }
const rad = (x, cx, cy, r0, r1, stops) => { const g = x.createRadialGradient(cx, cy, r0, cx, cy, r1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g }

function grain(x, X, Y, W, H, r, n, dark = .12, light = .06) {       // fine speckle so flat colours read as material
  for (let i = 0; i < n; i++) {
    x.fillStyle = r() < .5 ? `rgba(0,0,0,${r() * dark})` : `rgba(255,255,255,${r() * light})`
    x.fillRect(X + r() * W, Y + r() * H, 1 + r() * 2, 1)
  }
}
function woodPlank(x, X, Y, W, H, base, r, horizontal = true) {      // one board: base tone, streaks, the odd knot
  x.fillStyle = base; x.fillRect(X, Y, W, H)
  x.fillStyle = `rgba(${r() < .5 ? '0,0,0' : '255,255,255'},${r() * .08})`; x.fillRect(X, Y, W, H)
  const L = horizontal ? W : H, S = horizontal ? H : W
  for (let k = 0; k < S / 2; k++) {
    const off = r() * S, amp = 1 + r() * 3, f = .004 + r() * .01, ph = r() * 9
    x.strokeStyle = `rgba(${r() < .7 ? '40,20,5' : '255,235,200'},${.05 + r() * .12})`; x.lineWidth = .6 + r() * 1.2
    x.beginPath()
    for (let t = 0; t <= L; t += 8) {
      const o = off + Math.sin(t * f + ph) * amp
      horizontal ? x.lineTo(X + t, Y + o) : x.lineTo(X + o, Y + t)
    }
    x.stroke()
  }
  if (r() < .35) {                                                   // knot
    const kx = horizontal ? X + r() * W : X + S / 2, ky = horizontal ? Y + S / 2 : Y + r() * H
    for (let i = 6; i > 0; i--) { x.strokeStyle = `rgba(50,25,8,${.08 + .05 * (6 - i)})`; x.beginPath(); x.ellipse(kx, ky, i * (horizontal ? 3 : 1.4), i * (horizontal ? 1.4 : 3), 0, 0, 7); x.stroke() }
  }
  grain(x, X, Y, W, H, r, W * H / 60)
}
function bake(x, W, H, top = .5, bottom = .25) {                     // light from the picture lamps: bright middle band
  x.fillStyle = lin(x, 0, 0, 0, H, [[0, `rgba(0,0,0,${top})`], [.32, 'rgba(0,0,0,0)'], [.72, 'rgba(0,0,0,0)'], [1, `rgba(0,0,0,${bottom})`]])
  x.fillRect(0, 0, W, H)
}

/* ---------------- walls: one 512 x 1024 tile = 2.4 m wide, full wall height ---------------- */
const TILE_W = 2.4
function wall(theme, H) {
  const [c, x] = cv(512, 1024), r = rnd(7), u = 1024 / H          // u = px per metre
  const yOf = m => 1024 - m * u                                    // metres above floor -> canvas y
  if (theme === 'library') {
    x.fillStyle = '#1d3328'; x.fillRect(0, 0, 512, 1024)            // green damask wallpaper
    x.fillStyle = 'rgba(214,190,120,.09)'
    for (let gy = -1; gy < 8; gy++) for (let gx = -1; gx < 5; gx++) {
      const cx = gx * 128 + (gy % 2 ? 64 : 0) + 64, cy = gy * 150 + 75
      x.beginPath(); x.moveTo(cx, cy - 58)
      x.bezierCurveTo(cx + 46, cy - 30, cx + 30, cy + 26, cx, cy + 58); x.bezierCurveTo(cx - 30, cy + 26, cx - 46, cy - 30, cx, cy - 58); x.fill()
      x.save(); x.fillStyle = 'rgba(10,20,14,.35)'; x.beginPath(); x.ellipse(cx, cy, 9, 22, 0, 0, 7); x.fill(); x.restore()
    }
    grain(x, 0, 0, 512, yOf(1.05), r, 9000, .14, .04)
    const wy = yOf(.98)                                            // walnut wainscot with raised panels
    for (let i = 0; i < 4; i++) woodPlank(x, i * 128, wy, 128, 1024 - wy, i % 2 ? '#3a2214' : '#3f2516', r, false)
    for (let i = 0; i < 2; i++) {
      const px = i * 256 + 26, py = wy + 26, pw = 204, ph = 1024 - wy - 76
      x.fillStyle = 'rgba(255,220,170,.10)'; x.fillRect(px, py, pw, 3); x.fillRect(px, py, 3, ph)
      x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(px, py + ph, pw, 3); x.fillRect(px + pw, py, 3, ph + 3)
    }
    x.fillStyle = lin(x, 0, wy - 14, 0, wy + 4, [[0, '#a07a3a'], [.5, '#e3c27a'], [1, '#6e4f22']]); x.fillRect(0, wy - 14, 512, 18)   // gilded chair rail
    x.fillStyle = '#24140b'; x.fillRect(0, 1000, 512, 24)
    x.fillStyle = lin(x, 0, 0, 0, 46, [[0, '#2a170c'], [.6, '#5a3a1e'], [.75, '#c9a45c'], [1, '#3a2414']]); x.fillRect(0, 0, 512, 46)
    bake(x, 512, 1024, .62, .3)
  } else if (theme === 'autumn') {
    const lh = .34 * u                                              // stacked logs with pale chinking between
    for (let y = 1024, i = 0; y > -lh; y -= lh, i++) {
      x.fillStyle = '#d9c7a4'; x.fillRect(0, y - lh, 512, lh)
      const top = y - lh + 4, h = lh - 8
      woodPlank(x, 0, top, 512, h, ['#7a4a26', '#83502a', '#6f4222'][i % 3], r, true)
      x.fillStyle = lin(x, 0, top, 0, top + h, [[0, 'rgba(0,0,0,.45)'], [.25, 'rgba(255,220,170,.10)'], [.55, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.55)']]); x.fillRect(0, top, 512, h)
      if (i % 2) { x.fillStyle = rad(x, 0, top + h / 2, 0, h * .6, [[0, '#a36b3c'], [.7, '#6a3f1f'], [1, 'rgba(60,30,10,0)']]); x.fillRect(0, top, h * .6, h) }  // log end
    }
    bake(x, 512, 1024, .55, .25)
  } else if (theme === 'ocean') {
    const bh = .22 * u                                              // white-painted shiplap
    for (let y = 0, i = 0; y < 1024; y += bh, i++) {
      woodPlank(x, 0, y, 512, bh, ['#f3f5f4', '#eef1f1', '#f6f6f2'][i % 3], r, true)
      x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(0, y, 512, bh)  // paint over the grain
      x.fillStyle = 'rgba(60,80,95,.32)'; x.fillRect(0, y, 512, 3); x.fillStyle = 'rgba(255,255,255,.9)'; x.fillRect(0, y + 3, 512, 1)
    }
    x.fillStyle = '#ffffff'; x.fillRect(0, 1004, 512, 20); x.fillStyle = 'rgba(60,80,95,.25)'; x.fillRect(0, 1002, 512, 2)
    bake(x, 512, 1024, .28, .12)
  } else {                                                          // cottage: sprig wallpaper over sage beadboard
    x.fillStyle = '#efe7cf'; x.fillRect(0, 0, 512, 1024)
    for (let gy = 0; gy < 12; gy++) for (let gx = 0; gx < 6; gx++) {
      const cx = gx * 86 + (gy % 2 ? 43 : 0) + 20, cy = gy * 86 + 30
      x.strokeStyle = 'rgba(96,128,80,.55)'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(cx, cy + 14); x.quadraticCurveTo(cx + 5, cy, cx - 2, cy - 12); x.stroke()
      x.fillStyle = 'rgba(110,145,90,.6)'; x.beginPath(); x.ellipse(cx + 5, cy + 4, 5, 2.2, -.6, 0, 7); x.ellipse(cx - 4, cy - 2, 5, 2.2, .7, 0, 7); x.fill()
      x.fillStyle = ['rgba(214,122,132,.75)', 'rgba(124,148,204,.75)', 'rgba(236,196,96,.8)'][(gx + gy) % 3]
      for (let p = 0; p < 5; p++) { x.beginPath(); x.arc(cx - 2 + Math.cos(p * 1.26) * 3.2, cy - 13 + Math.sin(p * 1.26) * 3.2, 2.2, 0, 7); x.fill() }
    }
    grain(x, 0, 0, 512, 1024, r, 9000, .06, .05)
    const wy = yOf(.95)
    x.fillStyle = '#9fae8a'; x.fillRect(0, wy, 512, 1024 - wy)
    for (let gx = 0; gx < 512; gx += 22) { x.fillStyle = 'rgba(40,60,30,.28)'; x.fillRect(gx, wy, 2, 1024 - wy); x.fillStyle = 'rgba(255,255,240,.25)'; x.fillRect(gx + 2, wy, 1, 1024 - wy) }
    grain(x, 0, wy, 512, 1024 - wy, r, 3000, .1, .05)
    x.fillStyle = lin(x, 0, wy - 12, 0, wy + 4, [[0, '#fffaf0'], [.6, '#e9e2cf'], [1, '#a49c84']]); x.fillRect(0, wy - 12, 512, 16)
    x.fillStyle = '#f4efe2'; x.fillRect(0, 1000, 512, 24)
    bake(x, 512, 1024, .3, .2)
  }
  return c
}

/* ---------------- floors: one 1024 tile = 4 m ---------------- */
const FLOOR_TILE = 4
function floor(theme) {
  const [c, x] = cv(1024, 1024), r = rnd(11)
  if (theme === 'library') {                                        // herringbone parquet
    x.fillStyle = '#2a170c'; x.fillRect(0, 0, 1024, 1024)
    const L = 128, Wd = 32
    for (let gy = -2; gy < 18; gy++) for (let gx = -2; gx < 10; gx++) for (const d of [0, 1]) {
      x.save(); x.translate(gx * 2 * Wd * 2 + d * 2 * Wd, gy * 2 * Wd * 2 + d * 2 * Wd); x.rotate(d ? -Math.PI / 4 : Math.PI / 4)
      woodPlank(x, 0, 0, L, Wd - 2, ['#5a3519', '#6a3f1e', '#4e2d15', '#734623'][Math.floor(r() * 4)], r, true); x.restore()
    }
    x.fillStyle = 'rgba(255,220,160,.06)'; x.fillRect(0, 0, 1024, 1024)
  } else if (theme === 'autumn' || theme === 'ocean') {             // long boards
    const bw = 1024 / 6
    for (let i = 0; i < 6; i++) {
      let y = -r() * 300
      while (y < 1024) {
        const len = 380 + r() * 420
        woodPlank(x, i * bw, y, bw - 3, len, theme === 'ocean' ? ['#cfc6b6', '#d8d0c0', '#c4bcab'][Math.floor(r() * 3)] : ['#6b3f20', '#78472a', '#5e381c'][Math.floor(r() * 3)], r, false)
        x.fillStyle = 'rgba(0,0,0,.4)'; x.fillRect(i * bw, y + len - 2, bw, 2); y += len
      }
      x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(i * bw + bw - 3, 0, 3, 1024)
    }
    if (theme === 'ocean') { x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(0, 0, 1024, 1024) }
    else for (let i = 0; i < 26; i++) leaf(x, r() * 1024, r() * 1024, 14 + r() * 16, r() * 7, ['#c2461d', '#d9822b', '#a3341a', '#d6a531'][i % 4], .85)
  } else {                                                          // terracotta tiles
    const t = 128
    x.fillStyle = '#d8cdb5'; x.fillRect(0, 0, 1024, 1024)
    for (let gy = 0; gy < 8; gy++) for (let gx = 0; gx < 8; gx++) {
      const X = gx * t + 3, Y = gy * t + 3
      x.fillStyle = ['#b5653f', '#c0714a', '#a95c38', '#bb6a42'][Math.floor(r() * 4)]; x.fillRect(X, Y, t - 6, t - 6)
      x.fillStyle = rad(x, X + t * .4, Y + t * .35, 4, t * .8, [[0, 'rgba(255,220,190,.18)'], [1, 'rgba(60,20,5,.2)']]); x.fillRect(X, Y, t - 6, t - 6)
      grain(x, X, Y, t - 6, t - 6, r, 260, .2, .08)
    }
  }
  return c
}

function leaf(x, cx, cy, s, rot, color, a = 1) {                    // a maple-ish leaf
  x.save(); x.translate(cx, cy); x.rotate(rot); x.globalAlpha = a
  x.fillStyle = color; x.beginPath()
  for (let i = 0; i <= 10; i++) { const ang = -Math.PI / 2 + i * Math.PI * 2 / 10, rr = i % 2 ? s * .45 : s; x.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr) }
  x.fill(); x.strokeStyle = 'rgba(60,20,5,.45)'; x.lineWidth = 1; x.beginPath(); x.moveTo(0, s * .9); x.lineTo(0, -s * .6); x.stroke()
  x.fillStyle = 'rgba(255,255,255,.12)'; x.beginPath(); x.ellipse(-s * .2, -s * .2, s * .3, s * .15, .5, 0, 7); x.fill()
  x.restore(); x.globalAlpha = 1
}

/* ---------------- the band that runs along the top of the walls (512 x 160 tile = 2.4 m) ---------------- */
function band(theme) {
  if (theme === 'library') return null
  const [c, x] = cv(512, 160), r = rnd(5)
  const sag = t => 30 + Math.sin(t * Math.PI) * 70                  // one swag per tile
  if (theme === 'ocean') {                                          // twisted rope swag on brass pegs
    for (let t = 0; t <= 1; t += .004) {
      const px = t * 512, py = sag(t)
      x.fillStyle = (Math.floor(t * 180) % 2) ? '#b89a6a' : '#d9c39a'; x.beginPath(); x.ellipse(px, py, 7, 5, .9, 0, 7); x.fill()
    }
    for (const px of [0, 512]) { x.fillStyle = rad(x, px - 3, 26, 1, 12, [[0, '#ffe6a8'], [.6, '#b38a3c'], [1, '#5c4218']]); x.beginPath(); x.arc(px, 30, 11, 0, 7); x.fill() }
  } else {                                                          // twine / vine with leaves (autumn) or ivy + fairy lights (cottage)
    x.strokeStyle = theme === 'autumn' ? '#8a6a44' : '#4c6b38'; x.lineWidth = 3; x.beginPath()
    for (let t = 0; t <= 1; t += .02) x.lineTo(t * 512, sag(t)); x.stroke()
    for (let t = .01; t < 1; t += .045) {
      const px = t * 512 + (r() - .5) * 10, py = sag(t) + (r() - .5) * 8
      if (theme === 'autumn') leaf(x, px, py + 6, 13 + r() * 6, (r() - .5) * 1.6, ['#c2461d', '#d9822b', '#a3341a', '#e0a83a', '#8a3a14'][Math.floor(r() * 5)])
      else {
        for (const s of [-1, 1]) {
          x.fillStyle = ['#3f6b2f', '#4f7c36', '#36592a'][Math.floor(r() * 3)]
          x.save(); x.translate(px, py); x.rotate(s * (.6 + r() * .6)); x.beginPath(); x.moveTo(0, 0)
          x.bezierCurveTo(8, -4, 14, 4, 0, 16); x.bezierCurveTo(-14, 4, -8, -4, 0, 0); x.fill()
          x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(-1, 2, 1.5, 10); x.restore()
        }
      }
    }
    if (theme === 'cottage') for (let t = .06; t < 1; t += .11) {
      const px = t * 512, py = sag(t) + 10
      x.fillStyle = rad(x, px, py, 0, 9, [[0, 'rgba(255,246,200,1)'], [.4, 'rgba(255,214,120,.9)'], [1, 'rgba(255,200,90,0)']]); x.beginPath(); x.arc(px, py, 9, 0, 7); x.fill()
    }
  }
  return c
}

/* ---------------- objects hung between the prints (canvas sprites, 256 px per 0.5 m) ---------------- */
function sconce() {
  const [c, x] = cv(256, 512)
  x.fillStyle = rad(x, 110, 330, 4, 60, [[0, '#ffe3a1'], [.45, '#b98a3a'], [1, '#4a3311']]); x.beginPath(); x.ellipse(128, 340, 40, 62, 0, 0, 7); x.fill()     // backplate
  x.strokeStyle = lin(x, 100, 0, 160, 0, [[0, '#5a3f14'], [.5, '#f2d38a'], [1, '#6a4a18']]); x.lineWidth = 14; x.lineCap = 'round'
  x.beginPath(); x.moveTo(128, 360); x.bezierCurveTo(128, 300, 200, 320, 128, 248); x.stroke()                  // curved arm
  x.fillStyle = lin(x, 88, 0, 168, 0, [[0, '#6a4a18'], [.45, '#f5d993'], [1, '#5a3f14']]); x.beginPath(); x.ellipse(128, 246, 42, 12, 0, 0, 7); x.fill()  // drip pan
  x.fillStyle = lin(x, 112, 0, 144, 0, [[0, '#d9ccb0'], [.4, '#fffaf0'], [1, '#c9b998']]); x.fillRect(113, 150, 30, 96)                                // candle
  x.fillStyle = '#fffaf0'; x.beginPath(); x.ellipse(128, 150, 15, 5, 0, 0, 7); x.fill(); x.fillRect(118, 150, 6, 30)
  x.strokeStyle = '#222'; x.lineWidth = 2; x.beginPath(); x.moveTo(128, 150); x.lineTo(128, 138); x.stroke()
  x.fillStyle = rad(x, 128, 118, 2, 26, [[0, '#ffffff'], [.25, '#fff0b0'], [.6, '#ffae3a'], [1, 'rgba(255,120,20,0)']])
  x.beginPath(); x.moveTo(128, 78); x.bezierCurveTo(146, 108, 144, 134, 128, 140); x.bezierCurveTo(112, 134, 110, 108, 128, 78); x.fill()
  return c
}
function lantern() {
  const [c, x] = cv(256, 768)
  x.strokeStyle = '#2a2320'; x.lineWidth = 4
  for (let y = 0; y < 380; y += 18) { x.beginPath(); x.ellipse(128, y + 9, y % 36 ? 3 : 6, 8, 0, 0, 7); x.stroke() }        // chain
  x.fillStyle = lin(x, 70, 0, 186, 0, [[0, '#1c1714'], [.5, '#4a3d34'], [1, '#14100e']])
  x.beginPath(); x.moveTo(128, 380); x.lineTo(196, 440); x.lineTo(60, 440); x.fill(); x.fillRect(118, 372, 20, 12)          // roof
  x.fillStyle = rad(x, 128, 540, 6, 110, [[0, '#fff3c4'], [.3, '#ffc15a'], [.8, '#d9721e'], [1, '#8a3a10']]); x.fillRect(74, 444, 108, 190)  // glowing glass
  x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(82, 452, 14, 170)
  x.strokeStyle = '#1c1714'; x.lineWidth = 8; x.strokeRect(74, 444, 108, 190); x.lineWidth = 5
  x.beginPath(); x.moveTo(128, 444); x.lineTo(128, 634); x.moveTo(74, 540); x.lineTo(182, 540); x.stroke()
  x.fillStyle = '#1c1714'; x.fillRect(64, 632, 128, 16); x.fillRect(84, 648, 88, 10)
  return c
}
function porthole(night) {
  const [c, x] = cv(256, 256)
  x.fillStyle = rad(x, 100, 96, 10, 128, [[0, '#ffe7a6'], [.55, '#c09245'], [1, '#5d4116']]); x.beginPath(); x.arc(128, 128, 124, 0, 7); x.fill()   // brass ring
  x.save(); x.beginPath(); x.arc(128, 128, 88, 0, 7); x.clip()
  x.fillStyle = lin(x, 0, 40, 0, 220, night ? [[0, '#04101f'], [.55, '#13284a'], [.56, '#0a1a30'], [1, '#020a14']] : [[0, '#5b92c8'], [.55, '#cde3f2'], [.56, '#2f6a96'], [1, '#123a5a']])
  x.fillRect(0, 0, 256, 256)
  if (night) { x.fillStyle = '#f4f0dc'; x.beginPath(); x.arc(160, 90, 10, 0, 7); x.fill() }
  x.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 9; i++) x.fillRect(50 + i * 18, 150 + (i % 3) * 8, 14, 1.5)
  x.fillStyle = lin(x, 40, 40, 200, 200, [[0, 'rgba(255,255,255,.45)'], [.35, 'rgba(255,255,255,0)'], [1, 'rgba(255,255,255,.05)']]); x.fillRect(0, 0, 256, 256)
  x.restore()
  x.strokeStyle = 'rgba(60,40,10,.6)'; x.lineWidth = 4; x.beginPath(); x.arc(128, 128, 90, 0, 7); x.stroke()
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; x.fillStyle = rad(x, 128 + Math.cos(a) * 107 - 2, 128 + Math.sin(a) * 107 - 2, 1, 8, [[0, '#fff1c2'], [1, '#6b4c1a']]); x.beginPath(); x.arc(128 + Math.cos(a) * 107, 128 + Math.sin(a) * 107, 7, 0, 7); x.fill() }
  return c
}
function lifeRing() {
  const [c, x] = cv(256, 256)
  for (let i = 0; i < 8; i++) {
    x.fillStyle = i % 2 ? '#d8322b' : '#f6f3ee'; x.beginPath(); x.arc(128, 128, 112, i * Math.PI / 4, (i + 1) * Math.PI / 4); x.arc(128, 128, 58, (i + 1) * Math.PI / 4, i * Math.PI / 4, true); x.fill()
  }
  x.fillStyle = rad(x, 128, 128, 58, 112, [[0, 'rgba(0,0,0,.35)'], [.3, 'rgba(0,0,0,0)'], [.55, 'rgba(255,255,255,.25)'], [.8, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.4)']])
  x.beginPath(); x.arc(128, 128, 112, 0, 7); x.arc(128, 128, 58, 0, 7, true); x.fill()
  x.strokeStyle = '#c9ad7d'; x.lineWidth = 6
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; x.beginPath(); x.arc(128 + Math.cos(a) * 85, 128 + Math.sin(a) * 85, 30, a - 1.2, a + 1.2); x.stroke() }
  return c
}
function planter() {
  const [c, x] = cv(256, 768), r = rnd(3)
  x.strokeStyle = '#d9cbb0'; x.lineWidth = 3
  for (const dx of [-46, -16, 16, 46]) { x.beginPath(); x.moveTo(128, 20); x.quadraticCurveTo(128 + dx * .6, 200, 128 + dx, 330); x.stroke() }   // macrame cords
  x.fillStyle = '#b49a74'; x.beginPath(); x.arc(128, 20, 10, 0, 7); x.fill()
  for (let i = 0; i < 14; i++) {                                        // trailing ivy below the pot
    const sx = 70 + r() * 116, len = 120 + r() * 300
    x.strokeStyle = '#3f5c2c'; x.lineWidth = 2; x.beginPath(); x.moveTo(sx, 360)
    for (let t = 0; t < len; t += 10) x.lineTo(sx + Math.sin(t * .03 + i) * 10, 360 + t); x.stroke()
    for (let t = 20; t < len; t += 26) {
      const lx = sx + Math.sin(t * .03 + i) * 10, ly = 360 + t
      x.fillStyle = ['#3f6b2f', '#55823a', '#2f5223', '#6a9447'][Math.floor(r() * 4)]
      x.save(); x.translate(lx, ly); x.rotate((r() - .5) * 2.4); x.beginPath(); x.moveTo(0, 0)
      x.bezierCurveTo(10, -6, 16, 6, 0, 18); x.bezierCurveTo(-16, 6, -10, -6, 0, 0); x.fill(); x.restore()
    }
  }
  x.fillStyle = lin(x, 72, 0, 184, 0, [[0, '#8a4a2a'], [.4, '#d0855a'], [1, '#7a3f22']])   // terracotta pot
  x.beginPath(); x.moveTo(74, 318); x.lineTo(182, 318); x.lineTo(168, 400); x.lineTo(88, 400); x.fill()
  x.fillStyle = '#b46b44'; x.fillRect(68, 306, 120, 18)
  for (let i = 0; i < 9; i++) { x.fillStyle = ['#4f7c36', '#3f6b2f', '#6a9447'][i % 3]; x.beginPath(); x.ellipse(84 + i * 11, 300 - (i % 3) * 8, 9, 15, (i - 4) * .25, 0, 7); x.fill() }
  return c
}
function glow(rgb) {
  const [c, x] = cv(128, 128)
  x.fillStyle = rad(x, 64, 64, 0, 64, [[0, `rgba(${rgb},.9)`], [.25, `rgba(${rgb},.35)`], [1, `rgba(${rgb},0)`]]); x.fillRect(0, 0, 128, 128)
  return c
}

/* ---------------- assemble ---------------- */
// painting is the slow part (~100 ms); the hall is rebuilt whenever a note changes, so keep the canvases
const painted = new Map()
const once = (k, f) => { if (!painted.has(k)) painted.set(k, f()); return painted.get(k) }

/** Adds the theme's dressing to the hall. Returns { outerMap, innerMap, floorMap, update } */
export function buildDecor({ scene, theme, night, R, RIN, H, N, NI, track }) {
  const tex = (c, rx = 1, ry = 1) => {
    const t = track(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace
    if (rx !== 1 || ry !== 1) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry) }
    t.anisotropy = 4; return t
  }
  const wc = once('wall' + theme + H, () => wall(theme, H))
  const outerMap = tex(wc, Math.round(2 * Math.PI * R / TILE_W)), innerMap = tex(wc, Math.round(2 * Math.PI * RIN / TILE_W))
  const floorMap = tex(once('floor' + theme, () => floor(theme)), 2 * R / FLOOR_TILE, 2 * R / FLOOR_TILE)
  const dim = night ? .5 : 1                                           // dark mode: same room, lamps doing the work

  const bc = once('band' + theme, () => band(theme))
  if (bc) for (const [rr, side, n] of [[R - .06, THREE.BackSide, Math.round(2 * Math.PI * R / TILE_W)], [RIN + .06, THREE.FrontSide, Math.round(2 * Math.PI * RIN / TILE_W)]]) {
    const m = new THREE.Mesh(track(new THREE.CylinderGeometry(rr, rr, .75, 160, 1, true)),
      track(new THREE.MeshBasicMaterial({ map: tex(bc, n), transparent: true, alphaTest: .4, side, color: new THREE.Color(dim, dim, dim) })))
    m.position.y = H - .55; scene.add(m)
  }

  const kinds = once('kinds' + theme + night, () => theme === 'library' ? [[sconce(), .42, .84, 2.35]] : theme === 'autumn' ? [[lantern(), .5, 1.5, 2.55]]
    : theme === 'ocean' ? [[porthole(night), .72, .72, 2.05], [lifeRing(), .62, .62, 1.95]] : [[planter(), .8, 2.4, 2.75]])
  const mats = kinds.map(([c, w, h]) => ({ geo: track(new THREE.PlaneGeometry(w, h)), mat: track(new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, alphaTest: .3, color: new THREE.Color(dim, dim, dim) })) }))
  const lit = theme === 'library' || theme === 'autumn'
  const glowMat = lit && track(new THREE.MeshBasicMaterial({ map: tex(once('glow' + theme, () => glow(theme === 'library' ? '255,190,110' : '255,160,70'))), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: night ? 1 : .75 }))
  const glowGeo = lit && track(new THREE.PlaneGeometry(1.6, 1.6))
  const glows = []
  const place = (a, rr, out, k) => {
    const [, , , y] = kinds[k % kinds.length], { geo, mat } = mats[k % mats.length]
    const g = new THREE.Group(); g.position.set(rr * Math.cos(a), 0, rr * Math.sin(a))
    if (out) g.lookAt(0, 0, 0); else g.lookAt(2 * g.position.x, 0, 2 * g.position.z)
    const m = new THREE.Mesh(geo, mat); m.position.set(0, y, .03); g.add(m)
    if (glowMat) {
      const gl = new THREE.Mesh(glowGeo, glowMat.clone()); track(gl.material)
      gl.position.set(0, theme === 'library' ? y + .22 : y - .2, .08); g.add(gl); glows.push({ m: gl, ph: k * 1.7, base: gl.material.opacity })
    }
    scene.add(g)
  }
  const STEP = Math.PI * 2 / N
  for (let s = 0; s < N; s++) place((s + .5) * STEP, R - .02, true, s)
  for (let k = 0; k < NI; k++) place(k * Math.PI * 2 / NI, RIN + .02, false, k + 1)

  return {
    outerMap, innerMap, floorMap,
    update(now) {                                                      // candle / lantern flicker
      for (const g of glows) g.m.material.opacity = g.base * (.82 + .12 * Math.sin(now * .011 + g.ph) + .06 * Math.sin(now * .037 + g.ph * 3))
    }
  }
}