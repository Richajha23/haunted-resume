// The way out, hand in hand.
//
// Run()   from the final hall down to the last third of the corridor the visitor is still in control. The house fights
//         back along the way: doors fly open ahead of her and slam behind, the other three step out of the dark.
// Film()  the last stretch is filmed: one GSAP timeline drives the runners, the four ghosts, the doors, the sound and the
//         camera, from the corridor to the garden. The timeline is advanced by the render loop, so it pauses with the
//         game, runs at any frame rate, and can be skipped.
import * as THREE from 'three'
import gsap from 'gsap'
import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { bus, rt, type Who } from './runtime'
import { doors, roomAt } from './layout'
import { audio } from './audio'
import { clearTravel } from './Player'
import { haunt, ready, spiritMind, spiritsBusy } from './Spirits'
import { useGame } from '../state/store'

const DOOR_Z = 2
const STOP_Z = 8.6
const SPEED = 4.3
const GHOSTS: Who[] = ['girl', 'shadow', 'widow']

export const canFilm = () => rt.richa.state === 'following' && Math.hypot(rt.richa.pos.x - rt.player.x, rt.richa.pos.z - rt.player.z) < 3.2

/** things that happen along the corridor while she still runs by herself */
function useGauntlet() {
  const done = useRef(new Set<string>()).current
  return () => {
    const R = rt.richa.state, p = rt.player, g = useGame.getState()
    if (R !== 'following') return void (R === 'trapped' && done.clear())
    if (g.panel || g.paused || g.mapOpen || g.settingsOpen || rt.frozen || roomAt(p.x, p.z) !== 0) return
    const once = (id: string, z: number) => p.z > z && !done.has(id) && !!done.add(id)
    if (once('music', -39)) audio.bed('chase', 0.75, 1.5)
    if (once('open', -36)) {
      // every door on the way flies open
      doors.filter((d) => d.room >= 3 && d.room <= 7).forEach((d, i) => setTimeout(() => {
        if (!useGame.getState().doors[d.id]) {
          useGame.getState().setDoor(d.id, true)
          audio.creak({ x: d.center[0], y: 1.2, z: d.center[1] }, 0.6, 1.2)
        }
      }, i * 260))
      rt.lightsFlicker = 1
    }
    if (once('shadow', -34) && !spiritsBusy()) haunt('shadow', 'cross')
    if (once('laugh', -29)) audio.play('laugh', { at: { x: 0, y: 1.2, z: -14 }, vol: 1, near: 4, echo: 1.6 })
    if (once('girl', -26) && !spiritsBusy()) haunt('girl', 'cross')
    // each one bangs shut once both of them are past it
    for (const d of doors) {
      if (d.room < 3 || d.room > 7 || !g.doors[d.id]) continue
      const behind = Math.min(p.z, rt.richa.pos.z) - d.center[1]
      if (behind > 1.7 && !done.has('shut' + d.id)) {
        done.add('shut' + d.id)
        rt.slam[d.id] = true
        g.setDoor(d.id, false)
        rt.lightsFlicker = Math.max(rt.lightsFlicker, 0.8)
      }
    }
  }
}

type Reel = { tl: gsap.core.Timeline; c: ReturnType<typeof reelState>; z0: number; x0: number; rx0: number; rz0: number; dur: number }
const reelState = (z: number) => ({
  z, // the runners
  side: 0, // 0 = where they were, 1 = side by side
  hand: 0,
  ghost: 0, ghostX: 0, reach: 1, // main ghost: position along z
  girl: 0, shadow: 0, widow: 0,
  // camera: position and target; `ride` = how much both travel with the runners
  x: 0, y: 1.3, d: 3.4, tx: 0, ty: 1.2, td: 0, ride: 1, fov: 50, roll: 0,
  turn: 0, fear: 1, shake: 0,
})

