// The three other dead of the house. None of them is Richa, and none of them is the ghost in the gown (Ghost.tsx).
//
//   The Lost Girl    a child in a white dress. Waits at the end of corridors, runs between rooms, lives in mirrors.
//                    Laughs, cries. Gone the moment you come close.
//   The Shadow Man   tall, faceless, top hat. Glides after you without a sound. A torch beam destroys him.
//   The Haunted Widow  sits dead still in a rocking chair, whispers. Turns her head. When you look away, she stands up.
//
// Movement: Yuka vehicles (steering) and Yuka state machines (what each one is doing). Bodies: rig.ts.
// Voices: Three.js PositionalAudio fixed to each body, so they stay in place as you turn your head.
import * as THREE from 'three'
import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { ArriveBehavior, State, StateMachine, Vehicle, Vector3 as YV } from 'yuka'
import { bus, react, rt, type Spirit, type Who } from './runtime'
import { doors, doorById, roomAt } from './layout'
import { activeBoxes, rayDist, resolve } from './collision'
import { audio, type Clip } from './audio'
import { Boundary } from './Avatar'
import { Motion, easePose, idle, locomotion, reach, useCharacter, wrap } from './Characters'
import { Spasm } from './acting'
import { Gait, Pose, clamp, damp, smooth, v } from './rig'
import { clipSpeed, hasClip } from './motion'
import { useGame } from '../state/store'

const SIDES = ['Left', 'Right'] as const
export const SPIRIT_GLB: Record<Who, string> = { girl: '/models/girl.glb', shadow: '/models/shadow.glb', widow: '/models/widow.glb' }

/** rocking chairs she may be found in: position, the way the chair faces, height of the seat */
export const CHAIRS = {
  hall: { x: 1.3, z: -18.4, yaw: -1.2, room: 0 },
  bedroom: { x: -7.9, z: -8.6, yaw: 0.9, room: 1 },
} as const
type ChairId = keyof typeof CHAIRS

// ---------- senses ----------
const reading = () => {
  const g = useGame.getState()
  return !!g.panel || g.paused || g.mapOpen || g.settingsOpen || g.phase !== 'game'
}
function clearLine(x: number, z: number) {
  const dx = x - rt.camPos.x, dz = z - rt.camPos.z, d = Math.hypot(dx, dz)
  return d < 0.5 || rayDist(rt.camPos.x, rt.camPos.z, dx / d, dz / d, d, activeBoxes(), 0) > d - 0.35
}
/** is she looking at this point? cone = cosine of the half angle */
function looksAt(x: number, z: number, cone: number) {
  const dx = x - rt.camPos.x, dz = z - rt.camPos.z, d = Math.hypot(dx, dz) || 1
  const h = Math.hypot(rt.camDir.x, rt.camDir.z) || 1
  return (dx / d) * (rt.camDir.x / h) + (dz / d) * (rt.camDir.z / h) > cone && clearLine(x, z)
}
const torchOn = (s: Spirit) => useGame.getState().flashlight && s.dist < 15 && looksAt(s.pos.x, s.pos.z, 0.945)
const inside = (id: string, depth: number): [number, number] => {
  const d = doorById[id]
  return Math.abs(d.center[0]) > 1 ? [d.center[0] + Math.sign(d.center[0]) * depth, d.center[1]] : [0, d.center[1] - depth]
}

