// Richa: the girl the visitor rescues. She starts chained in the final hall inside a ring of 7 seals.
// Reading a memory in each of rooms 1–7 breaks one seal. With all 7 broken the visitor frees her,
// the hall's exit slams shut, the front door opens, and she follows the visitor back through the
// mansion while the ghost tries to drag her away.
import * as THREE from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { rt, bus } from './runtime'
import { Avatar, useGlbAvailable } from './Avatar'
import { richaWrists } from './Characters'
import { activeBoxes, resolve } from './collision'
import { CORRIDOR_H, doorById, roomAt } from './layout'
import { audio } from './audio'
import { VLight } from './lights'
import { useGame } from '../state/store'

const HOME = { x: 0, z: -44.2 }
const RADIUS = 0.26
const LINKS = 46
const M = new THREE.Matrix4(), Qa = new THREE.Quaternion(), Qb = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1)

/** puts the exit doors back the way a fresh game expects them */
export function resetRescueDoors() {
  const exit = doorById.exit, front = doorById.entrance
  exit.locked = false
  exit.exit = true
  front.locked = true
  front.exit = false
  front.open = 0
}

export function Richa() {
  const glb = useGlbAvailable()
  const body = useRef<THREE.Group>(null!)
  const seal = useRef<THREE.Group>(null!)
  const chains = useRef<THREE.Group>(null!)
  const glow = useRef(2)
  const seals = useGame((s) => s.seals)
  const ai = useRef({
    trail: [] as { x: number; z: number }[],
    ti: 0,
    grabT: 9,
    grabsLeft: 2,
    grabbedFor: 0,
    freeT: -1,
  })
  const runeMats = useMemo(
    () => Array.from({ length: 7 }, () => new THREE.MeshBasicMaterial({ color: '#ff2a3a', transparent: true, opacity: 0.95, toneMapped: false })),
    [],
  )
  const ringMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#b3122a', transparent: true, opacity: 0.85, toneMapped: false, side: THREE.DoubleSide }), [])
  const chainMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3a3a3e', roughness: 0.4, metalness: 0.85 }), [])

  const links = useMemo(() => {
    const g = new THREE.TorusGeometry(0.024, 0.0075, 6, 12)
    g.scale(1, 1.55, 1)
    const m = new THREE.InstancedMesh(g, chainMat, LINKS * 2)
    m.castShadow = true
    m.frustumCulled = false
    return m
  }, [])

  // fresh game: chained in the hall
  useEffect(() => {
    const R = rt.richa
    const g = useGame.getState()
    resetRescueDoors()
    R.pos.set(HOME.x, 0, HOME.z)
    R.yaw = 0
    R.speed = 0
    R.action = 'chained'
    R.state = 'trapped'
    R.fear = 0.6
    if (g.rescue !== 'trapped') g.setRescue('trapped')
    const A = ai.current
    A.trail = []
    A.ti = 0
    A.freeT = -1
    A.grabsLeft = g.settings.intensity === 'low' ? 1 : g.settings.intensity === 'extreme' ? 3 : 2

    const offFree = bus.on('free-richa', () => freeHer())
    const offPull = bus.on('pull-richa', () => pullFree())
    return () => {
      offFree()
      offPull()
    }
  }, [])

  /** where their hands meet: between them, swinging with the steps */
  function hold(k: number, t: number) {
    const a = rt.player, b = rt.richa.pos, L = rt.link
    L.k = k
    const s = Math.min(1, rt.speed / 3)
    L.at.set((a.x + b.x) / 2, 0.92 + Math.sin(t * 11) * 0.03 * s, (a.z + b.z) / 2)
    // the hands trail a little behind the bodies when they run
    L.at.x += Math.sin(rt.playerYaw) * 0.06 * s
    L.at.z += Math.cos(rt.playerYaw) * 0.06 * s
  }

  function freeHer() {
    const R = rt.richa
    if (R.state !== 'trapped') return
    const g = useGame.getState()
    const A = ai.current
    R.state = 'freeing'
    g.setRescue('freed')
    g.setHint(null)
    rt.frozen = true
    rt.keys.clear()
    A.freeT = 0
    // the seals shatter and the chains fall
    audio.screech(0.6)
    audio.slam({ x: R.pos.x, y: 2.5, z: R.pos.z })
    rt.lightsFlicker = 1.6
    rt.shake = 0.7
    R.action = 'wake'
    g.setObjective('Her chains are breaking…')
    setTimeout(() => {
      // the ghost answers: the hall's exit slams shut behind her
      useGame.getState().setDoor('exit', false)
      audio.slam({ x: 0, y: 1.5, z: -50 })
      bus.emit('final-ghost', { x: 0, z: -48.6 })
      audio.wail({ x: 0, y: 1.6, z: -48.6 }, 0.75)
      rt.fear = 1
    }, 1500)
    setTimeout(() => (R.action = 'none'), 2200)
    setTimeout(() => {
      const exit = doorById.exit, front = doorById.entrance
      exit.locked = true
      exit.exit = false
      front.locked = false
      front.exit = true
      front.open = -1.6
      useGame.getState().setDoor('entrance', true)
      audio.creak({ x: 0, y: 1.6, z: 2 }, 0.6, 2.2)
      R.state = 'following'
      R.action = 'none'
      audio.bed('chase', 0.6, 2)
      A.trail = [{ x: R.pos.x, z: R.pos.z }]
      A.ti = 0
      A.grabT = 4 + Math.random() * 2
      rt.frozen = false
      const gg = useGame.getState()
      gg.setObjective('Escape through the front door with Richa. Keep her close.')
      gg.notify('RICHA IS FREE', 'The ghost sealed this hall. The front door just opened — run back through the corridor. Richa will follow you.')
    }, 3000)
  }

  function grab() {
    const R = rt.richa
    const g = useGame.getState()
    const A = ai.current
    R.state = 'grabbed'
    R.action = 'grabbed'
    A.grabbedFor = 0
    A.grabsLeft--
    const away = new THREE.Vector3(R.pos.x - rt.player.x, 0, R.pos.z - rt.player.z).normalize()
    bus.emit('ghost-hold', { x: R.pos.x + away.x * 0.55, z: R.pos.z + away.z * 0.55 })
    rt.lightsFlicker = 1
    rt.fear = 1
    if (g.settings.jumpScares) audio.screech(0.55)
    audio.scream({ x: R.pos.x, y: 1.5, z: R.pos.z }, 0.85)
    g.setObjective('The ghost has Richa! Go back and pull her free.')
    g.notify('SHE HAS RICHA', 'The ghost is dragging her away. Run back to her and pull her free (E, or tap her).')
  }

  function pullFree() {
    const R = rt.richa
    if (R.state !== 'grabbed') return
    const A = ai.current
    R.state = 'following'
    R.action = 'none'
    A.grabT = 14 + Math.random() * 8
    bus.emit('ghost-release')
    audio.wail({ x: rt.ghost.pos.x, y: 1.6, z: rt.ghost.pos.z }, 0.6)
    rt.lightsFlicker = 0.8
    rt.shake = 0.4
    const g = useGame.getState()
    g.setObjective('Escape through the front door with Richa. Keep her close.')
    g.notify('YOU PULLED HER FREE', 'Keep running. The front door is at the start of the corridor.')
    // restart the follow trail from here so she does not walk back to where she was taken
    A.trail = [{ x: R.pos.x, z: R.pos.z }]
    A.ti = 0
  }

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const R = rt.richa
    const A = ai.current
    const g = useGame.getState()
    const p = rt.player
    const reading = !!g.panel || g.paused || g.mapOpen || g.settingsOpen || g.phase !== 'game'
    const t = state.clock.elapsedTime

    // ----- trapped: seals glow, she struggles and looks at you -----
    if (R.state === 'trapped') {
      const toP = Math.atan2(p.x - R.pos.x, p.z - R.pos.z)
      R.yaw += Math.atan2(Math.sin(toP - R.yaw), Math.cos(toP - R.yaw)) * Math.min(1, dt * 0.8) * (roomAt(p.x, p.z) === 8 ? 1 : 0)
      R.fear = 0.6
    }

    // ----- following the visitor along the path they walked -----
    let moved = 0
    if (rt.cine) {
      body.current.position.set(R.pos.x, 0, R.pos.z)
      body.current.rotation.y = R.yaw + Math.PI
      glow.current = 0
      seal.current.visible = links.visible = chains.current.visible = false
      return
    }
    if (R.state === 'following') {
      const last = A.trail[A.trail.length - 1]
      if (!last || Math.hypot(p.x - last.x, p.z - last.z) > 0.35) A.trail.push({ x: p.x, z: p.z })
      if (A.trail.length > 400) {
        A.trail.splice(0, 100)
        A.ti = Math.max(0, A.ti - 100)
      }
      const dP = Math.hypot(p.x - R.pos.x, p.z - R.pos.z)
      // fell far behind (the visitor was knocked out and woke elsewhere): catch up
      if (dP > 14) {
        const k = Math.max(0, A.trail.length - 6)
        R.pos.set(A.trail[k].x, 0, A.trail[k].z)
        A.ti = k
      }
      // close enough: she comes up on the visitor's left, takes her hand, and they run together
      const lx = -Math.cos(rt.playerYaw), lz = Math.sin(rt.playerYaw), fx = -Math.sin(rt.playerYaw), fz = -Math.cos(rt.playerYaw)
      const sx = p.x + lx * 0.64 - fx * 0.1, sz = p.z + lz * 0.64 - fz * 0.1
      const dS = Math.hypot(sx - R.pos.x, sz - R.pos.z)
      const room = roomAt(sx, sz) === roomAt(p.x, p.z) && Math.hypot(...(resolve(sx, sz, RADIUS, activeBoxes()).map((q, i) => q - (i ? sz : sx)) as [number, number])) < 0.12
      const together = dP < 2.9 && room && !reading && rt.action !== 'cower'
      if (together) {
        const step = Math.min(dS, (rt.speed + 0.7 + dS * 1.6) * dt)
        if (dS > 0.02) {
          const [cx, cz] = resolve(R.pos.x + ((sx - R.pos.x) / dS) * step, R.pos.z + ((sz - R.pos.z) / dS) * step, RADIUS, activeBoxes())
          moved = Math.hypot(cx - R.pos.x, cz - R.pos.z)
          R.pos.x = cx
          R.pos.z = cz
        }
        const want = Math.atan2(fx, fz)
        R.yaw += Math.atan2(Math.sin(want - R.yaw), Math.cos(want - R.yaw)) * Math.min(1, dt * 8)
        A.trail = [{ x: p.x, z: p.z }]
        A.ti = 0
      } else if (dP > 1.6 && !reading) {
        while (A.ti < A.trail.length - 1 && Math.hypot(A.trail[A.ti].x - R.pos.x, A.trail[A.ti].z - R.pos.z) < 0.3) A.ti++
        const tgt = A.ti < A.trail.length ? A.trail[A.ti] : { x: p.x, z: p.z }
        const dx = tgt.x - R.pos.x, dz = tgt.z - R.pos.z
        const d = Math.hypot(dx, dz) || 1
        const speed = dP > 3.5 || rt.running ? 4.7 : 2.3
        const step = Math.min(d, speed * dt)
        const [cx, cz] = resolve(R.pos.x + (dx / d) * step, R.pos.z + (dz / d) * step, RADIUS, activeBoxes())
        moved = Math.hypot(cx - R.pos.x, cz - R.pos.z)
        R.pos.x = cx
        R.pos.z = cz
        const want = Math.atan2(dx, dz)
        R.yaw += Math.atan2(Math.sin(want - R.yaw), Math.cos(want - R.yaw)) * Math.min(1, dt * 10)
      } else if (dP <= 1.6) {
        const want = Math.atan2(p.x - R.pos.x, p.z - R.pos.z)
        R.yaw += Math.atan2(Math.sin(want - R.yaw), Math.cos(want - R.yaw)) * Math.min(1, dt * 4)
      }
      R.fear = Math.max(0.5, rt.fear)
      const facing = Math.cos(R.yaw) * -Math.cos(rt.playerYaw) + Math.sin(R.yaw) * -Math.sin(rt.playerYaw)
      hold(together && dS < 0.5 && facing > 0.6 ? 1 : 0, t)

      // the ghost tries to take her back (only in the corridor, never while reading)
      if (!reading && A.grabsLeft > 0 && roomAt(R.pos.x, R.pos.z) === 0 && R.pos.z < -4 && rt.ghost.state !== 'chasing') {
        A.grabT -= dt
        if (A.grabT <= 0) grab()
      }
    }

    if (R.state === 'freeing') {
      // the chains are gone: the visitor steps up to her and takes her hand
      if (A.freeT > 1.9) {
        const ux = Math.sin(R.yaw), uz = Math.cos(R.yaw), k = Math.min(1, dt * 4.5)
        p.x += (R.pos.x + ux * 0.72 - p.x) * k
        p.z += (R.pos.z + uz * 0.72 - p.z) * k
        const face = Math.atan2(p.x - R.pos.x, p.z - R.pos.z)
        rt.playerYaw += Math.atan2(Math.sin(face - rt.playerYaw), Math.cos(face - rt.playerYaw)) * k
        hold(A.freeT > 2.25 ? 1 : 0, t)
      }
    } else if (R.state !== 'following') rt.link.k = 0

    // ----- grabbed: dragged slowly back toward the dark -----
    if (R.state === 'grabbed') {
      A.grabbedFor += dt
      const away = new THREE.Vector3(R.pos.x - p.x, 0, R.pos.z - p.z)
      if (away.lengthSq() < 0.01) away.set(0, 0, -1)
      away.normalize()
      if (!reading) {
        const [cx, cz] = resolve(R.pos.x + away.x * 0.4 * dt, R.pos.z + away.z * 0.4 * dt, RADIUS, activeBoxes())
        moved = Math.hypot(cx - R.pos.x, cz - R.pos.z) * 0.2
        R.pos.x = cx
        R.pos.z = cz
      }
      rt.ghost.pos.set(R.pos.x + away.x * 0.55, 0, R.pos.z + away.z * 0.55)
      const want = Math.atan2(p.x - R.pos.x, p.z - R.pos.z)
      R.yaw += Math.atan2(Math.sin(want - R.yaw), Math.cos(want - R.yaw)) * Math.min(1, dt * 6)
      R.fear = 1
      // she keeps calling for help
      if (Math.floor(A.grabbedFor / 4.5) !== Math.floor((A.grabbedFor - dt) / 4.5)) audio.scream({ x: R.pos.x, y: 1.5, z: R.pos.z }, 0.55)
    }

    R.speed += (moved / Math.max(dt, 1e-4) - R.speed) * Math.min(1, dt * 8)
    body.current.position.set(R.pos.x, 0, R.pos.z)
    body.current.rotation.y = R.yaw + Math.PI

    // ----- seal ring and chains -----
    const freeing = A.freeT >= 0
    if (freeing) A.freeT += dt
    const fade = freeing ? Math.max(0, 1 - A.freeT / 0.8) : 1
    seal.current.visible = fade > 0
    seal.current.rotation.y = t * 0.15
    seal.current.scale.setScalar(1 + (freeing ? A.freeT * 1.5 : 0))
    ringMat.opacity = (0.55 + Math.sin(t * 2.2) * 0.2) * fade
    runeMats.forEach((m, i) => {
      const broken = seals.includes(i + 1)
      m.color.set(broken ? '#3a3f4a' : '#ff2a3a')
      m.opacity = (broken ? 0.35 : 0.8 + Math.sin(t * 3 + i) * 0.15) * fade
    })
    const drop = freeing ? A.freeT * A.freeT * 4.9 : 0
    links.visible = chains.current.visible = !freeing || drop < 4
    if (links.visible && (roomAt(p.x, p.z) === 8 || p.z < -30)) {
      ;(['Left', 'Right'] as const).forEach((sd, k) => {
        const w = richaWrists[sd]
        const top = new THREE.Vector3(HOME.x + (k ? -1 : 1) * 1.25 * Math.cos(R.yaw), CORRIDOR_H, HOME.z - (k ? -1 : 1) * 1.25 * Math.sin(R.yaw))
        const dir = new THREE.Vector3().subVectors(w, top)
        const len = dir.length()
        dir.normalize()
        Qa.setFromUnitVectors(UP, dir)
        const sag = freeing ? 0 : 0.05 + Math.sin(t * 2.1 + k) * 0.012
        for (let i = 0; i < LINKS; i++) {
          const u = i / (LINKS - 1)
          const at = top.clone().addScaledVector(dir, u * len)
          at.y -= Math.sin(u * Math.PI) * sag + drop * (0.4 + u)
          if (at.y < 0.02) at.y = 0.02
          Qb.setFromAxisAngle(UP, (i % 2) * (Math.PI / 2))
          links.setMatrixAt(k * LINKS + i, M.compose(at, Qb.premultiply(Qa), ONE))
        }
        const cuff = chains.current.children[k]
        cuff.position.copy(w)
        cuff.position.y -= drop
        cuff.rotation.set(Math.PI / 2 + 0.5, 0, 0)
      })
      links.instanceMatrix.needsUpdate = true
    }
    glow.current = R.state === 'trapped' ? 2.2 + Math.sin(t * 2.2) * 0.8 : freeing ? Math.max(0, 6 * (1 - A.freeT)) : 0
  })

  return (
    <group>
      <group ref={body}>
        <Avatar glb={glb} />
      </group>
      {/* ring of 7 seals on the floor around her */}
      <group ref={seal} position={[HOME.x, 0.02, HOME.z]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} material={ringMat}>
          <ringGeometry args={[1.25, 1.33, 64]} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} material={ringMat}>
          <ringGeometry args={[0.95, 0.98, 64]} />
        </mesh>
        {runeMats.map((m, i) => {
          const a = (i / 7) * Math.PI * 2
          return (
            <group key={i} position={[Math.sin(a) * 1.14, 0.01, Math.cos(a) * 1.14]} rotation={[-Math.PI / 2, 0, -a]}>
              <mesh material={m}>
                <ringGeometry args={[0.08, 0.13, 3]} />
              </mesh>
              <mesh material={m} rotation={[0, 0, Math.PI]}>
                <ringGeometry args={[0.04, 0.06, 4]} />
              </mesh>
            </group>
          )
        })}
      </group>
      {/* iron links from the ceiling to her wrists; they tighten and shake as she pulls */}
      <primitive object={links} />
      <group ref={chains}>
        {(['Left', 'Right'] as const).map((sd) => (
          <mesh key={sd} name={sd} material={chainMat} castShadow>
            <torusGeometry args={[0.042, 0.013, 8, 18]} />
          </mesh>
        ))}
      </group>
      <VLight pos={[HOME.x, 0.6, HOME.z]} color="#ff2236" intensity={2} distance={6} live={() => glow.current} />
    </group>
  )
}