export function Escape() {
  const { camera } = useThree()
  const reel = useRef<Reel | null>(null)
  const gauntlet = useGauntlet()
  const last = useRef({ z: 0, bob: 0, step: 0, gz: 0 }).current

  function finish() {
    if (!reel.current) return
    reel.current.tl.kill()
    reel.current = null
    const g = useGame.getState()
    audio.bed('chase', 0, 1)
    audio.bed('peace', 0.8, 1.5)
    g.setFinale(0)
    g.setEscaped(true)
    g.setRescue('saved')
    rt.richa.state = 'escaped'
    rt.link.k = 0
    rt.fear = 0
    rt.ghost.state = 'hidden'
    GHOSTS.forEach((w) => spiritMind(w).fsm.changeTo('off'))
    rt.cine = rt.frozen = rt.runHeld = false
    g.setPhase('ending')
  }

  function start() {
    const g = useGame.getState()
    if (reel.current || rt.cine || g.phase !== 'game') return
    const p = rt.player, R = rt.richa, set = g.settings
    const calm = set.reducedMotion, loud = set.jumpScares, low = set.intensity === 'low'
    bus.emit('escape-start')
    rt.cine = rt.frozen = true
    rt.keys.clear()
    clearTravel()
    rt.action = R.action = 'none'
    rt.introCam = false
    g.setHint(null)
    g.setChase(false)
    g.setFinale(1)
    g.setObjective('Run into the moonlight with Richa.')
    g.setDoor('entrance', true)
    const z0 = Math.min(p.z, 1)
    const c = reelState(z0)
    const run = (STOP_Z - z0) / SPEED, tDoor = Math.max(0.05, (DOOR_Z - z0) / SPEED) // when they cross the threshold
    last.z = z0
    c.ghost = last.gz = z0 - 2.9
    rt.ghost.state = 'chasing'
    rt.ghost.pos.set(0, 0, c.ghost)
    for (const w of GHOSTS) if (ready[w]) spiritMind(w).go('cine', 99)
    c.girl = z0 - 6.5
    c.shadow = z0 - 5
    c.widow = z0 - 5.8
    audio.bed('chase', 1, 0.6)
    audio.bed('voices', 0.6, 1)
    audio.prepare('peace')

    const tl = gsap.timeline({ paused: true, onComplete: finish })
    tl.to(c, { z: STOP_Z - 0.9, duration: run - 0.25, ease: 'none' }, 0).to(c, { z: STOP_Z, duration: 0.55, ease: 'power2.out' }, run - 0.25)
    tl.to(c, { side: 1, duration: 0.45, ease: 'power2.out' }, 0).to(c, { hand: 1, duration: 0.3 }, 0.12)
    // she gains on them, almost touches them at the threshold, and is stopped by the door
    const near = Math.max(0.3, tDoor - 0.35)
    tl.to(c, { ghost: DOOR_Z - 1.9, duration: near, ease: 'none' }, 0).to(c, { ghost: DOOR_Z - 0.75, duration: 0.7, ease: 'power2.out' }, near)
    tl.to(c, { shadow: DOOR_Z - 1.5, duration: near + 0.5, ease: 'power1.inOut' }, 0.15)
    tl.to(c, { girl: DOOR_Z - 1.2, duration: near + 0.7, ease: 'power1.inOut' }, 0.1)
    tl.to(c, { widow: DOOR_Z - 1.75, duration: near + 0.7, ease: 'power1.inOut' }, 0.2)
    const at = (t: number, fn: () => void) => tl.call(fn, undefined, Math.max(0.01, t))
    const cut = (t: number, v: gsap.TweenVars) => tl.set(c, v, Math.max(0.001, t))

    // --- 1: in front of them, running backwards. Everything that hunts them is behind their shoulders
    cut(0, { x: 0.45, y: 1.32, d: 3.3, tx: 0, ty: 1.22, td: -0.6, ride: 1, fov: 52, shake: 0.5 })
    tl.to(c, { x: -0.3, d: 2.7, duration: Math.max(0.05, tDoor * (tDoor > 2.6 ? 0.42 : 1) - 0.16), ease: 'none' }, 0.01)
    at(0.25, () => {
      if (loud) audio.scream({ x: 0, y: 1.6, z: c.ghost }, 0.85)
      rt.lightsFlicker = 1.2
    })
    if (tDoor > 2.6) {
      // --- 2: low and close, on the two hands that will not let go
      const a = tDoor * 0.42
      cut(a, { x: 0.12, y: 0.7, d: 1.75, tx: 0, ty: 1.02, td: 0, fov: 42 })
      tl.to(c, { x: -0.1, y: 0.78, d: 1.35, duration: tDoor * 0.22, ease: 'none' }, a + 0.01)
      at(a + 0.1, () => {
        rt.lightsFlicker = 1.2
        audio.play('whisperF', { at: { x: 1.4, y: 1.4, z: c.z - 1 }, vol: 1 })
      })
      // --- 3: from the dark behind the ghosts, toward the open door and the moon
      const b = tDoor * 0.66
      cut(b, { x: 0.5, y: 2.35, d: -8.6, tx: 0, ty: 1.15, td: 2, fov: 50 })
      tl.to(c, { x: 0.15, y: 2.1, d: -7.4, duration: tDoor * 0.34 - 0.16, ease: 'none' }, b + 0.01)
      at(b, () => {
        audio.play('growl', { at: { x: 0, y: 1.5, z: c.ghost }, vol: 1 })
        audio.play('laugh', { at: { x: -1, y: 1.1, z: c.girl }, vol: 1 })
      })
    }
    // --- 4: the garden. They burst out; the doorway behind them fills
    cut(tDoor - 0.12, { x: 1.7, y: 1.15, d: DOOR_Z + 8.6, tx: 0, ty: 1.45, td: DOOR_Z - 0.5, ride: 0, fov: 40, shake: 0.15 })
    tl.to(c, { y: 1.3, fov: 34, duration: 1.7, ease: 'sine.inOut' }, tDoor - 0.1)
    at(tDoor + 0.1, () => bus.emit('lightning'))
    at(tDoor + 0.2, () => audio.yelp(0.5))
    const shut = tDoor + 0.72
    at(shut, () => {
      if (loud) audio.play('scream', { at: { x: 0, y: 1.6, z: 1 }, vol: 1.1, near: 5 })
      rt.slam.entrance = true
      g.setDoor('entrance', false)
    })
    // the leaf lands about 0.2 s later. Fists on the wood, then nothing
    at(shut + 0.3, () => {
      c.shake = calm ? 0 : 0.8
      audio.slam({ x: 0, y: 1.5, z: DOOR_Z }, true)
      audio.bed('chase', 0, 1.6)
      audio.bed('voices', 0, 1)
      audio.bed('amb', 0, 3)
      audio.bed('rain', 0.25, 3)
      for (let i = 0; i < 5; i++) audio.play('knock', { at: { x: 0, y: 1.4, z: DOOR_Z }, vol: 1 - i * 0.16, delay: 0.45 + i * 0.34, rate: 0.7, near: 5 })
    })
    tl.to(c, { shake: 0, duration: 0.4 }, shut + 0.32)
    // --- 5: inside. The four of them in front of a door that will not open again
    cut(shut + 0.78, { x: 0.35, y: 1.75, d: -4.9, tx: 0, ty: 1.3, td: DOOR_Z, fov: 44 })
    tl.to(c, { x: 0, y: 1.9, d: -6.2, duration: 1.5, ease: 'sine.out' }, shut + 0.8)
    at(shut + 1.5, () => (rt.blackout = 1.4))
    const rest = Math.max(run + 0.35, shut + 2.35)
    at(rest - 0.02, () => {
      // whatever is behind that door stays behind it
      rt.ghost.state = 'hidden'
      GHOSTS.forEach((w) => spiritMind(w).fsm.changeTo('off'))
    })
    // --- 6: they stop. Breath, and quiet
    cut(rest, { x: 1.5, y: 1.25, d: STOP_Z + 2.9, tx: 0, ty: 1.08, td: STOP_Z, fov: 40 })
    tl.to(c, { x: 0.9, y: 1.4, d: STOP_Z + 2.5, ty: 1.22, duration: 5.4, ease: 'sine.inOut' }, rest + 0.01)
    tl.to(c, { fear: 0, duration: 3.5, ease: 'sine.out' }, rest)
    tl.to(c, { hand: 0, duration: 0.25 }, run + 0.2)
    at(run + 0.35, () => {
      rt.action = rt.richa.action = 'relief'
      audio.play('breath', { vol: 0.7, echo: 0.1 })
    })
    at(rest + 0.4, () => audio.bed('peace', 0.8, 3.5))
    // they turn to each other
    tl.to(c, { turn: 1, duration: 1.3, ease: 'sine.inOut' }, rest + 3.3)
    at(rest + 4.6, () => (rt.action = rt.richa.action = 'calm'))
    // --- 7: the house, shut, small under the moon; the words
    const end = rest + 5.6
    at(end - 0.6, () => g.setFinale(2))
    cut(end, { x: 1.1, y: 0.95, d: STOP_Z + 3.6, tx: 0.15, ty: 1.75, td: 0, fov: 54 })
    tl.to(c, { y: 1.35, d: STOP_Z + 4.5, duration: 6, ease: 'sine.inOut' }, end + 0.01)
    tl.to({}, { duration: 0.2 }, end + 6)
    if (low) tl.timeScale(0.95)
    reel.current = { tl, c, z0, x0: p.x, rx0: R.pos.x, rz0: R.pos.z - p.z, dur: tl.duration() }
  }

  useEffect(() => {
    rt.cine = false
    rt.link.k = 0
    rt.slam = {}
    rt.blackout = rt.hold = 0
    useGame.getState().setFinale(0)
    const a = bus.on('escape', start), b = bus.on('skip-escape', finish)
    return () => {
      a()
      b()
      reel.current?.tl.kill()
      reel.current = null
      rt.cine = false
      rt.frozen = false
    }
  }, [])

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const g = useGame.getState()
    gauntlet()
    if (!reel.current) {
      // she is on the last stretch with Richa beside her: from here it is filmed
      if (!rt.frozen && g.phase === 'game' && !g.panel && !g.paused && !g.mapOpen && !g.settingsOpen && !g.scare && rt.player.z > -19 && roomAt(rt.player.x, rt.player.z) === 0 && canFilm()) start()
      return
    }
    if (g.paused || g.settingsOpen) return
    const { tl, c, x0, rx0, rz0 } = reel.current
    tl.time(tl.time() + dt * tl.timeScale())
    if (!reel.current) return // that was the last frame
    const p = rt.player, R = rt.richa, k = c.side
    const v = (c.z - last.z) / Math.max(dt, 1e-3)
    last.z = c.z
    rt.speed += (v - rt.speed) * Math.min(1, dt * 12)
    rt.running = v > 2.4
    rt.moving = v > 0.2
    // the visitor on the right, Richa on her left
    p.set(THREE.MathUtils.lerp(x0, -0.33, k), 0, c.z)
    R.pos.set(THREE.MathUtils.lerp(rx0, 0.33, k), 0, c.z + rz0 * (1 - k) - 0.1 * k)
    R.speed = v
    rt.playerYaw = Math.PI + c.turn * 0.75
    R.yaw = -c.turn * 0.75
    R.fear = rt.fear = c.fear
    last.bob += dt * 11
    rt.link.k = c.hand
    rt.link.at.set((p.x + R.pos.x) / 2, 0.93 + Math.sin(last.bob) * 0.03, c.z - 0.06 + Math.sin(last.bob * 0.5) * 0.09)
    if ((last.step += Math.max(0, v) * dt) > rt.stride) {
      last.step = 0
      audio.footstep({ x: p.x, y: 0, z: p.z }, 0.7)
      audio.play('step', { at: { x: R.pos.x, y: 0, z: R.pos.z }, vol: 0.45, delay: 0.09 })
    }
    if (c.z < DOOR_Z || (camera.position.z < DOOR_Z && !rt.blackout)) rt.lightsFlicker = Math.max(rt.lightsFlicker, 0.45)
    // doors they pass bang shut
    for (const d of doors)
      if (d.room >= 1 && d.room <= 7 && g.doors[d.id] && c.z - d.center[1] > 0.6 && c.z < DOOR_Z) {
        rt.slam[d.id] = true
        g.setDoor(d.id, false)
      }
    // the four of them
    rt.ghost.pos.set(Math.sin(c.ghost * 0.9) * 0.18, 0, c.ghost)
    rt.ghost.yaw = 0
    const S = rt.spirits
    S.girl.pos.set(-0.95 + 0.1 * Math.sin(c.girl), 0, c.girl)
    S.shadow.pos.set(0.85, 0, c.shadow)
    S.widow.pos.set(1.05 * Math.sign(c.widow - c.girl || 1) * -0.4 - 0.1, 0, c.widow - 0.2)
    for (const w of GHOSTS) {
      S[w].yaw = 0
      S[w].stand = 1
      S[w].arm = w === 'girl' ? 0 : 1
      S[w].goal = 1
    }
    // the camera
    const at = c.ride ? c.z : 0
    const s = useGame.getState().settings.reducedMotion ? 0 : c.shake
    const t = tl.time()
    camera.position.set(
      THREE.MathUtils.clamp(c.x, at + c.d < DOOR_Z + 0.3 ? -1.8 : -9, at + c.d < DOOR_Z + 0.3 ? 1.8 : 9) + (Math.sin(t * 23) + Math.sin(t * 37)) * 0.009 * s,
      c.y + Math.sin(t * 29) * 0.014 * s,
      at + c.d + Math.sin(t * 19) * 0.008 * s,
    )
    camera.lookAt(c.tx, c.ty, at + c.td)
    const pc = camera as THREE.PerspectiveCamera
    // a tall phone screen needs a wider lens to keep both of them in frame
    pc.fov = pc.aspect < 1 ? Math.min(78, c.fov * 1.55) : c.fov
    pc.updateProjectionMatrix()
    rt.camPos.copy(camera.position)
    camera.getWorldDirection(rt.camDir)
    audio.setListener(camera.position, rt.camDir)
  })
  return null
}