// ---------- one mind per ghost ----------
class Mind {
  s: Spirit
  veh = new Vehicle()
  goal = new YV()
  fsm: StateMachine<Mind>
  voice: THREE.PositionalAudio | null = null
  sayT = 0
  watched = 0
  unseen = 0
  lit = 0
  dt = 0
  constructor(public who: Who) {
    this.s = rt.spirits[who]
    this.veh.updateOrientation = false
    this.veh.mass = 1
    this.veh.maxForce = 12
    this.veh.steering.add(new ArriveBehavior(this.goal, 1.4, 0.05))
    this.fsm = new StateMachine<Mind>(this)
    for (const k in STATES) this.fsm.add(k, new STATES[k as keyof typeof STATES]())
    this.fsm.changeTo('off')
  }
  say(name: Clip, vol = 1, rate = 1, take?: number) {
    const V = this.voice
    if (!V) return
    const b = audio.clip(name, take)
    if (!b) return
    if (V.isPlaying) V.stop()
    V.setBuffer(b)
    V.setPlaybackRate(rate)
    V.setVolume(vol)
    V.play()
  }
  /** every so often, a line; returns true when it speaks */
  murmur(every: number, name: Clip, vol: number, rate = 1) {
    if ((this.sayT -= this.dt) > 0) return false
    this.sayT = every * (0.7 + Math.random() * 0.7)
    this.say(name, vol, rate)
    return true
  }
  put(x: number, z: number, yaw?: number) {
    const s = this.s
    s.pos.set(x, 0, z)
    this.veh.position.set(x, 0, z)
    this.veh.velocity.set(0, 0, 0)
    s.yaw = yaw ?? Math.atan2(rt.player.x - x, rt.player.z - z)
    s.dist = Math.hypot(rt.player.x - x, rt.player.z - z)
  }
  /** steer toward a point at most this fast; walls and furniture hold */
  steer(x: number, z: number, speed: number) {
    const s = this.s
    this.goal.set(x, 0, z)
    this.veh.maxSpeed = speed
    this.veh.position.set(s.pos.x, 0, s.pos.z)
    this.veh.update(this.dt)
    const [cx, cz] = resolve(this.veh.position.x, this.veh.position.z, 0.22, activeBoxes())
    s.moving = Math.hypot(cx - s.pos.x, cz - s.pos.z) / Math.max(this.dt, 1e-3)
    s.pos.set(cx, 0, cz)
  }
  halt() {
    this.veh.velocity.set(0, 0, 0)
    this.s.moving = 0
  }
  face(k = 5) {
    const s = this.s
    s.yaw += wrap(Math.atan2(rt.player.x - s.pos.x, rt.player.z - s.pos.z) - s.yaw) * Math.min(1, this.dt * k)
  }
  go(mode: string, dur: number, data: any = {}) {
    const s = this.s
    s.t = 0
    s.dur = dur
    s.seen = 0
    s.data = data
    s.stand = 1
    s.moving = 0
    s.arm = 0
    this.sayT = 0.6 + Math.random() * 1.2
    this.watched = this.unseen = this.lit = 0
    this.fsm.changeTo(mode)
  }
  leave(sound?: Clip, vol = 0.7) {
    if (sound) this.say(sound, vol)
    this.fsm.changeTo('leaving')
  }
  /** the first time she notices this one: her body answers before she does */
  noticed() {
    const s = this.s
    if (s.data.noticed || s.op < 0.4 || s.dist > 12 || !looksAt(s.pos.x, s.pos.z, 0.86)) return false
    s.data.noticed = true
    if (s.dist < 9) {
      react('startle', 900)
      audio.gasp(0.5)
    }
    return true
  }
}

abstract class Mode extends State<Mind> {
  mode = ''
  goal = 1
  enter(m: Mind) {
    m.s.mode = this.mode
    m.s.goal = this.goal
  }
  exit() {}
}

class Off extends Mode {
  mode = 'off'
  goal = 0
}
class Leaving extends Mode {
  mode = 'leaving'
  goal = 0
  enter(m: Mind) {
    super.enter(m)
    m.s.t = 0
    m.halt()
  }
  execute(m: Mind) {
    if (m.s.t > 1.1) m.fsm.changeTo('off')
  }
}
/** posed by the filmed escape */
class Cine extends Mode {
  mode = 'cine'
}

/** the girl at the end of the corridor, or half hidden in a doorway */
class Waiting extends Mode {
  mode = 'waiting'
  execute(m: Mind) {
    const s = m.s
    m.face(1.6)
    // she cries into her hands for a moment before she looks up
    if ((!s.data.sad || m.watched > 1.7) && m.noticed()) m.say(s.data.sad ? 'cry' : 'laugh', 0.8, 0.94)
    if (looksAt(s.pos.x, s.pos.z, 0.9)) m.watched += m.dt
    m.murmur(4.6, s.data.sad ? 'cry' : 'laugh', 0.55, s.data.sad ? 1 : 0.92)
    // she never lets anyone reach her
    if (s.dist < (s.data.dare ?? 4.4) || m.watched > 6 || s.t > s.dur) m.leave(Math.random() < 0.3 ? 'scream' : 'laugh', 0.7)
  }
}
/** something crosses the corridor ahead: bare feet running, or a tall shape gliding */
class Crossing extends Mode {
  mode = 'crossing'
  execute(m: Mind) {
    const s = m.s, d = s.data
    const speed = m.who === 'girl' ? 2.9 : 1.7
    s.pos.x += d.dir * speed * m.dt
    s.moving = speed
    s.yaw = d.dir > 0 ? Math.PI / 2 : -Math.PI / 2
    s.goal = Math.abs(s.pos.x) < 1.55 ? 1 : 0
    if (m.who === 'girl' && (d.step = (d.step ?? 0) - m.dt) < 0) {
      d.step = 0.21
      audio.footstep({ x: s.pos.x, y: 0, z: s.pos.z }, 0.45, true)
    }
    // once in a while it stops halfway and looks at her
    if (d.stop === undefined) d.stop = Math.random() < 0.4 ? 0.9 + Math.random() * 0.9 : 0
    if (d.stop > 0 && Math.abs(s.pos.x) < 0.25) {
      d.stop -= m.dt
      s.pos.x -= d.dir * speed * m.dt
      s.moving = 0
      m.face(14)
    }
    if (Math.abs(s.pos.x) < 1) m.noticed()
    if (s.pos.x * d.dir > 2.1 || s.t > s.dur) m.leave()
  }
}
/** in the glass, and nowhere else */
class Mirror extends Mode {
  mode = 'mirror'
  execute(m: Mind) {
    const s = m.s, p = rt.player
    const side = s.data.side
    // just over the visitor's shoulder, wherever she moves
    s.pos.x += (p.x + side * 0.62 - s.pos.x) * Math.min(1, m.dt * 3)
    s.pos.z = p.z + (m.who === 'widow' ? 1.15 : 0.95)
    s.yaw = Math.PI
    m.murmur(3, m.who === 'girl' ? 'laugh' : 'whisperF', 0.5, 0.9)
    if (s.t > 0.9 && !s.data.noticed && looksAt(-5.5, -9.75, 0.9)) {
      s.data.noticed = true
      setTimeout(() => (react('startle', 1000), audio.gasp(0.55)), 700)
    }
    if (s.t > s.dur || roomAt(p.x, p.z) !== 1 || p.z > -6.2) m.leave()
  }
}
/** a shape against the storm, outside the glass */
class Window extends Mode {
  mode = 'window'
  execute(m: Mind) {
    const s = m.s
    if (s.t > 0.25 && !s.data.flash) {
      s.data.flash = true
      bus.emit('lightning')
    }
    if (looksAt(s.pos.x, s.pos.z, 0.85) && !s.data.noticed && s.t > 0.5) {
      s.data.noticed = true
      react('startle', 900)
      audio.play('low', { vol: 0.5 })
    }
    if (s.t > s.dur) m.leave()
  }
}

