import { useEffect, useRef, useState } from 'react'
import { useGame } from '../state/store'
import { profile } from '../data/resume'
import { audio } from '../game/audio'
import { MansionArt } from './MansionArt'

// Cinematic opening, ~12 s:
// 0–2 s smoke rises · 2–4 s blood on the glass + heartbeat · 4–7 s Richa emerges, looks around,
// a shadow crosses behind her · 7–10 s name in dripping type · 10–12 s title + buttons.

type Drop = { x: number; y: number; vy: number; r: number; slide: boolean; stopAt: number; life: number }
type Puff = { x: number; y: number; r: number; vx: number; vy: number; a: number; grow: number }

function makeCloud(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')!
  for (let i = 0; i < 26; i++) {
    const x = 128 + (Math.random() - 0.5) * 120, y = 128 + (Math.random() - 0.5) * 120, r = 30 + Math.random() * 60
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, 'rgba(95,92,100,0.10)')
    g.addColorStop(1, 'rgba(95,92,100,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 256, 256)
  }
  return c
}

export function Intro({ onEnter, onPro, onSettings }: { onEnter: () => void; onPro: () => void; onSettings: () => void }) {
  const back = useRef<HTMLCanvasElement>(null)
  const front = useRef<HTMLCanvasElement>(null)
  const [t, setT] = useState(0)
  const [skipped, setSkipped] = useState(false)
  // after ENTER: the camera glides up the path, slowly, until the front door fills the screen
  const [zoom, setZoom] = useState(false)
  const [origin, setOrigin] = useState('50% 85%')
  const hall = useRef<HTMLDivElement>(null)
  // the whole intro slowly pushes in toward the front door, so the zoom has one fixed centre
  useEffect(() => {
    const measure = () => {
      const el = hall.current
      const door = el?.querySelector('.mdoor') as SVGGraphicsElement | null
      if (!el || !door) return
      const prev = el.style.transform
      el.style.transform = 'none'
      const r = door.getBoundingClientRect()
      el.style.transform = prev
      setOrigin(`${r.left + r.width / 2}px ${r.top + r.height * 0.55}px`)
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])
  const settings = useGame((s) => s.settings)
  const reduced = settings.reducedMotion
  const blood = settings.blood
  const speed = reduced ? 1.6 : 1

  // clock
  useEffect(() => {
    const start = performance.now()
    let raf = 0
    const tick = () => {
      const s = ((performance.now() - start) / 1000) * speed
      setT(s)
      if (s < 13) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])
  const time = skipped ? 99 : t

  // sound cues
  useEffect(() => {
    audio.setAmbience(0.55)
    audio.heartbeat(0, 0)
    const ids = [
      setTimeout(() => audio.heartbeat(58, 0.3), 2000 / speed),
      setTimeout(() => audio.heartbeat(72, 0.5), 4000 / speed),
      setTimeout(() => audio.whisper({ x: -2, y: 1.6, z: -2 }, 0.5), 5300 / speed),
      setTimeout(() => audio.creak(undefined, 0.35, 1.6), 6500 / speed),
      setTimeout(() => audio.thunder(0.6), 7200 / speed),
      setTimeout(() => audio.heartbeat(64, 0.35), 10000 / speed),
    ]
    return () => {
      ids.forEach(clearTimeout)
    }
  }, [])

  // smoke + blood canvases
  useEffect(() => {
    const bc = back.current!, fc = front.current!
    const bctx = bc.getContext('2d')!, fctx = fc.getContext('2d')!
    const glass = document.createElement('canvas')
    const gctx = glass.getContext('2d')!
    const cloud = makeCloud()
    let W = 0, H = 0
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      W = window.innerWidth
      H = window.innerHeight
      for (const c of [bc, fc, glass]) {
        c.width = W * dpr
        c.height = H * dpr
      }
      for (const x of [bctx, fctx, gctx]) x.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)
    const puffs: Puff[] = []
    const drops: Drop[] = []
    const start = performance.now()
    let last = start
    let raf = 0
    const maxPuffs = reduced ? 18 : 38
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const s = ((now - start) / 1000) * speed
      // ---- smoke (behind the avatar) ----
      bctx.clearRect(0, 0, W, H)
      const red = Math.min(1, Math.max(0, (s - 2) / 2))
      const glow = bctx.createRadialGradient(W / 2, H * 0.62, 0, W / 2, H * 0.62, Math.max(W, H) * 0.6)
      glow.addColorStop(0, `rgba(139,0,0,${0.35 * red})`)
      glow.addColorStop(1, 'rgba(0,0,0,0)')
      bctx.fillStyle = glow
      bctx.fillRect(0, 0, W, H)
      if (puffs.length < maxPuffs && Math.random() < 0.35) {
        puffs.push({ x: Math.random() * W, y: H + 80, r: 120 + Math.random() * 220, vx: (Math.random() - 0.5) * 18, vy: -(14 + Math.random() * 30), a: 0, grow: 10 + Math.random() * 18 })
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i]
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.r += p.grow * dt
        p.a = Math.min(0.42, p.a + dt * 0.2)
        const fade = p.y < H * 0.1 ? Math.max(0, p.y / (H * 0.1)) : 1
        bctx.globalAlpha = p.a * fade * (reduced ? 0.6 : 1) * (s > 8 ? Math.max(0.3, 1 - (s - 8) / 4) : 1)
        bctx.drawImage(cloud, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2)
        if (p.y + p.r < -50) puffs.splice(i, 1)
      }
      bctx.globalAlpha = 1

      // ---- blood on the glass (in front of everything) ----
      fctx.clearRect(0, 0, W, H)
      if (blood && s > 2) {
        const rate = s < 4 ? 0.07 : 0.02
        if (drops.length < 14 && Math.random() < rate) {
          const slide = Math.random() < 0.4
          drops.push({ x: Math.random() * W, y: -10, vy: slide ? 140 : 380, r: 2.5 + Math.random() * 4, slide, stopAt: H * (0.05 + Math.random() * 0.4), life: 0 })
        }
        // glass trails slowly dry
        gctx.globalCompositeOperation = 'destination-out'
        gctx.fillStyle = `rgba(0,0,0,${dt * 0.35})`
        gctx.fillRect(0, 0, W, H)
        gctx.globalCompositeOperation = 'source-over'
        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i]
          d.life += dt
          if (d.slide && d.y > d.stopAt) {
            // sticks to the glass, then creeps down leaving a trail
            d.vy += (4 + Math.sin(d.life * 2 + d.x) * 6 - d.vy) * dt * 2
            d.r = Math.max(1.2, d.r - dt * 0.6)
            gctx.fillStyle = 'rgba(110,0,8,0.55)'
            gctx.beginPath()
            gctx.ellipse(d.x + Math.sin(d.y * 0.05) * 0.6, d.y, d.r * 0.55, d.r * 0.9, 0, 0, Math.PI * 2)
            gctx.fill()
          } else d.vy += 900 * dt * (d.slide ? 0.3 : 1)
          d.y += d.vy * dt
          // drop body
          fctx.fillStyle = '#7a0008'
          fctx.beginPath()
          fctx.moveTo(d.x, d.y - d.r * 2.4)
          fctx.quadraticCurveTo(d.x + d.r, d.y - d.r * 0.2, d.x, d.y + d.r)
          fctx.quadraticCurveTo(d.x - d.r, d.y - d.r * 0.2, d.x, d.y - d.r * 2.4)
          fctx.fill()
          fctx.fillStyle = 'rgba(255,140,140,0.45)'
          fctx.beginPath()
          fctx.arc(d.x - d.r * 0.3, d.y - d.r * 0.2, d.r * 0.25, 0, Math.PI * 2)
          fctx.fill()
          if (d.y > H + 20) drops.splice(i, 1)
        }
        fctx.drawImage(glass, 0, 0, W, H)
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [blood, reduced])

  const approach = () => {
    if (zoom) return
    setZoom(true)
    const dur = reduced ? 1800 : 6500
    // footsteps on the gravel path, getting closer to the door
    const steps = reduced ? 0 : 10
    for (let i = 0; i < steps; i++) setTimeout(() => audio.footstep(undefined, 0.25 + i * 0.03), 400 + i * 560)
    setTimeout(() => audio.heartbeat(80, 0.4), dur * 0.5)
    setTimeout(onEnter, dur - 400)
  }

  const name = profile.name.toUpperCase()
  const avatarIn = time > 4
  const ghostPass = time > 5.2 && time < 6.6
  const nameIn = time > 7
  const titleIn = time > 10
  const buttons = time > 11

  return (
    <div className={'intro' + (zoom ? ' approaching' : '')}>
      <div
        ref={hall}
        className="intro-hall"
        style={{
          opacity: zoom ? 1 : Math.min(1, Math.max(0.15, (time - 0.5) / 3)),
          transformOrigin: origin,
          // a slow push-in while the intro plays, then the long walk up to the door
          transform: zoom ? 'scale(9)' : `scale(${1 + Math.min(time, 13) * 0.006})`,
          transition: zoom ? `transform ${reduced ? 1.8 : 6.5}s cubic-bezier(0.45, 0, 0.75, 1), opacity 1s` : 'opacity 1s',
        }}
      >
        <MansionArt ghostWindow={ghostPass || time > 8.5} />
      </div>
      <canvas ref={back} className="intro-canvas" />
      <div className={'intro-ghost' + (ghostPass && !skipped ? ' pass' : '')} />
      <div className={'intro-avatar' + (avatarIn ? ' in' : '') + (reduced ? ' still' : '') + (profile.introPortrait ? '' : ' sil')}>
        <div className="beam" />
        {profile.introPortrait ? (
          <img src={profile.introPortrait} alt="Richa Kumari in front of the haunted mansion" />
        ) : (
          <svg className="silhouette" viewBox="0 0 120 360" aria-label="Richa, seen from behind, walking toward the mansion">
            {/* placeholder figure: long dark hair, blazer, formal trousers, flashlight */}
            <path d="M60 8 C44 8 38 22 39 36 C40 52 36 70 34 84 L86 84 C84 70 80 52 81 36 C82 22 76 8 60 8Z" fill="#0b0807" />
            <path d="M34 80 C26 84 22 96 20 120 L16 190 L28 192 L34 130 L36 200 L84 200 L86 130 L92 192 L104 190 L100 120 C98 96 94 84 86 80 Z" fill="#141a2c" />
            <path d="M52 82 L60 104 L68 82 Z" fill="#e9edf2" />
            <path d="M38 200 L36 340 L56 340 L60 220 L64 340 L84 340 L82 200 Z" fill="#17171b" />
            <rect x="34" y="338" width="24" height="9" rx="3" fill="#050505" />
            <rect x="62" y="338" width="24" height="9" rx="3" fill="#050505" />
            <rect x="96" y="186" width="7" height="26" rx="2" fill="#2b2b2e" />
            <circle cx="99.5" cy="212" r="4" fill="#fff2c8" />
          </svg>
        )}
      </div>
      <canvas ref={front} className={"intro-canvas front" + (buttons ? " dim" : "")} />
      <div className="intro-text">
        <h1 className={'blood-name' + (nameIn ? ' in' : '') + (blood ? '' : ' no-blood')} aria-label={profile.name}>
          {name.split('').map((ch, i) => (
            <span key={i} style={{ animationDelay: `${(i * 0.14) / speed}s` }} aria-hidden="true">
              {ch === ' ' ? ' ' : ch}
              {blood && ch !== ' ' && i % 3 === 1 && <i className="drip" style={{ animationDelay: `${(1 + i * 0.14) / speed}s` }} />}
            </span>
          ))}
        </h1>
        <p className={'intro-role' + (nameIn ? ' in' : '')}>{profile.titleLine}</p>
        <div className={'intro-title' + (titleIn ? ' in' : '')}>
          <h2>THE HAUNTED RESUME</h2>
          <p>She is trapped somewhere inside. Find her. Learn her story. Get her out.</p>
        </div>
        <div className={'intro-buttons' + (buttons ? ' in' : '')}>
          <button className="btn cine primary" onClick={approach} disabled={!buttons || !!zoom}>
            ENTER IF YOU DARE
          </button>
          <button className="btn cine" onClick={onPro} disabled={!buttons}>
            PROFESSIONAL MODE
          </button>
          <button className="btn cine" onClick={onSettings} disabled={!buttons}>
            SOUND SETTINGS
          </button>
        </div>
      </div>
      {!buttons && (
        <button className="skip" onClick={() => setSkipped(true)}>
          Skip intro ›
        </button>
      )}
    </div>
  )
}
