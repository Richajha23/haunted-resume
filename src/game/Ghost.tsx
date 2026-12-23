import * as THREE from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { react, rt, bus, type Who } from './runtime'
import { SeekBehavior, Vehicle, Vector3 as YV } from 'yuka'
import { haunt, spiritsBusy } from './Spirits'
import { doors, roomAt, corridor, roomDefs } from './layout'
import { activeBoxes, resolve } from './collision'
import { audio } from './audio'
import { useGame } from '../state/store'
import { softDot } from './textures'
import { Suspense } from 'react'
import { Boundary } from './Avatar'
import { GhostCharacter } from './Characters'

// ------------------------------------------------------------------------------------------
// The antagonist. She is a separate supernatural entity — never Richa.
// States: hidden → watching | stalking | appearing | chasing → disappearing → cooldown → hidden
// She shares the stage with three others (Spirits.tsx). One director decides what happens next: it lets the house go
// quiet, never repeats itself within a few events, never shows two of them at once, and never touches anyone who is reading.
// ------------------------------------------------------------------------------------------

type GState = 'hidden' | 'watching' | 'stalking' | 'appearing' | 'encounter' | 'chasing' | 'disappearing' | 'cooldown' | 'holding' | 'flying' | 'advancing'

function GhostModel({ groupRef, mats }: { groupRef: React.MutableRefObject<THREE.Group>; mats: THREE.Material[] }) {
  // Procedural stand-in styled after the reference: a solid, pale woman in a long, dirty, blood-flecked
  // white gown with long sleeves; long straight black hair hanging over her face; dark hollow eyes.
  const [dress, skin, hair, eyes, blood, mouth] = mats
  const dressGeo = useMemo(() => {
    // floor-length gown: narrow bodice, long skirt pooling on the floor, uneven worn hem
    const pts: THREE.Vector2[] = []
    for (let i = 0; i <= 20; i++) {
      const t = i / 20
      const y = 1.42 - t * 1.44
      const r = t < 0.25 ? 0.13 + t * 0.12 : 0.16 + Math.pow((t - 0.25) / 0.75, 1.6) * 0.26
      pts.push(new THREE.Vector2(r, y))
    }
    const g = new THREE.LatheGeometry(pts, 40)
    const pos = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i)
      const a = Math.atan2(pos.getZ(i), pos.getX(i))
      // vertical folds in the fabric
      const fold = Math.sin(a * 14) * 0.012 * (1 - y / 1.42)
      pos.setX(i, pos.getX(i) * (1 + fold * 4))
      pos.setZ(i, pos.getZ(i) * (1 + fold * 4))
      if (y < 0.06) pos.setY(i, Math.max(0, y + Math.abs(Math.sin(a * 5)) * 0.05))
    }
    g.computeVertexNormals()
    return g
  }, [])
  // blood flecks scattered over the front of the gown (fixed seed so they don't move)
  const flecks = useMemo(() => {
    let sd = 7
    const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647)
    return Array.from({ length: 26 }).map(() => {
      const y = 0.15 + rnd() * 1.2
      const t = (1.42 - y) / 1.44
      const r = (t < 0.25 ? 0.13 + t * 0.12 : 0.16 + Math.pow((t - 0.25) / 0.75, 1.6) * 0.26) + 0.004
      const a = Math.PI + (rnd() - 0.5) * 1.6
      return { x: Math.sin(a) * r, y, z: Math.cos(a) * r, rot: Math.atan2(Math.sin(a), Math.cos(a)), s: 0.008 + rnd() * 0.022 }
    })
  }, [])
  const head = useRef<THREE.Group>(null!)
  const body = useRef<THREE.Group>(null!)
  const hairFront = useRef<THREE.Group>(null!)
  const st = useRef({ tilt: 0.25, target: 0.25, hold: 2 })
  useFrame((s, dt) => {
    const t = s.clock.elapsedTime
    const S = st.current
    const moving = rt.ghost.state === 'chasing' || rt.ghost.state === 'stalking' || rt.ghost.state === 'appearing'
    // long motionless holds, then a sudden head movement
    S.hold -= dt
    if (S.hold <= 0) {
      S.hold = 1.5 + Math.random() * 3.5
      S.target = Math.random() < 0.5 ? (Math.random() - 0.5) * 1.1 : 0.3
    }
    const snap = Math.abs(S.target - S.tilt) > 0.3 ? 0.5 : 0.04
    S.tilt += (S.target - S.tilt) * Math.min(1, snap * dt * 20)
    head.current.rotation.z = S.tilt
    head.current.rotation.x = 0.32
    // stiff, unnatural gait: shoulders rock, body lurches; still otherwise
    body.current.rotation.z = moving ? Math.sin(t * 5.5) * 0.06 : 0
    body.current.rotation.x = moving ? 0.08 + Math.sin(t * 11) * 0.02 : 0.03
    body.current.position.y = moving ? Math.abs(Math.sin(t * 5.5)) * 0.03 : 0
    // hair and gown sway with movement
    hairFront.current.rotation.x = (moving ? 0.12 : 0.02) + Math.sin(t * (moving ? 6 : 0.8)) * (moving ? 0.06 : 0.01)
  })
  return (
    <group ref={groupRef}>
      <group ref={body}>
        <mesh geometry={dressGeo} material={dress} castShadow />
        {flecks.map((f, i) => (
          <mesh key={i} material={blood} position={[f.x, f.y, f.z]} rotation={[0, f.rot, 0]}>
            <circleGeometry args={[f.s, 7]} />
          </mesh>
        ))}
        {/* dried stains running down the skirt */}
        {[-0.07, 0.05].map((x, i) => (
          <mesh key={'s' + i} material={blood} position={[x, 0.95 - i * 0.2, -0.165 - i * 0.03]} rotation={[0.1, 0, 0]}>
            <planeGeometry args={[0.018, 0.34]} />
          </mesh>
        ))}
        {/* long sleeves to the wrists, pale bony hands hanging stiffly */}
        {[-1, 1].map((sd) => (
          <group key={sd} position={[0.17 * sd, 1.36, 0]} rotation={[0.05, 0, 0.07 * sd]}>
            <mesh material={dress} position={[0, -0.32, 0]} castShadow>
              <capsuleGeometry args={[0.045, 0.6, 4, 10]} />
            </mesh>
            <mesh material={skin} position={[0, -0.72, -0.01]} scale={[0.7, 1.4, 0.45]}>
              <sphereGeometry args={[0.042, 10, 8]} />
            </mesh>
            {[-0.022, -0.007, 0.008, 0.022].map((fx, j) => (
              <mesh key={j} material={skin} position={[fx, -0.83, -0.01]} rotation={[0.12, 0, fx * 3]}>
                <cylinderGeometry args={[0.0065, 0.005, 0.13, 5]} />
              </mesh>
            ))}
          </group>
        ))}
        <mesh material={skin} position={[0, 1.48, 0]}>
          <cylinderGeometry args={[0.038, 0.05, 0.16, 10]} />
        </mesh>
        <group ref={head} position={[0, 1.62, 0]}>
          <mesh material={skin} scale={[0.82, 1.18, 0.9]}>
            <sphereGeometry args={[0.1, 18, 16]} />
          </mesh>
          {/* dark, hollow eyes */}
          {[-1, 1].map((sd) => (
            <group key={sd} position={[0.034 * sd, 0.015, -0.082]}>
              <mesh material={mouth} scale={[1.25, 0.8, 0.4]}>
                <sphereGeometry args={[0.024, 10, 8]} />
              </mesh>
              <mesh material={eyes} position={[0, 0, -0.008]}>
                <sphereGeometry args={[0.0055, 6, 6]} />
              </mesh>
            </group>
          ))}
          {/* thin, colourless mouth, cold and expressionless */}
          <mesh material={mouth} position={[0, -0.06, -0.086]} scale={[1, 0.25, 0.3]}>
            <sphereGeometry args={[0.02, 8, 6]} />
          </mesh>
          {/* long, straight, messy black hair: crown, back curtain to the waist, front strands over the face */}
          <mesh material={hair} position={[0, 0.025, 0.008]} scale={[1.06, 1.1, 1.06]}>
            <sphereGeometry args={[0.106, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
          </mesh>
          <mesh material={hair} position={[0, -0.36, 0.07]} scale={[1.35, 1, 0.38]}>
            <capsuleGeometry args={[0.1, 0.7, 4, 12]} />
          </mesh>
          <group ref={hairFront}>
            {[-0.075, -0.045, 0.05, 0.08].map((x, i) => (
              <mesh key={i} material={hair} position={[x, -0.2 - (i % 2) * 0.04, -0.07 + Math.abs(x) * 0.25]} rotation={[0.04, 0, x * 0.6]} scale={[0.5, 1, 0.3]}>
                <capsuleGeometry args={[0.04, 0.46 + (i % 2) * 0.12, 4, 8]} />
              </mesh>
            ))}
            {/* one strand falling across the face */}
            <mesh material={hair} position={[-0.012, -0.05, -0.092]} rotation={[0.08, 0, 0.18]} scale={[0.35, 1, 0.2]}>
              <capsuleGeometry args={[0.03, 0.26, 4, 6]} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  )
}

function insideRoom(d: (typeof doors)[number], depth: number): [number, number] {
  if (Math.abs(d.center[0]) > 1) return [d.center[0] + (d.center[0] < 0 ? -depth : depth), d.center[1]]
  return [d.center[0], d.center[1] - depth]
}

function inCorr(x: number, z: number) {
  return x > corridor.minX + 0.4 && x < corridor.maxX - 0.4 && z > corridor.minZ + 0.5 && z < corridor.maxZ - 0.5
}

const tmpFly = new THREE.Vector3()

export function Ghost() {
  const group = useRef<THREE.Group>(null!)
  const smoke = useRef<THREE.Points>(null!)
  const mats = useMemo(
    () => [
      new THREE.MeshStandardMaterial({ color: '#cbc5b6', emissive: '#3a4046', emissiveIntensity: 0.25, roughness: 0.95, transparent: true, opacity: 0, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: '#d4d6d0', emissive: '#4c5652', emissiveIntensity: 0.3, roughness: 0.8, transparent: true, opacity: 0 }),
      new THREE.MeshStandardMaterial({ color: '#050404', roughness: 0.45, transparent: true, opacity: 0 }),
      new THREE.MeshBasicMaterial({ color: '#9a9e9a', transparent: true, opacity: 0 }),
      new THREE.MeshStandardMaterial({ color: '#4d0a0d', emissive: '#1c0204', roughness: 0.5, transparent: true, opacity: 0, side: THREE.DoubleSide }),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0 }),
      new THREE.SpriteMaterial({ color: '#000', transparent: true, opacity: 0 }),
    ],
    [],
  )
  const smokeMat = useMemo(() => new THREE.PointsMaterial({ map: softDot(), color: '#6d7480', size: 0.9, transparent: true, opacity: 0, depthWrite: false, sizeAttenuation: true }), [])
  const smokeGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const a = new Float32Array(40 * 3)
    for (let i = 0; i < 40; i++) {
      a[i * 3] = (Math.random() - 0.5) * 0.8
      a[i * 3 + 1] = Math.random() * 1.8
      a[i * 3 + 2] = (Math.random() - 0.5) * 0.8
    }
    g.setAttribute('position', new THREE.BufferAttribute(a, 3))
    return g
  }, [])

  // shadow figure that crosses the corridor + shadow under a door + figure outside a window
  const underDoor = useRef<THREE.Mesh>(null!)
  const fx = useRef({ under: 0, underDoor: '', emerge: null as null | { from: [number, number]; to: [number, number] } })
  // the scripted door encounter: a sound behind a closed door -> she is standing inside -> lights die ->
  // she is gone -> Richa looks around -> she is right behind her -> Richa runs -> she follows, then vanishes
  const enc = useRef({ armed: '', done: false, step: 0 })
  const encOpacity = useRef(0)

  const scareT = useRef(0)
  const opNow = useRef(0)
  const hist = useRef<string[]>([])
  // steering for the hunt: she has weight, overshoots, swings back
  const hunter = useMemo(() => {
    const v = new Vehicle(), goal = new YV()
    v.updateOrientation = false
    v.maxForce = 14
    v.steering.add(new SeekBehavior(goal))
    return { v, goal }
  }, [])
  const ai = useRef({
    state: 'hidden' as GState,
    t: 0,
    next: 6,
    duration: 0,
    lookedAt: 0,
    stepAcc: 0,
    chaseCooldown: 40,
    eventCd: {} as Record<string, number>,
    lastChaseEnd: 0,
    caught: false,
    ending: false,
    flyTilt: 0,
    fly: null as null | { pts: THREE.Vector3[]; circle?: { cx: number; cz: number; r: number; a0: number; dir: number } },
    flyY: 0,
    /** she stands with her back to the visitor until she notices her */
    turned: false,
    /** closing in while the lights are out: seconds to the next step, steps left */
    adv: { t: 0, n: 0 },
    /** which way the visitor was looking a moment ago, and when a turn was last answered */
    yaw: 0,
    turnCd: 45,
  })

  useEffect(() => {
    const off1 = bus.on('escape-start', () => {
      ai.current.ending = true
      setState('hidden')
    })
    const off2 = bus.on('final-ghost', (p: { x: number; z: number }) => {
      // the ghost shows herself one last time, behind Richa
      const g = rt.ghost
      g.pos.set(p.x, 0, p.z)
      setState('watching', 3)
    })
    // lets tests (and curious devs) trigger any event: bus.emit('ghost-event', 'chase')
    const off3 = bus.on('ghost-event', (name: string) => (name === 'encounter' ? startEncounter('', true) : run(name, true)))
    const off4 = bus.on('door-opened', (id: string) => startEncounter(id))
    // she seizes Richa during the escape, and lets go when the visitor pulls her free
    const off5 = bus.on('ghost-hold', (p: { x: number; z: number }) => {
      rt.ghost.pos.set(p.x, 0, p.z)
      fx.current.emerge = null
      setState('holding')
    })
    const off6 = bus.on('ghost-release', () => {
      if (ai.current.state !== 'holding') return
      setState('disappearing')
      if (useGame.getState().settings.chases && Math.random() < 0.5) setTimeout(() => {
        const a = ai.current
        if (a.state === 'hidden' || a.state === 'cooldown') setState('chasing', 7)
      }, 2500)
    })
    return () => {
      off1()
      off2()
      off3()
      off4()
      off5()
      off6()
    }
  }, [])

  function setState(s: GState, duration = 0) {
    const a = ai.current
    a.state = s
    a.t = 0
    a.duration = duration
    a.lookedAt = 0
    rt.ghost.state = s
    if (s === 'chasing') useGame.getState().setChase(true)
    if (s !== 'chasing' && useGame.getState().chase) {
      useGame.getState().setChase(false)
      if (rt.richa.state !== 'following' && rt.richa.state !== 'grabbed') audio.bed('chase', 0, 3)
    }
  }

  function canSee(x: number, z: number, cone = 0.75) {
    const dx = x - rt.camPos.x, dz = z - rt.camPos.z
    const d = Math.hypot(dx, dz) || 1
    return (dx / d) * rt.camDir.x + (dz / d) * rt.camDir.z > cone
  }

  function pickEvent() {
    const g = useGame.getState()
    const set = g.settings
    const a = ai.current
    const p = rt.player
    const room = roomAt(p.x, p.z)
    const intensity = set.intensity
    const options: [string, number][] = []
    const ok = (name: string) => (a.eventCd[name] ?? 0) <= 0
    const inCorridor = room === 0
    // the first one is never the same: any of them, or something with no one there at all
    if (!(a as any).firstSeen && inCorridor) {
      ;(a as any).firstSeen = true
      const first = ['watch', 'girl:end', 'girl:cross', 'shadow:cross', 'upstairs', 'laughter'].filter((n) => intensity !== 'low' || !n.startsWith('shadow'))
      const name = first[Math.floor(Math.random() * first.length)]
      if (run(name) !== false) return void (hist.current = [name])
    }
    const add = (name: string, w: number) => {
      // what happened lately does not happen again
      if (ok(name) && !hist.current.includes(name)) options.push([name, w])
    }
    const low = intensity === 'low', far = 1 + g.seals.length * 0.12
    add('watch', 3)
    if (!low && inCorridor) add('stalk', 2)
    if (!low) add('appear', 2)
    if (!low && inCorridor && g.discovered.length >= 1) add('advance', 2.2 * far)
    if (!low && set.jumpScares && g.discovered.length >= 2) add('behind', (intensity === 'extreme' ? 2 : 1) * far)
    if (set.chases && !low && inCorridor && g.discovered.length >= 1 && a.chaseCooldown <= 0 && p.z < -3 && p.z > -36) add('chase', intensity === 'extreme' ? 3 : 1.7)
    add('fly', low ? 2 : 2.4)
    // the others
    add('girl:end', 3)
    add('girl:cross', 2)
    add('girl:door', 2)
    add('girl:mirror', 9)
    add('girl:window', 2)
    add('widow:rock', low ? 2 : 4.5)
    if (!low) {
      add('shadow:follow', 3.4 * far)
      add('shadow:door', 2)
      add('shadow:cross', 1.4)
      add('shadow:window', 2)
      add('widow:mirror', 4)
      add('widow:door', 1.6)
      add('widow:window', 1.4)
      if (set.jumpScares && g.discovered.length >= 1) add('shadow:behind', 1.8 * far)
    }
    // the house itself
    for (const e of ['chandelier', 'portrait', 'footsteps', 'chair', 'wheelchair', 'rocker', 'flicker', 'underDoor', 'whisper', 'lightning', 'laughter', 'crying', 'upstairs', 'chains', 'glass', 'knock', 'wolf', 'clock']) add(e, 0.8)
    if (!low) {
      add('distantScream', 0.9)
      add('doorSlam', 2.2)
      add('lightsOut', 1.5 * far)
      if (inCorridor) add('batsRush', 1.5)
    }
    // some are impossible from where she stands; draw again until one works
    for (let n = 0; n < 7 && options.length; n++) {
      let r = Math.random() * options.reduce((q, o) => q + o[1], 0), i = 0
      while (i < options.length - 1 && (r -= options[i][1]) > 0) i++
      const [name] = options.splice(i, 1)[0]
      if (run(name) === false) continue
      hist.current = [name, ...hist.current].slice(0, 7)
      return
    }
  }

  /** the breath before it happens: everything goes quiet, the torch falters, then the scare, if she is still there */
  function hush(sec: number, then: () => void) {
    audio.silence(sec + 0.25, 3)
    rt.flashFlicker = Math.max(rt.flashFlicker, 0.25)
    ai.current.next = Math.max(ai.current.next, sec + 4)
    setTimeout(() => {
      const g = useGame.getState()
      if (g.phase !== 'game' || g.panel || g.paused || g.mapOpen || g.settingsOpen || rt.frozen || rt.cine || spiritsBusy() || !['hidden', 'cooldown'].includes(ai.current.state)) return
      then()
    }, sec * 1000)
  }
  /** somewhere she cannot see: the middle of a nearby room whose door is shut, else a few metres into the dark */
  function elsewhere(y = 1.2) {
    const p = rt.player, here = roomAt(p.x, p.z)
    const c = roomDefs.filter((d) => d.id !== here && Math.hypot(d.center[0] - p.x, d.center[1] - p.z) < 13)
    const d = c[Math.floor(Math.random() * c.length)]
    return d ? { x: d.center[0], y, z: d.center[1] } : { x: p.x - rt.camDir.x * 7, y, z: p.z - rt.camDir.z * 7 }
  }

  function run(name: string, now = false): boolean | void {
    const a = ai.current
    const g = useGame.getState()
    const p = rt.player
    const gh = rt.ghost
    const cd = (n: string, s: number) => (a.eventCd[n] = s)
    const at = (x: number, z: number, y = 1) => ({ x, y, z })
    const m = name.match(/^(girl|shadow|widow):(\w+)$/)
    if (m) {
      const go = () => haunt(m[1] as Who, m[2])
      if (m[2] === 'behind') {
        // she must be able to be surprised: check the room behind her first
        if (!go()) return false
        audio.silence(2.4, 4)
        setTimeout(() => audio.play('breathGhost', { at: { x: rt.spirits.shadow.pos.x, y: 1.7, z: rt.spirits.shadow.pos.z }, vol: 0.8, near: 1.2 }), 1100)
      } else if (!go()) return false
      cd(name, m[2] === 'follow' || m[2] === 'rock' ? 70 : 50)
      return
    }
    if ((name === 'behind' || name === 'chase') && !now) {
      // usually the house goes quiet first, for no predictable time; sometimes there is no warning at all
      if (Math.random() < 0.35) return run(name, true)
      hush(0.7 + Math.random() * 2.4, () => run(name, true))
      cd(name, 20)
      return
    }
    switch (name) {
      case 'watch': {
        // silhouette at the far end of the hallway, or in the doorway of the room you are in
        const room = roomAt(p.x, p.z)
        if (room === 0) {
          const ahead = rt.camDir.z < 0
          const z = ahead ? Math.max(-37, p.z - 11) : Math.min(1.2, p.z + 11)
          if (Math.abs(z - p.z) < 5) return false
          gh.pos.set(THREE.MathUtils.clamp(p.x * 0.3, -1.2, 1.2), 0, z)
        } else {
          const d = doors.find((d) => d.room === room)!
          if ((rt.doorAngle[d.id] ?? 0) < 0.5) return false
          gh.pos.set(d.center[0] > 0 ? 0.9 : d.center[0] < 0 ? -0.9 : 0, 0, d.center[1] + (d.id === 'd8' ? 1.2 : 0))
        }
        a.turned = Math.random() < 0.4
        if (Math.random() < 0.6) audio.whisper(at(gh.pos.x, gh.pos.z, 1.6), 0.35)
        setState('watching', 5 + Math.random() * 6)
        setTimeout(() => ai.current.state === 'watching' && !ai.current.turned && canSee(gh.pos.x, gh.pos.z, 0.8) && react('startle', 900), 900)
        if (!a.turned && Math.random() < 0.6) audio.wail(at(gh.pos.x, gh.pos.z, 1.6), 0.45)
        cd('watch', 22)
        break
      }
      case 'advance': {
        // the lights fail. Each time they come back she is closer
        const dz = rt.camDir.z < 0 ? -1 : 1, z = p.z + dz * (9.5 + Math.random() * 2)
        if (roomAt(p.x, p.z) !== 0 || z < -37.5 || z > 1.4) return false
        gh.pos.set((Math.random() - 0.5) * 1.2, 0, z)
        a.turned = false
        a.adv = { t: 1.4 + Math.random(), n: 2 + Math.floor(Math.random() * 3) }
        audio.silence(3, 5)
        audio.play('spark', { at: at(gh.pos.x, z, 2.4), vol: 0.9 })
        rt.blackout = Math.max(rt.blackout, 0.35)
        setState('advancing', 12)
        cd('advance', 95)
        break
      }
      case 'fly': {
        const room = roomAt(p.x, p.z)
        const fwd = new THREE.Vector3(rt.camDir.x, 0, rt.camDir.z).normalize()
        if (room === 0) {
          // swoops in from the dark ahead, weaves from wall to wall over the hallway and passes by
          const dirZ = fwd.z <= 0 ? -1 : 1
          const zc = (z: number) => THREE.MathUtils.clamp(z, -37.5, 1.5)
          const side = Math.random() < 0.5 ? -1 : 1
          a.fly = {
            pts: [
              new THREE.Vector3(1.4 * side, 2.7, zc(p.z + dirZ * 11)),
              new THREE.Vector3(-1.5 * side, 1.5, zc(p.z + dirZ * 6)),
              new THREE.Vector3(1.5 * side, 2.4, zc(p.z + dirZ * 2.2)),
              new THREE.Vector3(-1.2 * side, 2.6, zc(p.z - dirZ * 4)),
              new THREE.Vector3(0.6 * side, 3.2, zc(p.z - dirZ * 10)),
            ],
          }
        } else {
          // circles high around the room, close under the ceiling
          const R = roomDefs.find((r) => r.id === room)!
          const w = R.rect.maxX - R.rect.minX, h = R.rect.maxZ - R.rect.minZ
          a.fly = { pts: [], circle: { cx: R.center[0], cz: R.center[1], r: Math.min(w, h) * 0.32, a0: Math.random() * 6.28, dir: Math.random() < 0.5 ? -1 : 1 } }
        }
        audio.whoosh(at(p.x + fwd.x * 6, p.z + fwd.z * 6, 2), 0.45, 1.6)
        setTimeout(() => audio.wail(at(gh.pos.x, gh.pos.z, 2), 0.4), 600)
        rt.lightsFlicker = Math.max(rt.lightsFlicker, 0.5)
        setState('flying', room === 0 ? 5.5 : 7)
        cd('fly', 16)
        break
      }
      case 'stalk': {
        const back = new THREE.Vector3(-rt.camDir.x, 0, -rt.camDir.z).normalize().multiplyScalar(7)
        const x = THREE.MathUtils.clamp(p.x + back.x, -1.4, 1.4), z = THREE.MathUtils.clamp(p.z + back.z, -37, 1.5)
        if (!inCorr(x, z)) return false
        gh.pos.set(x, 0, z)
        setState('stalking', 9)
        cd('stalk', 60)
        break
      }
      case 'appear': {
        // behind a half-open door that isn't the room you're in
        const room = roomAt(p.x, p.z)
        const cands = doors.filter((d) => !d.locked && !d.exit && d.room !== room && (rt.doorAngle[d.id] ?? 0) > 0.5 && Math.hypot(d.center[0] - p.x, d.center[1] - p.z) < 12)
        if (!cands.length) {
          return false
        } else {
          // she slowly emerges out of the dark room toward the open doorway
          const d = cands[Math.floor(Math.random() * cands.length)]
          const from = insideRoom(d, 3.0), to = insideRoom(d, 0.8)
          fx.current.emerge = { from, to }
          gh.pos.set(from[0], 0, from[1])
        }
        setState('appearing', 4.5)
        if (g.settings.jumpScares && g.settings.intensity === 'extreme') audio.sting(0.5)
        else audio.whisper(at(gh.pos.x, gh.pos.z, 1.6), 0.5)
        audio.wail(at(gh.pos.x, gh.pos.z, 1.6), 0.5)
        cd('appear', 35)
        break
      }
      case 'behind': {
        // suddenly right behind her
        const back = new THREE.Vector3(-rt.camDir.x, 0, -rt.camDir.z).normalize().multiplyScalar(1.5)
        const x = p.x + back.x, z = p.z + back.z
        if (roomAt(x, z) !== roomAt(p.x, p.z)) return false
        gh.pos.set(x, 0, z)
        fx.current.emerge = null
        setState('appearing', 1.4)
        rt.lightsFlicker = 0.8
        if (g.settings.jumpScares) audio.screech(0.6)
        audio.whisper(at(x, z, 1.6), 0.6)
        setTimeout(() => audio.scream(undefined, 0.6), 650)
        react('lookback', 700)
        setTimeout(() => react('fear', 900), 700)
        cd('behind', 120)
        break
      }
      case 'chase': {
        setState('chasing', 16)
        audio.bed('chase', 0.5, 1.2)
        rt.lightsFlicker = 1
        audio.sting(0.35)
        audio.wail(at(gh.pos.x, gh.pos.z, 1.6), 0.7)
        setTimeout(() => audio.scream(undefined, 0.55), 300)
        a.chaseCooldown = g.settings.intensity === 'extreme' ? 45 : 80
        cd('chase', a.chaseCooldown)
        g.notify('RUN', 'Hold SHIFT and get inside any room.')
        break
      }
      case 'doorSlam': {
        // only ever a room she is not in, so a door never traps her; Richa's way out stays clear too
        const open = doors.filter((d) => g.doors[d.id] && !d.exit && !d.locked && roomAt(p.x, p.z) !== d.room && (rt.doorAngle[d.id] ?? 0) > 0.9 && Math.hypot(d.center[0] - p.x, d.center[1] - p.z) > 2.4 && Math.hypot(d.center[0] - p.x, d.center[1] - p.z) < 15)
        if (!open.length || rt.richa.state === 'following' || rt.richa.state === 'grabbed') return false
        const d = open[Math.floor(Math.random() * open.length)]
        hush(0.9, () => {
          if (roomAt(rt.player.x, rt.player.z) === d.room || Math.hypot(d.center[0] - rt.player.x, d.center[1] - rt.player.z) < 1.8) return
          rt.slam[d.id] = true
          useGame.getState().setDoor(d.id, false)
        })
        cd('doorSlam', 45)
        break
      }
      case 'lightsOut': {
        audio.play('spark', { at: at(p.x, p.z - 2, 2.4), vol: 0.9 })
        audio.silence(2.6, 4)
        rt.blackout = 3.4
        setTimeout(() => {
          const f = Math.random() < 0.5 ? 1 : -1
          for (let i = 0; i < 4; i++) setTimeout(() => audio.footstep(at(rt.player.x + rt.camDir.x * f * (4.5 - i), rt.player.z + rt.camDir.z * f * (4.5 - i), 0), 0.6, true), i * 430)
        }, 900)
        setTimeout(() => react('startle', 900), 300)
        cd('lightsOut', 80)
        break
      }
      case 'batsRush':
        if (roomAt(p.x, p.z) !== 0) return false
        bus.emit('bats-rush')
        cd('batsRush', 90)
        break
      case 'laughter':
        audio.play('laugh', { at: elsewhere(1.1), vol: 1.1, near: 3, echo: 1.6 })
        setTimeout(() => react('listen', 2400), 700)
        cd('laughter', 50)
        break
      case 'crying': {
        const c = elsewhere(1)
        audio.play('cry', { at: c, vol: 1.1, near: 3, echo: 1.6 })
        audio.play('cry', { at: c, vol: 0.9, near: 3, echo: 1.6, delay: 4.2 })
        setTimeout(() => react('listen', 2600), 900)
        cd('crying', 55)
        break
      }
      case 'upstairs': {
        // someone walks across the floor above
        const dir = Math.random() < 0.5 ? 1 : -1, x0 = p.x - dir * 3
        for (let i = 0; i < 7; i++) audio.play('stepGhost', { at: at(x0 + dir * i * 0.9, p.z - 1.5, 5), vol: 1.1, near: 3, delay: i * 0.62, rate: 0.8, far: true })
        audio.play('creak', { at: at(x0 + dir * 5, p.z - 1.5, 4.6), vol: 0.9, delay: 3.4 })
        setTimeout(() => react('listen', 2600), 1200)
        cd('upstairs', 55)
        break
      }
      case 'chains': {
        // it comes from where Richa is held
        audio.play('chain', { at: { x: 0, y: 2.5, z: Math.min(p.z - 6, -40) }, vol: 1.2, near: 6, echo: 2 })
        audio.play('chain', { at: { x: 0, y: 2.5, z: Math.min(p.z - 6, -40) }, vol: 1, near: 6, echo: 2, delay: 2.4 })
        cd('chains', 50)
        break
      }
      case 'glass':
        audio.play('glass', { at: elsewhere(1), vol: 1, near: 3.5, echo: 1.4 })
        react('startle', 800)
        cd('glass', 80)
        break
      case 'knock': {
        const c = doors.filter((d) => !g.doors[d.id] && !d.exit && d.id !== 'entrance' && Math.hypot(d.center[0] - p.x, d.center[1] - p.z) < 7)[0]
        if (!c) return false
        for (let i = 0; i < 3; i++) audio.play('knock', { at: at(c.center[0], c.center[1], 1.3), vol: 0.8, delay: i * 0.5, rate: 0.75 })
        setTimeout(() => react('listen', 2400), 700)
        cd('knock', 60)
        break
      }
      case 'wolf':
        audio.play('wolf', { at: at(p.x + 14, p.z, 1), vol: 0.9, near: 9, far: true })
        cd('wolf', 120)
        break
      case 'clock':
        if (roomAt(p.x, p.z) !== 0) return false
        audio.play('clock', { at: at(-1.55, -16.3, 1.6), vol: 0.8, near: 4, echo: 1.4 })
        cd('clock', 120)
        break
      case 'wheelchair':
        if (Math.abs(p.z + 25.6) > 9 || roomAt(p.x, p.z) !== 0) return false
        bus.emit('wheelchair')
        cd('wheelchair', 80)
        break
      case 'rocker': {
        // the chair moves; nobody is in it
        const here = roomAt(p.x, p.z), id = here === 1 ? 'bedroom' : here === 0 && Math.abs(p.z + 18.4) < 9 ? 'hall' : null
        if (!id) return false
        rt.rock[id].amp = 1.4
        const c = id === 'hall' ? at(1.3, -18.4, 0.3) : at(-7.9, -8.6, 0.3)
        for (let i = 0; i < 4; i++) audio.play('rock', { at: c, vol: 0.8 - i * 0.15, delay: 0.2 + i * 1.95 })
        cd('rocker', 60)
        break
      }
      case 'chandelier':
        bus.emit('chandelier')
        cd('chandelier', 60)
        break
      case 'portrait':
        if (Math.abs(p.z + 18) >= 7 || roomAt(p.x, p.z) !== 0) return false
        bus.emit('portrait')
        cd('portrait', 60)
        break
      case 'footsteps': {
        const back = new THREE.Vector3(-rt.camDir.x, 0, -rt.camDir.z).normalize()
        for (let i = 0; i < 5; i++) {
          setTimeout(() => audio.footstep(at(rt.player.x + back.x * (5 - i * 0.6), rt.player.z + back.z * (5 - i * 0.6), 0), 0.6, true), i * 520)
        }
        setTimeout(() => react('listen', 2600), 900)
        cd('footsteps', 35)
        break
      }
      case 'chair':
        if (Math.abs(p.z + 10) >= 9 || roomAt(p.x, p.z) !== 0) return false
        bus.emit('chair')
        cd('chair', 70)
        break
      case 'flicker':
        rt.flashFlicker = 1.2
        rt.lightsFlicker = 0.6
        cd('flicker', 30)
        break
      case 'underDoor': {
        const closed = doors.filter((d) => !g.doors[d.id] && !d.locked && !d.exit && Math.hypot(d.center[0] - p.x, d.center[1] - p.z) < 8)
        if (!closed.length) return false
        const d = closed[Math.floor(Math.random() * closed.length)]
        fx.current.under = 2.4
        fx.current.underDoor = d.id
        audio.footstep(at(d.center[0], d.center[1], 0), 0.4, true)
        setTimeout(() => react('listen', 2400), 500)
        cd('underDoor', 50)
        break
      }
      case 'distantScream': {
        // a girl screaming somewhere else in the house
        const ang = Math.random() * Math.PI * 2
        audio.scream(at(p.x + Math.cos(ang) * 14, p.z + Math.sin(ang) * 14, 1.6), 0.6, true)
        rt.lightsFlicker = 0.5
        setTimeout(() => react('listen', 2600), 900)
        cd('distantScream', 70)
        break
      }
      case 'whisper': {
        const ang = Math.random() * Math.PI * 2
        audio.whisper(at(p.x + Math.cos(ang) * 3, p.z + Math.sin(ang) * 3, 1.6), 0.45)
        setTimeout(() => react('listen', 2400), 400)
        cd('whisper', 25)
        break
      }
      case 'lightning':
        bus.emit('lightning')
        cd('lightning', 40)
        break
      case 'mirror':
        bus.emit('mirror')
        cd('mirror', 60)
        break
    }
  }

  function startEncounter(id: string, force = false) {
    const E = enc.current
    const a = ai.current
    const g = useGame.getState()
    if (!force && (E.done || E.armed !== id || g.settings.intensity === 'low')) return
    if (a.state !== 'hidden' && a.state !== 'cooldown' && !force) return
    const p = rt.player
    const d = force ? doors.filter((x) => !x.locked && !x.exit).sort((m, n) => Math.hypot(m.center[0] - p.x, m.center[1] - p.z) - Math.hypot(n.center[0] - p.x, n.center[1] - p.z))[0] : doors.find((x) => x.id === id)!
    const [x, z] = insideRoom(d, 2.2)
    rt.ghost.pos.set(x, 0, z)
    E.done = true
    E.armed = ''
    E.step = 0
    encOpacity.current = 1
    setState('encounter', 6)
  }

  function encounterTick(dt: number) {
    const a = ai.current
    const E = enc.current
    const g = useGame.getState()
    const set = g.settings
    const p = rt.player
    const t = a.t
    const once = (n: number) => E.step < n && (E.step = n)
    if (t > 0.35 && once(1)) {
      // she is standing silently in the room
      react('fear', 900)
      if (set.jumpScares) audio.sting(0.35)
      audio.wail({ x: rt.ghost.pos.x, y: 1.6, z: rt.ghost.pos.z }, 0.55)
    }
    if (t > 1.9 && once(2)) {
      // the lights die and she is gone
      rt.lightsFlicker = 1.4
      rt.flashFlicker = 1.4
      encOpacity.current = 0
      audio.whisper({ x: rt.ghost.pos.x, y: 1.6, z: rt.ghost.pos.z }, 0.5)
    }
    if (t > 2.7 && once(3)) react('listen', 1800)
    if (t > 4.5 && once(4)) {
      // ...and right behind her
      const back = new THREE.Vector3(-rt.camDir.x, 0, -rt.camDir.z).normalize().multiplyScalar(1.6)
      rt.ghost.pos.set(THREE.MathUtils.clamp(p.x + back.x, -1.5, 1.5), 0, p.z + back.z)
      encOpacity.current = 1
      rt.lightsFlicker = 0.8
      if (set.jumpScares) audio.screech(0.7)
      setTimeout(() => audio.scream(undefined, 0.75), 550)
      react('lookback', 600)
      setTimeout(() => react('fear', 700), 600)
    }
    if (t > 5.6 && once(5)) {
      if (set.chases && set.intensity !== 'low') {
        // she follows briefly, then vanishes into the dark
        setState('chasing', 2.2 + 4.5)
        a.t = 2.2
        audio.sting(0.3)
      } else setState('disappearing')
    }
  }

  function caught() {
    const g = useGame.getState()
    ai.current.caught = true
    rt.action = 'fear'
    rt.frozen = true
    rt.shake = 1
    if (g.settings.jumpScares) audio.screech(0.9)
    audio.scream(undefined, 0.85)
    g.setScare(g.settings.jumpScares ? 'jump' : 'soft')
    setTimeout(() => {
      rt.teleport = { ...rt.checkpoint }
      rt.action = 'none'
      rt.frozen = false
      ai.current.caught = false
      useGame.getState().setScare(null)
      useGame.getState().notify('YOU CAME TO', 'She knocked you out. Your progress is safe, and Richa is still waiting for you.')
    }, 1900)
    setState('disappearing')
  }

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const a = ai.current
    const g = useGame.getState()
    const set = g.settings
    const gh = rt.ghost
    const p = rt.player
    const reading = !!g.panel || g.paused || g.mapOpen || g.settingsOpen || g.phase !== 'game'

    // timers
    for (const k in a.eventCd) a.eventCd[k] -= reading ? 0 : dt
    a.chaseCooldown -= reading ? 0 : dt
    a.t += dt

    // ghost never attacks while you are reading resume content
    if (reading && a.state !== 'hidden' && a.state !== 'cooldown' && a.state !== 'disappearing' && a.state !== 'holding' && !a.ending) {
      setState('disappearing')
    }

    if (rt.cine) {
      // Escape.tsx places her; here she is only drawn
      a.state = 'hidden'
      a.t = 0
    }
    const toP = new THREE.Vector3(p.x - gh.pos.x, 0, p.z - gh.pos.z)
    const dist = toP.length()
    gh.dist = dist
    let targetOpacity = 0

    switch (a.state) {
      case 'hidden': {
        const E = enc.current
        if (!E.done && !reading && set.intensity !== 'low' && g.discovered.length >= 1 && roomAt(p.x, p.z) === 0) {
          const near = doors.find((d) => !d.locked && !d.exit && d.id !== 'd8' && !g.doors[d.id] && !g.discovered.includes(d.room) && Math.hypot(d.center[0] - p.x, d.center[1] - p.z) < 2.6)
          if (near && E.armed !== near.id) {
            // a mysterious sound from behind the wooden door
            E.armed = near.id
            const [x, z] = insideRoom(near, 1.2)
            audio.scrape({ x, y: 1, z })
            setTimeout(() => audio.footstep({ x, y: 0, z }, 0.5, true), 700)
            setTimeout(() => react('listen', 2200), 300)
            a.next = Math.max(a.next, 12)
          }
        }
        // whoever spins round to check behind her will, once in a while, be right to
        const swing = Math.atan2(Math.sin(rt.camYaw - a.yaw), Math.cos(rt.camYaw - a.yaw))
        a.yaw += swing * Math.min(1, dt * 2.2)
        if (!reading) a.turnCd -= dt
        if (Math.abs(swing) > 1.5 && a.turnCd < 0 && !reading && !rt.frozen && !a.ending && !spiritsBusy() && set.intensity !== 'low' && g.discovered.length >= 1 && roomAt(p.x, p.z) === 0 && rt.richa.state === 'trapped') {
          a.turnCd = Math.random() < 0.4 ? 90 : 18
          // where the turn is about to end, which is where she just came from
          const z = p.z - Math.sign(-Math.cos(a.yaw) || 1) * (3.9 + Math.random())
          if (a.turnCd > 50 && z > -37.5 && z < 1.4) {
            gh.pos.set(THREE.MathUtils.clamp(p.x * 0.5, -1, 1), 0, z)
            a.turned = false
            opNow.current = 1
            setState('watching', 1.1)
            react('startle', 1100)
            audio.play('low', { vol: 0.9 })
            audio.gasp(0.8)
            rt.flashFlicker = Math.max(rt.flashFlicker, 0.35)
            a.next = Math.max(a.next, 9)
            break
          }
        }
        if (!reading && !rt.frozen && !a.ending && !spiritsBusy()) {
          const pace = set.intensity === 'extreme' ? 1.7 : set.intensity === 'low' ? 0.55 : 1
          a.next -= dt * pace
          if (a.next <= 0) {
            // no rhythm to learn: now and then two in a row, mostly a while, sometimes so long that she lets her guard down
            const r = Math.random()
            a.next = r < 0.2 ? 2.5 + Math.random() * 3.5 : r < 0.76 ? 8 + Math.random() * 10 : 20 + Math.random() * 13
            // and sometimes the house draws breath, and nothing comes. Or it comes when she has stopped waiting for it
            if (set.intensity !== 'low' && g.discovered.length >= 1 && Math.random() < 0.16) {
              audio.silence(1.6 + Math.random() * 1.6, 5)
              rt.flashFlicker = Math.max(rt.flashFlicker, 0.5)
              if (Math.random() < 0.5) rt.lightsFlicker = Math.max(rt.lightsFlicker, 0.7)
              a.next = Math.random() < 0.5 ? 4 + Math.random() * 3 : 11 + Math.random() * 6
            } else pickEvent()
          }
        }
        break
      }
      case 'holding': {
        // Richa.tsx moves her along with Richa; she only has to face her
        targetOpacity = 1
        const R = rt.richa.pos
        gh.yaw = Math.atan2(R.x - gh.pos.x, R.z - gh.pos.z)
        break
      }
      case 'flying': {
        targetOpacity = a.t < 0.4 ? a.t / 0.4 : a.t > a.duration - 0.6 ? Math.max(0, (a.duration - a.t) / 0.6) : 1
        const F = a.fly
        const k = Math.min(1, a.t / Math.max(0.1, a.duration))
        const prev = tmpFly.copy(gh.pos)
        const prevY = a.flyY
        if (F?.circle) {
          const C = F.circle
          const ang = C.a0 + C.dir * k * Math.PI * 2.4
          const rr = C.r * (0.75 + 0.25 * Math.sin(k * 9))
          gh.pos.set(C.cx + Math.cos(ang) * rr, 0, C.cz + Math.sin(ang) * rr)
          a.flyY = 1.7 + Math.sin(k * 14) * 0.35
        } else if (F) {
          // smooth curve through the swoop points
          const n = F.pts.length - 1
          const f = k * n
          const i = Math.min(n - 1, Math.floor(f))
          const u = f - i
          const p0 = F.pts[Math.max(0, i - 1)], p1 = F.pts[i], p2 = F.pts[i + 1], p3 = F.pts[Math.min(n, i + 2)]
          const cr = (a0: number, a1: number, a2: number, a3: number) =>
            0.5 * (2 * a1 + (-a0 + a2) * u + (2 * a0 - 5 * a1 + 4 * a2 - a3) * u * u + (-a0 + 3 * a1 - 3 * a2 + a3) * u * u * u)
          gh.pos.set(cr(p0.x, p1.x, p2.x, p3.x), 0, cr(p0.z, p1.z, p2.z, p3.z))
          a.flyY = cr(p0.y, p1.y, p2.y, p3.y) - 1
          // never pass straight through the visitor
          const dx = gh.pos.x - p.x, dz = gh.pos.z - p.z, dd = Math.hypot(dx, dz)
          if (dd < 1.1 && a.flyY < 1.4) a.flyY = 1.4
        }
        const vx = gh.pos.x - prev.x, vz = gh.pos.z - prev.z
        if (Math.hypot(vx, vz) > 1e-4) gh.yaw = Math.atan2(vx, vz)
        a.flyTilt = THREE.MathUtils.clamp((a.flyY - prevY) / Math.max(dt, 1e-3) * -0.08, -0.4, 0.4) + 0.35
        if (a.t > a.duration) {
          a.fly = null
          a.flyY = 0
          setState('hidden')
          a.next = Math.max(a.next, 4)
        }
        break
      }
      case 'watching': {
        targetOpacity = 1
        const face = Math.atan2(toP.x, toP.z), seen = canSee(gh.pos.x, gh.pos.z, 0.9)
        if (seen) a.lookedAt += dt
        if (a.turned) {
          gh.yaw = face + Math.PI
          // she stands with her back turned, and lets the visitor look, or come closer. Then she is facing her
          if (a.lookedAt > 1.8 || (dist < 6 && seen)) {
            a.turned = false
            a.lookedAt = 2.6
            react('startle', 1000)
            audio.gasp(0.6)
            audio.play('low', { vol: 0.8 })
            rt.lightsFlicker = Math.max(rt.lightsFlicker, 0.9)
          }
        } else gh.yaw += Math.atan2(Math.sin(face - gh.yaw), Math.cos(face - gh.yaw)) * Math.min(1, dt * 16)
        if (a.t > a.duration || dist < 3.2 || a.lookedAt > 4.5) setState('disappearing')
        break
      }
      case 'advancing': {
        gh.yaw = Math.atan2(toP.x, toP.z)
        const dark = rt.blackout > 0.12
        targetOpacity = 1
        if ((a.adv.t -= dt) < 0) {
          // sometimes the dark comes and she has not moved, which is worse
          a.adv.t = 0.75 + Math.random() * 1.5
          rt.blackout = 0.42
          rt.flashFlicker = Math.max(rt.flashFlicker, 0.42)
          audio.play('spark', { at: { x: gh.pos.x, y: 2.4, z: gh.pos.z }, vol: 0.7 })
          if (Math.random() < 0.82) {
            a.adv.n--
            const step = Math.min(dist - 1.5, 2.3 + Math.random() * 1.2)
            if (step > 0) gh.pos.addScaledVector(toP.clone().normalize(), step)
            audio.footstep({ x: gh.pos.x, y: 0, z: gh.pos.z }, 0.8, true)
          }
          if (a.adv.n <= 0 || dist < 3.4) {
            // the last time the lights come back there is nobody in the corridor
            opNow.current = 0
            rt.blackout = 1.1
            rt.flashFlicker = 1.1
            const end = Math.random(), bx = p.x - rt.camDir.x * 0.8, bz = p.z - rt.camDir.z * 0.8
            if (end < 0.45) setTimeout(() => audio.play('breathGhost', { at: { x: bx, y: 1.6, z: bz }, vol: 1, near: 1.2 }), 700)
            else if (end < 0.75 && set.jumpScares) setTimeout(() => (audio.scream({ x: bx, y: 1.6, z: bz }, 0.7), react('fear', 900)), 900)
            setState('hidden')
            a.next = Math.max(a.next, 7)
            break
          }
        }
        if (a.t > 0.8 && !dark && dist < 7) react('startle', 700)
        // out of the corridor, or turning her back on it, breaks it
        if (roomAt(p.x, p.z) !== 0 || dist > 15 || a.t > a.duration) setState('disappearing')
        break
      }
      case 'stalking': {
        targetOpacity = 1
        gh.yaw = Math.atan2(toP.x, toP.z)
        // stands perfectly still, then lurches forward in short bursts
        const burst = a.t % 1.8 > 1.25
        if (dist > 5.5 && burst) {
          const step = Math.min(dist - 5.5, 4.2 * dt)
          gh.pos.addScaledVector(toP.normalize(), step)
          a.stepAcc += step
          if (a.stepAcc > 0.8) {
            a.stepAcc = 0
            audio.footstep({ x: gh.pos.x, y: 0, z: gh.pos.z }, 0.5, true)
          }
        }
        // she vanishes the moment you turn around
        if (canSee(gh.pos.x, gh.pos.z, 0.82) && a.t > 1) {
          audio.whisper({ x: gh.pos.x, y: 1.6, z: gh.pos.z }, 0.5)
          setState('disappearing')
        }
        if (a.t > a.duration) setState('disappearing')
        break
      }
      case 'appearing': {
        targetOpacity = 1
        gh.yaw = Math.atan2(toP.x, toP.z)
        // slowly emerging out of a dark room toward the doorway
        if (fx.current.emerge) {
          const e = fx.current.emerge
          const k = Math.min(1, a.t / a.duration)
          gh.pos.set(e.from[0] + (e.to[0] - e.from[0]) * k, 0, e.from[1] + (e.to[1] - e.from[1]) * k)
        }
        if (a.t > a.duration) {
          fx.current.emerge = null
          setState('disappearing')
        }
        break
      }
      case 'encounter': {
        encounterTick(dt)
        targetOpacity = encOpacity.current
        gh.yaw = Math.atan2(toP.x, toP.z)
        break
      }
      case 'chasing': {
        const t = a.t
        // 1) lights flicker, heartbeat climbs, footsteps behind
        if (t < 2.2) {
          rt.lightsFlicker = 1
          if (Math.floor(t * 2.5) !== Math.floor((t - dt) * 2.5)) {
            const back = new THREE.Vector3(-rt.camDir.x, 0, -rt.camDir.z).normalize()
            audio.footstep({ x: p.x + back.x * 6, y: 0, z: p.z + back.z * 6 }, 0.8, true)
          }
          if (t + dt >= 2.2) {
            // 2) she emerges from the darkness behind Richa
            const back = new THREE.Vector3(-rt.camDir.x, 0, -rt.camDir.z).normalize()
            let z = THREE.MathUtils.clamp(p.z + back.z * 9, -37, 1.4)
            if (Math.abs(z - p.z) < 5) z = p.z + (p.z < -18 ? -8 : 8)
            gh.pos.set(0, 0, THREE.MathUtils.clamp(z, -37, 1.4))
            hunter.v.velocity.set(0, 0, 0)
            rt.action = 'lookback'
            setTimeout(() => rt.action === 'lookback' && (rt.action = 'none'), 900)
            if (set.jumpScares) audio.sting(0.45)
          }
          break
        }
        targetOpacity = 1
        gh.yaw = Math.atan2(toP.x, toP.z)
        const speed = set.intensity === 'extreme' ? 3.9 : 3.4
        hunter.goal.set(p.x, 0, p.z)
        hunter.v.maxSpeed = speed
        hunter.v.position.set(gh.pos.x, 0, gh.pos.z)
        hunter.v.update(dt)
        const [hx, hz] = resolve(hunter.v.position.x, hunter.v.position.z, 0.2, activeBoxes())
        gh.pos.set(hx, 0, hz)
        a.stepAcc += speed * dt
        if (a.stepAcc > 1.1) {
          a.stepAcc = 0
          audio.footstep({ x: gh.pos.x, y: 0, z: gh.pos.z }, 0.9, true)
        }
        rt.lightsFlicker = Math.max(rt.lightsFlicker, 0.4)
        const safe = roomAt(p.x, p.z) > 0
        if (safe || dist > 17 || t > a.duration) {
          setState('disappearing')
          g.notify(safe ? 'SAFE… FOR NOW' : 'SHE LOST YOUR TRAIL', 'Your heartbeat slows down.')
        } else if (dist < 0.85 && !a.caught) caught()
        break
      }
      case 'disappearing': {
        targetOpacity = 0
        if (a.t > 0.7) setState('cooldown')
        break
      }
      case 'cooldown': {
        if (a.t > (set.intensity === 'extreme' ? 4 : 7)) setState('hidden')
        break
      }
    }

    // fade in / out
    if (rt.cine) targetOpacity = gh.state === 'hidden' ? 0 : 1
    const cur = opNow.current
    const speedF = a.state === 'appearing' ? 8 : a.state === 'disappearing' ? 3 : 3.5
    const op = cur + (targetOpacity - cur) * Math.min(1, dt * speedF)
    opNow.current = op
    const flick = targetOpacity > 0 && rt.lightsFlicker > 0.5 && Math.random() < 0.08 ? 0.45 : 1
    mats[0].opacity = op * flick
    mats[1].opacity = op * flick
    mats[2].opacity = Math.min(1, op * 1.15) * flick
    mats[3].opacity = Math.min(1, op) * flick
    mats[4].opacity = Math.min(1, op) * flick
    mats[5].opacity = Math.min(1, op) * flick
    mats[6].opacity = 0
    const solid = op > 0.97
    for (const m of mats) m.depthWrite = solid
    // caught: she is suddenly right in front of your eyes
    gh.scare = g.scare === 'jump'
    gh.opacity = gh.scare ? 1 : op * flick
    gh.visible = gh.opacity > 0.02
    if (!group.current) return
    group.current.visible = gh.visible
    const flying = a.state === 'flying'
    group.current.position.set(gh.pos.x, flying ? a.flyY : 0, gh.pos.z)
    // the model's face is on its local -z side; gh.yaw points +z at Richa
    group.current.rotation.y = gh.yaw + Math.PI
    // leaning into the flight, hair and dress trailing behind
    group.current.rotation.x += ((flying ? -a.flyTilt : 0) - group.current.rotation.x) * Math.min(1, dt * 5)

    if (gh.scare) {
      const yaw = Math.atan2(rt.camDir.x, rt.camDir.z)
      const near = 0.95 - Math.min(0.4, scareT.current * 1.6)
      scareT.current += dt
      group.current.position.set(rt.camPos.x + Math.sin(yaw) * near, rt.camPos.y - 1.7, rt.camPos.z + Math.cos(yaw) * near)
      group.current.rotation.set(0, yaw, 0)
    } else scareT.current = 0

    // smoke where she fades
    smokeMat.opacity = a.state === 'disappearing' ? 0.5 * (1 - a.t / 0.7) : op * (rt.cine ? 0.06 : 0.18)
    smoke.current.position.copy(group.current.position)
    smoke.current.rotation.y += dt * 0.6

    // fear: heartbeat + breathing respond to her proximity
    const vis = gh.visible ? 1 : 0
    const prox = vis * THREE.MathUtils.clamp(1 - dist / 14, 0, 1)
    const chaseK = a.state === 'chasing' ? 1 : 0
    const press = Math.max(prox, chaseK, rt.dread * 0.85, rt.cine ? rt.fear : 0)
    if (!rt.cine) rt.fear += (press - rt.fear) * Math.min(1, dt * 1.5)
    audio.heartbeat(60 + rt.fear * 90, rt.fear < 0.08 ? 0 : 0.12 + rt.fear * 0.75)
    audio.setBreath(Math.max(chaseK * (rt.running ? 1 : 0.7), (rt.fear - 0.25) * 0.8, rt.running && rt.speed > 3.5 ? 0.3 : 0))

    // --- secondary visual events ---
    const F = fx.current
    if (F.under > 0) {
      F.under -= dt
      const d = doors.find((x) => x.id === F.underDoor)!
      underDoor.current.visible = true
      const k = (2.4 - F.under) / 2.4
      const along = (k - 0.5) * 1.1
      if (Math.abs(d.center[0]) > 1) underDoor.current.position.set(d.center[0] + (d.center[0] < 0 ? -0.02 : 0.02), 0.012, d.center[1] + along)
      else underDoor.current.position.set(d.center[0] + along, 0.012, d.center[1])
      underDoor.current.rotation.z = Math.abs(d.center[0]) > 1 ? Math.PI / 2 : 0
    } else underDoor.current.visible = false
  })

  return (
    <>
      <Boundary fallback={<GhostModel groupRef={group} mats={mats} />}>
        <Suspense fallback={null}>
          <GhostCharacter groupRef={group} />
        </Suspense>
      </Boundary>
      <points ref={smoke} geometry={smokeGeo} material={smokeMat} />
      <mesh ref={underDoor} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.35, 0.22]} />
        <meshBasicMaterial color="#000" transparent opacity={0.85} depthWrite={false} />
      </mesh>
    </>
  )
}