/** he keeps his distance, a few metres back along the way you came, and closes in while you are not looking */
class Following extends Mode {
  mode = 'following'
  execute(m: Mind) {
    const s = m.s, p = rt.player, trail = s.data.trail as { x: number; z: number }[]
    const last = trail[trail.length - 1]
    if (!last || Math.hypot(last.x - p.x, last.z - p.z) > 0.4) trail.push({ x: p.x, z: p.z })
    if (trail.length > 60) trail.shift()
    const seen = looksAt(s.pos.x, s.pos.z, 0.8)
    m.watched = seen ? m.watched + m.dt : Math.max(0, m.watched - m.dt * 0.3)
    // the longer he follows, the closer he dares to come
    s.data.nerve ??= 0.1 + Math.random() * 0.2
    const gap = Math.max(1.7, 5.6 - s.t * s.data.nerve)
    if (!seen && s.dist > gap) {
      const back = trail[Math.max(0, trail.length - 1 - Math.round(gap / 0.4))] ?? p
      m.steer(back.x, back.z, s.dist > 7 ? 3.6 : 1.9)
    } else m.halt()
    m.face(9)
    s.arm = damp(s.arm, s.dist < 2.3 && !seen ? 1 : 0, 1.2, m.dt)
    m.murmur(7, 'whisperM', s.dist < 3.5 ? 0.75 : 0.4, 0.86)
    m.noticed()
    burn(m)
    if (m.watched > 3 || s.t > s.dur || s.dist > 16) m.leave('whoosh', 0.5)
  }
}
/** standing in a dark doorway, or right behind you */
class Standing extends Mode {
  mode = 'standing'
  execute(m: Mind) {
    const s = m.s
    m.face(6)
    m.murmur(4.5, m.who === 'shadow' ? 'whisperM' : 'whisperF', 0.6, 0.9)
    m.noticed()
    if (m.who === 'shadow') burn(m)
    if (s.data.close) {
      s.arm = damp(s.arm, smooth((s.t - 0.8) / 1.6), 4, m.dt)
      if (looksAt(s.pos.x, s.pos.z, 0.75) && s.t > 0.4) {
        react('fear', 800)
        if (useGame.getState().settings.jumpScares) audio.sting(0.4)
        audio.yelp(0.6)
        rt.shake = Math.max(rt.shake, 0.5)
        return m.leave('whoosh', 0.8)
      }
    }
    if (s.t > s.dur || (!s.data.close && s.dist < 2)) m.leave(m.who === 'shadow' ? 'whoosh' : 'whisperF', 0.6)
  }
}
/** light undoes him */
function burn(m: Mind) {
  const s = m.s
  m.lit = torchOn(s) ? m.lit + m.dt : 0
  if (m.lit > 0.05) rt.flashFlicker = Math.max(rt.flashFlicker, 0.08)
  if (m.lit < 0.55) return
  rt.flashFlicker = 0.5
  if (s.dist < 6) react('startle', 800)
  m.leave('whoosh', 0.9)
}

