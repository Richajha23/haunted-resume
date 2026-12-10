import * as THREE from 'three'

// All surface textures are painted procedurally on canvases at load time:
// no downloads, no licensing questions, tiny bundle. Swap any of them for real
// PBR textures by dropping files in /public/textures and loading them instead.

const cache = new Map<string, THREE.Texture>()

function rand(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!] as const
}

function finish(key: string, c: HTMLCanvasElement, repeat = true, srgb = true) {
  const t = new THREE.CanvasTexture(c)
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  cache.set(key, t)
  return t
}

function grime(ctx: CanvasRenderingContext2D, w: number, h: number, r: () => number, n: number, color: string, maxR: number) {
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, rad = 10 + r() * maxR
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad)
    g.addColorStop(0, color)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2)
  }
}

function cracks(ctx: CanvasRenderingContext2D, w: number, h: number, r: () => number, n: number) {
  ctx.strokeStyle = 'rgba(0,0,0,0.55)'
  for (let i = 0; i < n; i++) {
    let x = r() * w, y = r() * h
    ctx.lineWidth = 0.6 + r() * 1.4
    ctx.beginPath()
    ctx.moveTo(x, y)
    const steps = 6 + Math.floor(r() * 10)
    for (let s = 0; s < steps; s++) {
      x += (r() - 0.5) * 40
      y += r() * 30
      ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
}

/** Faded damask wallpaper with stains and cracks. 1 tile = 2m x 2m */
export function wallpaperTex(tint = '#2a1d1b') {
  const key = 'wall' + tint
  if (cache.has(key)) return cache.get(key)!
  const [c, ctx] = canvas(512, 512)
  const r = rand(7)
  ctx.fillStyle = tint
  ctx.fillRect(0, 0, 512, 512)
  // stripes
  for (let x = 0; x < 512; x += 64) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)'
    ctx.fillRect(x, 0, 6, 512)
  }
  // damask motifs
  ctx.strokeStyle = 'rgba(190,150,120,0.10)'
  ctx.fillStyle = 'rgba(190,150,120,0.05)'
  for (let y = 0; y < 512; y += 128) {
    for (let x = 0; x < 512; x += 128) {
      const ox = x + ((y / 128) % 2) * 64 + 32
      ctx.save()
      ctx.translate(ox, y + 64)
      ctx.lineWidth = 2
      for (let k = 0; k < 4; k++) {
        ctx.rotate(Math.PI / 2)
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.bezierCurveTo(14, -10, 22, -30, 0, -44)
        ctx.bezierCurveTo(-22, -30, -14, -10, 0, 0)
        ctx.fill()
        ctx.stroke()
      }
      ctx.restore()
    }
  }
  grime(ctx, 512, 512, r, 40, 'rgba(0,0,0,0.35)', 90)
  grime(ctx, 512, 512, r, 10, 'rgba(60,40,20,0.25)', 60)
  // water streaks
  for (let i = 0; i < 14; i++) {
    const x = r() * 512
    const g = ctx.createLinearGradient(0, 0, 0, 512)
    g.addColorStop(0, 'rgba(0,0,0,0.35)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(x, 0, 3 + r() * 8, 200 + r() * 300)
  }
  cracks(ctx, 512, 512, r, 6)
  return finish(key, c)
}

/** Dusty wooden planks. 1 tile = 2m */
export function floorTex() {
  if (cache.has('floor')) return cache.get('floor')!
  const [c, ctx] = canvas(512, 512)
  const r = rand(11)
  const plank = 512 / 8
  for (let i = 0; i < 8; i++) {
    const base = 38 + r() * 18
    ctx.fillStyle = `rgb(${base + 14},${base - 2},${base - 14})`
    ctx.fillRect(0, i * plank, 512, plank)
    for (let k = 0; k < 40; k++) {
      ctx.strokeStyle = `rgba(0,0,0,${0.08 + r() * 0.12})`
      ctx.lineWidth = 1
      ctx.beginPath()
      const y = i * plank + r() * plank
      ctx.moveTo(0, y)
      ctx.bezierCurveTo(170, y + (r() - 0.5) * 6, 340, y + (r() - 0.5) * 6, 512, y)
      ctx.stroke()
    }
    ctx.fillStyle = 'rgba(0,0,0,0.7)'
    ctx.fillRect(0, i * plank, 512, 2)
    const cut = r() * 512
    ctx.fillRect(cut, i * plank, 2, plank)
  }
  grime(ctx, 512, 512, r, 30, 'rgba(120,110,100,0.10)', 80) // dust
  grime(ctx, 512, 512, r, 20, 'rgba(0,0,0,0.35)', 70)
  return finish('floor', c)
}

export function ceilingTex() {
  if (cache.has('ceil')) return cache.get('ceil')!
  const [c, ctx] = canvas(256, 256)
  const r = rand(5)
  ctx.fillStyle = '#1b1917'
  ctx.fillRect(0, 0, 256, 256)
  grime(ctx, 256, 256, r, 30, 'rgba(0,0,0,0.4)', 60)
  cracks(ctx, 256, 256, r, 4)
  return finish('ceil', c)
}

export function doorTex(tone = '#3b2416') {
  const key = 'door' + tone
  if (cache.has(key)) return cache.get(key)!
  const [c, ctx] = canvas(256, 512)
  const r = rand(23)
  ctx.fillStyle = tone
  ctx.fillRect(0, 0, 256, 512)
  for (let k = 0; k < 120; k++) {
    ctx.strokeStyle = `rgba(0,0,0,${0.06 + r() * 0.12})`
    ctx.beginPath()
    const x = r() * 256
    ctx.moveTo(x, 0)
    ctx.bezierCurveTo(x + (r() - 0.5) * 10, 170, x + (r() - 0.5) * 10, 340, x, 512)
    ctx.stroke()
  }
  const panel = (x: number, y: number, w: number, h: number) => {
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'
    ctx.lineWidth = 6
    ctx.strokeRect(x, y, w, h)
    ctx.strokeStyle = 'rgba(255,220,180,0.08)'
    ctx.lineWidth = 2
    ctx.strokeRect(x + 5, y + 5, w - 10, h - 10)
  }
  panel(30, 30, 196, 190)
  panel(30, 250, 90, 230)
  panel(136, 250, 90, 230)
  grime(ctx, 256, 512, r, 20, 'rgba(0,0,0,0.4)', 60)
  cracks(ctx, 256, 512, r, 3)
  return finish(key, c, false)
}

export function rugTex() {
  if (cache.has('rug')) return cache.get('rug')!
  const [c, ctx] = canvas(256, 512)
  const r = rand(3)
  ctx.fillStyle = '#3a0c0e'
  ctx.fillRect(0, 0, 256, 512)
  ctx.strokeStyle = 'rgba(200,150,90,0.35)'
  ctx.lineWidth = 4
  ctx.strokeRect(14, 14, 228, 484)
  ctx.lineWidth = 2
  ctx.strokeRect(26, 26, 204, 460)
  ctx.fillStyle = 'rgba(200,150,90,0.18)'
  for (let y = 60; y < 480; y += 70) {
    ctx.save()
    ctx.translate(128, y)
    ctx.rotate(Math.PI / 4)
    ctx.fillRect(-22, -22, 44, 44)
    ctx.restore()
  }
  grime(ctx, 256, 512, r, 25, 'rgba(0,0,0,0.45)', 60)
  return finish('rug', c)
}

export function webTex() {
  if (cache.has('web')) return cache.get('web')!
  const [c, ctx] = canvas(256, 256)
  ctx.strokeStyle = 'rgba(220,220,220,0.55)'
  ctx.lineWidth = 1
  const spokes = 9
  for (let i = 0; i < spokes; i++) {
    const a = (i / (spokes - 1)) * (Math.PI / 2)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(Math.cos(a) * 256, Math.sin(a) * 256)
    ctx.stroke()
  }
  for (let rr = 20; rr < 256; rr += 22) {
    ctx.beginPath()
    for (let i = 0; i < spokes; i++) {
      const a = (i / (spokes - 1)) * (Math.PI / 2)
      const sag = rr * (0.9 + 0.1 * Math.sin(i * 2))
      const x = Math.cos(a) * sag, y = Math.sin(a) * sag
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
  return finish('web', c, false, false)
}

/** Victorian-style portrait. variant 'calm' or 'scream' for the paranormal swap. */
export function portraitTex(seed: number, variant: 'calm' | 'scream' = 'calm') {
  const key = `portrait${seed}${variant}`
  if (cache.has(key)) return cache.get(key)!
  const [c, ctx] = canvas(256, 320)
  const r = rand(seed)
  const bg = ctx.createRadialGradient(128, 130, 10, 128, 160, 200)
  bg.addColorStop(0, '#3a2d22')
  bg.addColorStop(1, '#0c0806')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 256, 320)
  // shoulders
  ctx.fillStyle = r() > 0.5 ? '#14100e' : '#221418'
  ctx.beginPath()
  ctx.ellipse(128, 330, 110, 90, 0, Math.PI, 0)
  ctx.fill()
  // neck & face
  ctx.fillStyle = '#9c8270'
  ctx.fillRect(112, 190, 32, 50)
  ctx.beginPath()
  ctx.ellipse(128, 150, 50, 64, 0, 0, Math.PI * 2)
  ctx.fill()
  // hair
  ctx.fillStyle = '#120c0a'
  ctx.beginPath()
  ctx.ellipse(128, 112, 58, 40, 0, Math.PI, 0)
  ctx.fill()
  ctx.fillRect(70, 110, 16, 90)
  ctx.fillRect(170, 110, 16, 90)
  // eyes
  ctx.fillStyle = variant === 'scream' ? '#000' : '#2a1d16'
  if (variant === 'scream') {
    ctx.beginPath(); ctx.ellipse(108, 145, 12, 16, 0, 0, Math.PI * 2); ctx.fill()
    ctx.beginPath(); ctx.ellipse(148, 145, 12, 16, 0, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#8B0000'
    ctx.fillRect(104, 160, 3, 30)
    ctx.fillRect(150, 160, 3, 24)
    ctx.fillStyle = '#000'
    ctx.beginPath(); ctx.ellipse(128, 190, 14, 22, 0, 0, Math.PI * 2); ctx.fill()
  } else {
    ctx.fillRect(100, 143, 16, 5)
    ctx.fillRect(140, 143, 16, 5)
    ctx.fillStyle = '#5a3a33'
    ctx.fillRect(116, 186, 24, 4)
  }
  grime(ctx, 256, 320, r, 18, 'rgba(0,0,0,0.45)', 70)
  cracks(ctx, 256, 320, r, 3)
  return finish(key, c, false)
}

/** Text screen for terminals / frames / certificates. */
export function textTex(
  key: string,
  lines: string[],
  opts: { w?: number; h?: number; bg?: string; fg?: string; font?: string; title?: string; titleColor?: string; scan?: boolean; border?: string } = {},
) {
  const k = 'text' + key
  if (cache.has(k)) return cache.get(k)!
  const w = opts.w ?? 512, h = opts.h ?? 320
  const [c, ctx] = canvas(w, h)
  ctx.fillStyle = opts.bg ?? '#03110f'
  ctx.fillRect(0, 0, w, h)
  if (opts.scan) {
    for (let y = 0; y < h; y += 4) {
      ctx.fillStyle = 'rgba(0,0,0,0.25)'
      ctx.fillRect(0, y, w, 2)
    }
  }
  if (opts.border) {
    ctx.strokeStyle = opts.border
    ctx.lineWidth = 6
    ctx.strokeRect(12, 12, w - 24, h - 24)
  }
  let y = 64
  if (opts.title) {
    ctx.fillStyle = opts.titleColor ?? opts.fg ?? '#3fd6c4'
    ctx.font = `bold 34px ${opts.font ?? 'monospace'}`
    ctx.textAlign = 'center'
    y = wrap(ctx, opts.title, w / 2, y, w - 60, 38) + 14
  }
  ctx.fillStyle = opts.fg ?? '#3fd6c4'
  ctx.font = `24px ${opts.font ?? 'monospace'}`
  ctx.textAlign = 'center'
  for (const line of lines) {
    y = wrap(ctx, line, w / 2, y, w - 60, 30) + 8
  }
  return finish(k, c, false)
}

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number) {
  const words = text.split(' ')
  let line = ''
  for (const word of words) {
    const test = line ? line + ' ' + word : word
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y)
      line = word
      y += lh
    } else line = test
  }
  ctx.fillText(line, x, y)
  return y + lh
}

/** Soft round sprite used by dust and smoke. */
export function softDot() {
  if (cache.has('dot')) return cache.get('dot')!
  const [c, ctx] = canvas(64, 64)
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  return finish('dot', c, false, false)
}

/** Box geometry whose UVs are scaled to world size so textures tile without stretching. */
export function worldBox(w: number, h: number, d: number, tile = 2) {
  const g = new THREE.BoxGeometry(w, h, d)
  const uv = g.attributes.uv as THREE.BufferAttribute
  const dims: [number, number][] = [
    [d, h], [d, h], [w, d], [w, d], [w, h], [w, h],
  ]
  for (let f = 0; f < 6; f++) {
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v
      uv.setXY(i, (uv.getX(i) * dims[f][0]) / tile, (uv.getY(i) * dims[f][1]) / tile)
    }
  }
  uv.needsUpdate = true
  return g
}
