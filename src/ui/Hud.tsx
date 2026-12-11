import { showHint } from '../game/hints'
import { useEffect, useRef, useState } from 'react'
import { useGame, isTouch } from '../state/store'
import { rooms } from '../data/resume'
import { rt } from '../game/runtime'
import { roomDefs, corridor, doors, items } from '../game/layout'
import { interact, travelTo } from '../game/Player'
import { audio } from '../game/audio'

// ---------------- mini-map / full map ----------------
const B = { minX: -10, maxX: 10, minZ: -51, maxZ: 3 }
function MapSvg({ big = false, onPick }: { big?: boolean; onPick?: (room: number) => void }) {
  const discovered = useGame((s) => s.discovered)
  const doorsOpen = useGame((s) => s.doors)
  const dot = useRef<SVGGElement>(null)
  const ghost = useRef<SVGCircleElement>(null)
  useEffect(() => {
    let raf = 0
    const tick = () => {
      if (dot.current) {
        dot.current.setAttribute('transform', `translate(${rt.player.x} ${rt.player.z}) rotate(${(-rt.playerYaw * 180) / Math.PI})`)
      }
      if (ghost.current) {
        const v = rt.ghost.visible && rt.ghost.opacity > 0.3
        ghost.current.setAttribute('cx', String(rt.ghost.pos.x))
        ghost.current.setAttribute('cy', String(rt.ghost.pos.z))
        ghost.current.style.opacity = v ? '1' : '0'
      }
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [])
  const R = (r: { minX: number; maxX: number; minZ: number; maxZ: number }) => ({ x: r.minX, y: r.minZ, width: r.maxX - r.minX, height: r.maxZ - r.minZ })
  return (
    <svg viewBox={`${B.minX} ${B.minZ} ${B.maxX - B.minX} ${B.maxZ - B.minZ}`} className={big ? 'map-big' : 'map-mini'} aria-label="Mansion map">
      <rect {...R(corridor)} className="m-corr" />
      {roomDefs.map((r) => {
        const info = rooms.find((x) => x.id === r.id)!
        const found = discovered.includes(r.id)
        return (
          <g key={r.id} className={'m-room' + (found ? ' found' : '') + (onPick ? ' pick' : '')} onClick={() => onPick?.(r.id)}>
            <rect {...R(r.rect)} style={{ ['--c' as any]: info.theme }} />
            <text x={(r.rect.minX + r.rect.maxX) / 2} y={(r.rect.minZ + r.rect.maxZ) / 2} fontSize={big ? 0.9 : 1.6} textAnchor="middle" dominantBaseline="middle">
              {big ? info.code : info.code}
            </text>
            {big && (
              <text x={(r.rect.minX + r.rect.maxX) / 2} y={(r.rect.minZ + r.rect.maxZ) / 2 + 1.3} fontSize={0.55} textAnchor="middle" className="m-sub">
                {info.section}
              </text>
            )}
          </g>
        )
      })}
      {doors.map((d) => (
        <circle key={d.id} cx={d.center[0]} cy={d.center[1]} r={0.35} className={'m-door' + (doorsOpen[d.id] ? ' open' : '') + (d.locked ? ' locked' : '')} />
      ))}
      <circle ref={ghost} r={0.6} className="m-ghost" cx={0} cy={-60} />
      <g ref={dot}>
        <path d="M0,-0.9 L0.6,0.6 L0,0.3 L-0.6,0.6 Z" className="m-player" />
      </g>
    </svg>
  )
}

export function MapOverlay() {
  const open = useGame((s) => s.mapOpen)
  const setOpen = useGame((s) => s.setMapOpen)
  const discovered = useGame((s) => s.discovered)
  if (!open) return null
  const pick = (room: number) => {
    // quick travel for recruiters: walk there automatically
    const it = items.find((i) => i.room === room)!
    setOpen(false)
    travelTo(it.pos[0] + (it.pos[0] < -2 ? 1 : it.pos[0] > 2 ? -1 : 0) * 0.8, it.pos[2] + (room === 8 ? 1.2 : 0.8))
  }
  const teleport = (room: number) => {
    const r = roomDefs.find((x) => x.id === room)!
    const d = doors.find((x) => x.id === r.door)!
    useGame.getState().setDoor(d.id, true)
    rt.doorAngle[d.id] = 1
    const x = d.id === 'd8' ? 0 : d.center[0] < 0 ? -3.2 : 3.2
    const z = d.id === 'd8' ? -39.4 : d.center[1]
    rt.teleport = { x, z, yaw: d.id === 'd8' ? 0 : d.center[0] < 0 ? Math.PI / 2 : -Math.PI / 2 }
    setOpen(false)
  }
  return (
    <div className="overlay map-overlay" onClick={() => setOpen(false)}>
      <div className="map-card" onClick={(e) => e.stopPropagation()}>
        <h2>Mansion Map</h2>
        <p className="small">Click a room to walk there. Use “Go now” to jump straight in.</p>
        <div className="map-wrap">
          <MapSvg big onPick={pick} />
          <ul className="room-list">
            {rooms.map((r) => (
              <li key={r.id} className={discovered.includes(r.id) ? 'found' : ''}>
                <span className="code" style={{ color: r.theme }}>
                  {r.code}
                </span>
                <span className="nm">
                  {r.name}
                  <em>{r.section}</em>
                </span>
                <button className="btn tiny" onClick={() => teleport(r.id)}>
                  Go now
                </button>
              </li>
            ))}
          </ul>
        </div>
        <button className="btn" onClick={() => setOpen(false)}>
          Close <kbd>M</kbd>
        </button>
      </div>
    </div>
  )
}

// ---------------- HUD ----------------
/** a hint pops up by itself when the visitor has made no progress for a while */
function useAutoHint() {
  useEffect(() => {
    let idle = 0
    let key = ''
    let wait = 50
    const id = setInterval(() => {
      const g = useGame.getState()
      if (g.phase !== 'game' || g.paused || g.panel || g.mapOpen || g.settingsOpen) return
      const k = `${g.seals.length}|${rt.richa.state}`
      if (k !== key) {
        key = k
        idle = 0
        wait = 50
        return
      }
      idle++
      if (idle >= wait) {
        idle = 0
        wait = 70
        showHint()
      }
    }, 1000)
    return () => clearInterval(id)
  }, [])
}

export function Hud({ onPro }: { onPro: () => void }) {
  useAutoHint()
  const room = useGame((s) => s.currentRoom)
  const seals = useGame((s) => s.seals)
  const discovered = useGame((s) => s.discovered)
  const flash = useGame((s) => s.flashlight)
  const objective = useGame((s) => s.objective)
  const hint = useGame((s) => s.hint)
  const sound = useGame((s) => s.settings.sound)
  const chase = useGame((s) => s.chase)
  const g = useGame.getState
  const info = rooms.find((r) => r.id === room)
  return (
    <div className={'hud' + (chase ? ' chase' : '')}>
      <div className="hud-tl">
        <div className="hud-room">{info ? `ROOM ${info.code} — ${info.name.toUpperCase()}` : room === 0 ? 'THE GRAND CORRIDOR' : ''}</div>
        <div className="hud-obj">{objective}</div>
        <div className="hud-stats">
          <span>
            SEALS BROKEN <b>{seals.length}/7</b>
          </span>
          <span className={flash ? 'on' : 'off'}>FLASHLIGHT {flash ? 'ON' : 'OFF'}</span>
        </div>
      </div>
      <div className="hud-tr">
        <button className="icon-btn" aria-label={sound ? 'Mute sound' : 'Unmute sound'} onClick={() => g().setSetting('sound', !sound)}>
          {sound ? '🔊' : '🔇'}
        </button>
        <button className="icon-btn hint-btn" aria-label="Show a hint" onClick={showHint}>
          HINT
        </button>
        <button className="icon-btn" aria-label="Map" onClick={() => g().setMapOpen(true)}>
          MAP
        </button>
        <button className="icon-btn" aria-label="Pause" onClick={() => g().setPaused(true)}>
          ❚❚
        </button>
        <button className="icon-btn wide" onClick={onPro}>
          PROFESSIONAL MODE
        </button>
        <div className="mini">
          <MapSvg />
        </div>
      </div>
      {hint && (
        <button className="hud-hint" onClick={() => interact()}>
          {!isTouch && <kbd>E</kbd>} {hint}
        </button>
      )}
      {!isTouch && <div className="hud-keys">WASD move · drag mouse to look · double-click to lock mouse · SHIFT run · E interact · F flashlight · H hint · M map · V camera · ESC pause · click floor to walk</div>}
    </div>
  )
}

export function Notice() {
  const notice = useGame((s) => s.notice)
  const [show, setShow] = useState(false)
  useEffect(() => {
    if (!notice) return
    setShow(true)
    if (notice.text === 'NEW MEMORY UNLOCKED') audio.chime()
  }, [notice?.id])
  if (!notice) return null
  return (
    <div className={'notice' + (show ? ' show' : '')} role="status" aria-live="polite">
      <div className="notice-t">{notice.text}</div>
      {notice.sub && <div className="notice-s">{notice.sub}</div>}
      <button className="notice-x" onClick={() => setShow(false)} aria-label="Close message">
        Close ✕
      </button>
    </div>
  )
}

// ---------------- scare overlay ----------------
export function Scare() {
  const scare = useGame((s) => s.scare)
  if (!scare) return null
  return (
    <div className={'scare ' + scare} aria-hidden="true">
      {scare === 'jump' && (
        <div className="scare-face">
          <div className="hair" />
          <div className="eye l"><i /></div>
          <div className="eye r"><i /></div>
          <div className="tear l" />
          <div className="tear r" />
          <div className="cracks" />
          <div className="mouth" />
        </div>
      )}
      <div className="scare-text">SHE FOUND YOU</div>
    </div>
  )
}

// ---------------- mobile controls ----------------
export function MobileControls() {
  const base = useRef<HTMLDivElement>(null)
  const knob = useRef<HTMLDivElement>(null)
  const flash = useGame((s) => s.flashlight)
  useEffect(() => {
    const el = base.current!
    let id = -1, cx = 0, cy = 0
    const R = 50
    const start = (e: PointerEvent) => {
      id = e.pointerId
      const r = el.getBoundingClientRect()
      cx = r.left + r.width / 2
      cy = r.top + r.height / 2
      el.setPointerCapture(id)
      move(e)
    }
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      let dx = e.clientX - cx, dy = e.clientY - cy
      const d = Math.hypot(dx, dy)
      if (d > R) {
        dx = (dx / d) * R
        dy = (dy / d) * R
      }
      knob.current!.style.transform = `translate(${dx}px, ${dy}px)`
      rt.joy.active = true
      rt.joy.x = dx / R
      rt.joy.y = -dy / R
      rt.runHeld = d > R * 0.95 ? rt.runHeld || false : rt.runHeld
    }
    const end = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      id = -1
      knob.current!.style.transform = ''
      rt.joy.active = false
      rt.joy.x = rt.joy.y = 0
    }
    el.addEventListener('pointerdown', start)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', end)
    el.addEventListener('pointercancel', end)
    return () => {
      el.removeEventListener('pointerdown', start)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', end)
      el.removeEventListener('pointercancel', end)
    }
  }, [])
  return (
    <div className="mobile">
      <div className="joy" ref={base} aria-label="Move joystick">
        <div className="knob" ref={knob} />
      </div>
      <div className="mbtns">
        <button className="mbtn act" onClick={() => interact()}>
          USE
        </button>
        <button
          className="mbtn"
          onPointerDown={() => (rt.runHeld = true)}
          onPointerUp={() => (rt.runHeld = false)}
          onPointerCancel={() => (rt.runHeld = false)}
          onPointerLeave={() => (rt.runHeld = false)}
        >
          RUN
        </button>
        <button className={'mbtn' + (flash ? ' on' : '')} onClick={() => useGame.getState().toggleFlashlight()}>
          LIGHT
        </button>
      </div>
      <div className="mhelp">Left: move · Right side: drag to look, tap to walk or open</div>
    </div>
  )
}