/** the widow in her chair. She stares ahead; slowly her head comes round */
class Rocking extends Mode {
  mode = 'rocking'
  enter(m: Mind) {
    super.enter(m)
    m.s.stand = 0
    rt.rock[m.s.data.chair as ChairId].amp = 1
  }
  execute(m: Mind) {
    const s = m.s, R = rt.rock[s.data.chair as ChairId]
    const seen = looksAt(s.pos.x, s.pos.z, 0.84)
    m.murmur(3.6, 'whisperF', 0.7, 0.8)
    if ((s.data.creak = (s.data.creak ?? 1) - m.dt) < 0) {
      s.data.creak = 1.95
      audio.play('rock', { at: { x: s.pos.x, y: 0.3, z: s.pos.z }, vol: 0.75 * Math.max(0.15, R.amp) })
    }
    if (m.noticed()) s.data.turnAt = s.t + 0.8
    if (seen) m.watched += m.dt
    // the rocking stops while her head turns
    if (s.data.turnAt && s.t > s.data.turnAt) R.amp = damp(R.amp, 0, 1.4, m.dt)
    m.unseen = m.watched > 1.6 && !seen ? m.unseen + m.dt : 0
    if (m.unseen > 0.35 && s.dist < 11 && useGame.getState().settings.intensity !== 'low') return void m.fsm.changeTo('rising')
    if (s.dist < 1.5 || s.t > s.dur) m.leave('whisperF', 0.8)
  }
  exit() {
    rt.rock.hall.amp = Math.min(rt.rock.hall.amp, 0.9)
  }
}
/** the instant you look away */
class Rising extends Mode {
  mode = 'rising'
  enter(m: Mind) {
    super.enter(m)
    m.s.data.from = m.s.t
    rt.rock[m.s.data.chair as ChairId].amp = 1.3
    audio.play('creak', { at: { x: m.s.pos.x, y: 0.4, z: m.s.pos.z }, vol: 0.9, take: 4 })
    audio.silence(1.2, 4)
  }
  execute(m: Mind) {
    const s = m.s, k = smooth((s.t - s.data.from) / 0.38)
    s.stand = k
    const C = CHAIRS[s.data.chair as ChairId]
    // out of the chair, onto the open floor
    const fx = Math.sin(C.yaw), fz = Math.cos(C.yaw)
    s.pos.set(C.x + fx * 0.75 * k, 0, C.z + fz * 0.75 * k)
    m.face(7)
    if (k >= 1) {
      m.watched = 0
      m.fsm.changeTo('creeping')
    }
  }
}
/** she only moves when nobody is looking */
class Creeping extends Mode {
  mode = 'creeping'
  execute(m: Mind) {
    const s = m.s, p = rt.player
    const seen = looksAt(s.pos.x, s.pos.z, 0.72)
    if (seen) {
      m.halt()
      m.watched += m.dt
      if (m.noticed() || (!s.data.froze && s.dist < 7)) {
        s.data.froze = true
        react('fear', 900)
        audio.gasp(0.7)
      }
    } else {
      m.face(8)
      const ang = Math.atan2(s.pos.x - p.x, s.pos.z - p.z)
      m.steer(p.x + Math.sin(ang) * 1.1, p.z + Math.cos(ang) * 1.1, 1.75)
      s.data.step = (s.data.step ?? 0) + s.moving * m.dt
      if (s.data.step > 0.55) {
        s.data.step = 0
        audio.footstep({ x: s.pos.x, y: 0, z: s.pos.z }, 0.5, true)
      }
      m.murmur(3.2, 'whisperF', 0.8, 0.82)
    }
    s.arm = damp(s.arm, smooth((5 - s.dist) / 3), 3, m.dt)
    if (s.dist < 1.75 && (seen || s.data.near > 1.6)) {
      const set = useGame.getState().settings
      if (set.jumpScares) audio.screech(0.65)
      audio.yelp(0.75)
      react('fear', 1100)
      rt.shake = Math.max(rt.shake, 0.8)
      rt.lightsFlicker = 1
      return m.leave('growl', 0.9)
    }
    s.data.near = s.dist < 1.75 ? (s.data.near ?? 0) + m.dt : 0
    if (m.watched > 5 || s.t > s.dur || (roomAt(p.x, p.z) !== roomAt(s.pos.x, s.pos.z) && s.dist > 6)) m.leave('whisperF', 0.8)
  }
}
const STATES = { off: Off, leaving: Leaving, cine: Cine, waiting: Waiting, crossing: Crossing, mirror: Mirror, window: Window, following: Following, standing: Standing, rocking: Rocking, rising: Rising, creeping: Creeping }

const minds = {} as Record<Who, Mind>
const mind = (w: Who) => (minds[w] ||= new Mind(w))

/** panes a figure can stand behind: x, sill, z, facing, room */
const PANES = [
  { x: -8.86, z: -6, yaw: Math.PI / 2, room: 1, y: 0.35 }, { x: 8.86, z: -22, yaw: -Math.PI / 2, room: 6, y: 0.35 },
  { x: -8.86, z: -22, yaw: Math.PI / 2, room: 5, y: 0.35 }, { x: -3.86, z: -44, yaw: Math.PI / 2, room: 8, y: 0.5 },
  { x: 3.86, z: -44, yaw: -Math.PI / 2, room: 8, y: 0.5 }, { x: 1.86, z: -29.5, yaw: -Math.PI / 2, room: 0, y: 0.95 },
]

export const spiritsBusy = () => rt.spirits.girl.mode !== 'off' || rt.spirits.shadow.mode !== 'off' || rt.spirits.widow.mode !== 'off'

/** starts a haunting if the house and the visitor's position allow it; false = pick something else */
export function haunt(who: Who, act: string): boolean {
  const m = mind(who), p = rt.player, here = roomAt(p.x, p.z)
  if (!ready[who] || rt.cine) return false
  const ahead = rt.camDir.z < 0 ? -1 : 1
  switch (act) {
    case 'end': {
      if (here) return false
      const z = clamp(p.z + ahead * (10 + Math.random() * 3), -37, 1.2)
      if (Math.abs(z - p.z) < 7) return false
      m.put((Math.random() - 0.5) * 0.9, z)
      m.go('waiting', 7 + Math.random() * 7, { sad: Math.random() < 0.5, dare: 2.6 + Math.random() * 3.4 })
      return true
    }
    case 'door': {
      const list = doors.filter((d) => !d.locked && !d.exit && d.id !== 'd8' && d.room !== here && (rt.doorAngle[d.id] ?? 0) > 0.6 && Math.abs(d.center[1] - p.z) < 11 && Math.hypot(d.center[0] - p.x, d.center[1] - p.z) > (who === 'girl' ? 5 : 2.8))
      if (!list.length || here) return false
      const d = list[Math.floor(Math.random() * list.length)]
      const [x, z] = inside(d.id, who === 'girl' ? 0.35 : 1.1)
      m.put(x, z + (who === 'girl' ? 0.3 : 0))
      m.go(who === 'girl' ? 'waiting' : 'standing', 10, { sad: true })
      return true
    }
    case 'cross': {
      if (here) return false
      const z = clamp(p.z + ahead * (5.5 + Math.random() * 3), -26, 0.5)
      if (Math.abs(z - p.z) < 4.5) return false
      const dir = Math.random() < 0.5 ? 1 : -1
      m.put(-dir * 1.95, z)
      m.go('crossing', 4, { dir })
      if (who === 'girl') m.say('laugh', 0.8, 0.95)
      return true
    }
    case 'mirror': {
      if (here !== 1 || useGame.getState().settings.graphics === 'low' || p.z > -7) return false
      m.put(p.x, p.z + 1)
      m.go('mirror', 5.5, { side: Math.random() < 0.5 ? 1 : -1 })
      return true
    }
    case 'window': {
      const w = PANES.filter((q) => q.room === here && Math.hypot(q.x - p.x, q.z - p.z) < 10)
      if (!w.length) return false
      const q = w[Math.floor(Math.random() * w.length)]
      m.put(q.x, q.z, q.yaw)
      m.go('window', 2.6, { lift: q.y })
      return true
    }
    case 'follow': {
      if (here) return false
      const z = clamp(p.z - ahead * 6.5, -37, 1.2)
      if (Math.abs(z - p.z) < 4.5) return false
      m.put(0, z)
      m.go('following', 18 + Math.random() * 14, { trail: [{ x: 0, z }, { x: p.x, z: p.z }] })
      return true
    }
    case 'behind': {
      const h = Math.hypot(rt.camDir.x, rt.camDir.z) || 1
      const [x, z] = resolve(p.x - (rt.camDir.x / h) * 3.6, p.z - (rt.camDir.z / h) * 3.6, 0.25, activeBoxes())
      if (roomAt(x, z) !== here || Math.hypot(x - p.x, z - p.z) < 3.2) return false
      m.put(x, z)
      m.go('standing', 8, { close: true, noticed: true })
      return true
    }
    case 'rock': {
      const id = (Object.keys(CHAIRS) as ChairId[]).find((k) => CHAIRS[k].room === here)
      if (!id) return false
      const C = CHAIRS[id], d = Math.hypot(C.x - p.x, C.z - p.z)
      // she is never seen arriving: only already there
      if (d < 3 || d > 13 || (d < 8 && looksAt(C.x, C.z, 0.8))) return false
      m.put(C.x, C.z, C.yaw)
      m.go('rocking', 24, { chair: id })
      return true
    }
  }
  return false
}
export const ready: Record<Who, boolean> = { girl: false, shadow: false, widow: false }

let ears: THREE.AudioListener | null = null

function Body({ who }: { who: Who }) {
  const { model, rig, fx, face, lit, mixer } = useCharacter(SPIRIT_GLB[who], who)
  const root = useRef<THREE.Group>(null!)
  const S = useRef({ motion: new Motion(), gait: new Gait(), pose: new Pose(), yaw: 0, tilt: 0, tiltTo: 0.2, hold: 1, layer: 0, step: 0, spasm: new Spasm(), grin: 0 }).current
  const M = useMemo(() => mind(who), [who])
  // proportions of this body relative to the adult the shared poses were made for
  const k = rig.hipY / 0.93
  useEffect(() => {
    ready[who] = true // compiled and uploaded by Curtain (Game.tsx)
    M.fsm.changeTo('off')
    M.s.op = 0
    return () => {
      ready[who] = false
      M.fsm.changeTo('off')
      M.voice?.isPlaying && M.voice.stop()
      M.voice = null
    }
  }, [])

  useFrame((st, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05), t = st.clock.elapsedTime
    const s = M.s, p = rt.player
    if (!M.voice && ears) {
      M.voice = new THREE.PositionalAudio(ears)
      M.voice.setRefDistance(2.2)
      M.voice.setRolloffFactor(1.15)
      M.voice.position.y = 1.5 * k
      audio.echo(M.voice.gain, 0.6)
      root.current.add(M.voice)
    }
    // ----- think -----
    M.dt = dt
    if (s.mode !== 'off') s.t += dt
    s.dist = Math.hypot(p.x - s.pos.x, p.z - s.pos.z)
    if (s.mode !== 'cine') s.moving = 0
    if (s.mode !== 'off' && s.mode !== 'leaving' && s.mode !== 'cine' && (reading() || rt.frozen || rt.ghost.scare)) M.leave()
    M.fsm.update()
    s.op = damp(s.op, s.goal, s.goal > s.op ? (s.mode === 'cine' ? 20 : 4.5) : 7, dt)
    const op = s.op < 0.02 ? 0 : s.op
    root.current.visible = op > 0
    fx.fade.value = op
    if (!op) {
      S.motion.last.set(1e9, 0, 0)
      S.pose = new Pose()
      return
    }

    // ----- body -----
    const chair = s.data.chair as ChairId | undefined
    const seated = chair && (s.mode === 'rocking' || s.mode === 'rising' || (s.mode === 'leaving' && s.stand < 0.5))
    const G = root.current
    const pane = s.mode === 'window' || (s.mode === 'leaving' && s.data.lift !== undefined)
    // behind glass the figure is pressed flat against the pane, so it never reaches into the room
    G.scale.set(1, 1, pane ? 0.025 : 1)
    const float = who === 'shadow' && !pane ? 0.03 + Math.sin(t * 1.1) * 0.012 : 0
    G.position.set(s.pos.x, pane ? s.data.lift + (who === 'girl' ? 0.55 : -0.25) : float, s.pos.z)
    G.rotation.set(seated ? rt.rock[chair!].a * (1 - s.stand) : 0, s.yaw, 0, 'YXZ')
    const wantLayer = s.mode === 'mirror' || (s.mode === 'leaving' && s.data.side !== undefined) ? 1 : 0
    if (wantLayer !== S.layer) {
      S.layer = wantLayer
      model.traverse((o) => o.layers.set(wantLayer)) // 1 = drawn only by the mirror
    }
    S.motion.update(G, dt, who === 'shadow' ? 1.8 : 1.2)
    const P = new Pose()
    const speed = Math.hypot(S.motion.vel.x, S.motion.vel.z)
    const walks = who !== 'shadow' && speed > 0.15
    S.gait.update(P, rig, dt, walks ? S.motion.vel.x : 0, walks ? S.motion.vel.z : 0, { limp: who === 'widow' ? 0.8 : 0 })
    const rel = clamp(wrap(Math.atan2(rt.camPos.x - s.pos.x, rt.camPos.z - s.pos.z) - s.yaw), -1.45, 1.45)
    if ((S.hold -= dt) < 0) {
      S.hold = 1.6 + Math.random() * 3
      S.tiltTo = (Math.random() < 0.5 ? -1 : 1) * (0.1 + Math.random() * 0.4)
    }
    const talk = M.voice?.isPlaying ? 0.5 + 0.5 * Math.sin(t * 17) * Math.sin(t * 7.3) : 0
    let mouth = 0, rage = 0, sad = 0, smile = 0, fright = 0
    // how long she has been looking at this one: the faces change slowly, while she watches
    S.grin = s.data.noticed || s.data.froze ? Math.min(1, S.grin + dt * 0.38) : Math.max(0, S.grin - dt)
    const jolt = S.spasm.step(dt, t, who === 'girl' ? 7 : 4.2) * (s.mode === 'crossing' ? 0 : 1)
    P.head[2] += jolt * (who === 'girl' ? 0.3 : 0.5)
    P.head[1] += jolt * 0.25
    P.shrug += Math.abs(jolt) * 0.2
    P.swing.Left[0] += jolt * 0.2

    if (who === 'girl') {
      // small, loose, swaying from the ankles; the head falls slowly to one side and stays there
      idle(P, t, 1, 0.1)
      S.tilt = damp(S.tilt, 0.18 + Math.abs(S.tiltTo) * 0.8, 1.1, dt)
      S.yaw = damp(S.yaw, rel, 2.2, dt)
      P.hipsX += Math.sin(t * 0.8) * 0.02
      P.hips[2] += Math.sin(t * 0.8) * 0.04
      P.head[2] += S.tilt
      P.head[0] += 0.2
      P.head[1] += S.yaw * 0.8
      for (const sd of SIDES) P.curl[sd] = 0.5
      if (s.data.sad && s.mode === 'waiting' && !s.data.noticed) {
        // crying into her hands until she is noticed
        reach(P, 'Left', 0.05 * k, 1.42 * k, 0.15 * k, 1, v(0.8, -0.6, 0.1))
        reach(P, 'Right', -0.05 * k, 1.42 * k, 0.15 * k, 1, v(-0.8, -0.6, 0.1))
        P.head[0] += 0.25
        P.shrug += 0.12 + Math.sin(t * 9) * 0.02
        P.spine[0] += 0.12
        sad = 1
      }
      // the crying stops. Then the corners of her mouth go up, and keep going
      smile = sad ? 0 : S.grin * 1.1
      sad = Math.max(sad, s.data.sad ? 0.6 * (1 - S.grin) : 0)
      mouth = talk * 0.25
      if (s.mode === 'leaving' && s.dist < 5) (mouth = 0.9), (smile = 0)
      if (s.mode === 'cine') (rage = 0.9), (smile = 0)
    } else if (who === 'shadow') {
      // no breath, no sway, no steps: he simply is somewhere else
      P.foot.Left.p.set(0.07 * k, rig.ankle + 0.02, 0)
      P.foot.Right.p.set(-0.07 * k, rig.ankle + 0.02, -0.02)
      P.foot.Left.pitch = P.foot.Right.pitch = 0.35
      P.spine[0] += 0.05 + clamp(speed * 0.05, 0, 0.16)
      P.head[0] += 0.14
      S.yaw = damp(S.yaw, rel, 12, dt)
      S.tilt = damp(S.tilt, s.dist < 5 ? 0.3 : 0, 0.7, dt)
      P.head[1] += S.yaw * 0.9
      P.head[2] += S.tilt
      for (const sd of SIDES) {
        P.swing[sd][2] = 0.05
        P.swing[sd][1] = 0.02
        P.curl[sd] = 0.12 + Math.sin(t * 0.9 + (sd === 'Left' ? 0 : 2)) * 0.1
      }
      if (s.arm > 0.02) {
        reach(P, 'Right', -0.12 * k, 1.42 * k, 0.55 * k, s.arm, v(-0.8, -0.6, 0))
        P.curl.Right = 0.18 + Math.sin(t * 6) * 0.06
      }
      // a face tries to come through the skin where there is none
      fright = 0.5 + 0.25 * Math.sin(t * 0.8)
      const near = smooth((5.5 - s.dist) / 3.5)
      rage = near * 0.5
      mouth = Math.max(near * (0.55 + 0.45 * Math.sin(t * 2.3)), s.arm, s.mode === 'cine' ? 1 : 0)
    } else {
      const sit = 1 - s.stand
      idle(P, t, 1 - sit, 0)
      const look = s.mode === 'rocking' ? (s.data.turnAt && s.t > s.data.turnAt ? rel : 0) : rel
      // in the chair her head comes round at the speed of a clock hand
      S.yaw = s.mode === 'rocking' ? S.yaw + clamp(look - S.yaw, -0.5 * dt, 0.5 * dt) : damp(S.yaw, look, 9, dt)
      S.tilt = damp(S.tilt, s.mode === 'rocking' ? 0.06 : S.tiltTo, s.mode === 'rocking' ? 1 : 16, dt)
      P.head[1] += S.yaw * 0.95
      P.spine[1] += S.yaw * 0.1
      P.head[2] += S.tilt
      P.head[0] += s.mode === 'rocking' ? 0.1 : 0.2
      P.spine[0] += 0.08 + s.stand * 0.16
      if (sit > 0.01) {
        // both feet flat, hands closed over the ends of the arm rests
        P.hipsY = THREE.MathUtils.lerp(P.hipsY, 0.5 - rig.hipY, sit)
        P.hipsZ = THREE.MathUtils.lerp(P.hipsZ, -0.14, sit)
        P.hips[0] = THREE.MathUtils.lerp(P.hips[0], -0.14, sit)
        for (const sd of SIDES) {
          const sg = sd === 'Left' ? 1 : -1
          P.foot[sd].p.lerp(v(sg * 0.13, rig.ankle + 0.01, 0.36), sit)
          reach(P, sd, sg * 0.27, 0.69, 0.24, sit, v(sg * 1, -0.2, -0.8))
          P.curl[sd] = 0.9
        }
      }
      if (s.arm > 0.02 && sit < 0.5) {
        const sh = Math.sin(t * 13) * 0.01
        reach(P, 'Left', 0.17 + sh, 1.34, 0.5, s.arm, v(0.9, -0.5, 0))
        reach(P, 'Right', -0.17 - sh, 1.28, 0.46, s.arm, v(-0.9, -0.5, 0))
        P.curl.Left = P.curl.Right = 0.55
      }
      const lunge = s.arm > 0.6 || s.mode === 'cine' ? 1 : 0
      rage = lunge * 0.85
      mouth = talk * 0.3 + lunge * 0.6
      smile = lunge ? 0 : S.grin
      sad = lunge || S.grin > 0.2 ? 0 : 0.5
    }
    // captured walks and runs for the ones with feet
    if (who === 'girl') locomotion(mixer, rig, dt, speed, walks ? 1 : 0, 'f_idle')
    else if (who === 'widow') mixer.update(dt, walks && hasClip('z_zombie_walk') ? { z_zombie_walk: [1, clamp(speed / clipSpeed('z_zombie_walk', rig.hipY), 0.3, 2.2)] } : {}, 9)
    P.lookHead = [0.1, S.yaw * 0.7, S.tilt]
    easePose(S.pose, P, dt, s.mode === 'rising' ? 22 : 10)
    S.pose.lookHead = P.lookHead
    S.pose.lookSpine = P.lookSpine
    rig.solve(S.pose, 0, undefined, mixer.take)
    fx.sway.copy(S.motion.sway)
    fx.time.value = t
    const mumble = who === 'widow' && s.mode === 'rocking' ? 0.22 * Math.max(0, Math.sin(t * 11) * Math.sin(t * 2.7)) : 0
    face.update(dt, {
      blink: who === 'widow' && s.mode === 'rocking' && Math.sin(t * 0.7) > 0.985 ? 1 : 0,
      scream: mouth, rage, sad, smile, jaw: mumble, fear: fright,
    }, { onset: rage > 0.6 ? 16 : 5, ease: 5, nerves: jolt ? 0.8 : sad > 0.8 ? 0.3 : 0, look: [s.mode === 'rocking' && !s.data.turnAt ? 0 : clamp(rel - S.yaw, -0.5, 0.5) + rel * 0.12, 0.04] })
    for (const m of lit) m.emissiveIntensity = m.userData.glow * (pane ? 0 : S.layer ? 14 : 1)
  })
  return (
    <group ref={root} visible={false}>
      <primitive object={model} />
    </group>
  )
}

function Presence() {
  const { camera } = useThree()
  useEffect(() => {
    return () => {
      if (ears) {
        camera.remove(ears)
        ears = null
        audio.external = false
      }
    }
  }, [])
  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    if (!ears && audio.ready && audio.ctx) {
      THREE.AudioContext.setContext(audio.ctx)
      ears = new THREE.AudioListener()
      ears.gain.disconnect()
      ears.gain.connect(audio.sfx)
      camera.add(ears)
      audio.external = true
    }
    // chairs keep rocking after whoever sat there has gone
    const t = performance.now() / 1000
    for (const k in rt.rock) {
      const R = rt.rock[k as ChairId]
      R.amp = Math.max(0, R.amp - (rt.spirits.widow.data.chair === k && rt.spirits.widow.mode === 'rocking' ? 0 : dt * 0.12))
      R.a = Math.sin(t * 3.2) * 0.1 * Math.min(1, R.amp)
    }
    // how close is the nearest of them, and is the torch starting to fail?
    let dread = 0
    for (const w of ['girl', 'shadow', 'widow'] as Who[]) {
      const s = rt.spirits[w]
      if (s.op < 0.3 || s.mode === 'window') continue
      dread = Math.max(dread, clamp(1.15 - s.dist / 10, 0, 1) * (w === 'girl' ? 0.6 : 1))
      if (s.dist < 4.8 && !rt.cine && Math.random() < dt * 1.6) rt.flashFlicker = Math.max(rt.flashFlicker, 0.08 + Math.random() * 0.18)
    }
    rt.dread = damp(rt.dread, dread, dread > rt.dread ? 3 : 0.8, dt)
  })
  return null
}

/** they arrive with everything else, behind the curtain, so their first appearance costs nothing */
export function Spirits() {
  return (
    <>
      <Presence />
      {(['girl', 'shadow', 'widow'] as Who[]).map((w) => (
        <Boundary key={w} fallback={null}>
          <Suspense fallback={null}>
            <Body who={w} />
          </Suspense>
        </Boundary>
      ))}
    </>
  )
}
export const spiritMind = mind
