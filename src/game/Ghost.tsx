import * as THREE from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { rt, bus } from './runtime'
import { doors, roomAt, corridor } from './layout'
import { audio } from './audio'
import { useGame } from '../state/store'
import { softDot } from './textures'

// ------------------------------------------------------------------------------------------
// The antagonist. She is a separate supernatural entity — never Richa.
// States: hidden → watching | stalking | appearing | chasing → disappearing → cooldown → hidden
// A director also fires smaller paranormal events with their own cooldowns so nothing stacks up.
// ------------------------------------------------------------------------------------------

type GState = 'hidden' | 'watching' | 'stalking' | 'appearing' | 'chasing' | 'disappearing' | 'cooldown'

function GhostModel({ groupRef, mats }: { groupRef: React.MutableRefObject<THREE.Group>; mats: THREE.Material[] }) {
  const [dress, skin, hair, eyes, blood, mouth, glow] = mats
  const dressGeo = useMemo(() => {
    // tattered burial dress: lathe profile with long ragged strips at the hem
    const pts: THREE.Vector2[] = []
    for (let i = 0; i <= 16; i++) {
      const t = i / 16
      const y = 1.5 - t * 1.55
      const r = 0.12 + t * t * 0.34 + Math.sin(t * 11) * 0.012
      pts.push(new THREE.Vector2(r, y))
    }
    const g = new THREE.LatheGeometry(pts, 36)
    const pos = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i)
      if (y < 0.25) {
        const a = Math.atan2(pos.getZ(i), pos.getX(i))
        pos.setY(i, y + Math.abs(Math.sin(a * 9)) * 0.22 + Math.random() * 0.05)
      }
    }
    g.computeVertexNormals()
    return g
  }, [])
  const head = useRef<THREE.Group>(null!)
  const body = useRef<THREE.Group>(null!)
  const arms = useRef<THREE.Group[]>([])
  useFrame((s) => {
    const t = s.clock.elapsedTime
    // violent, broken-neck head snaps
    const phase = Math.floor(t * 3.1) % 7
    const snap = phase === 0 ? 0.75 : phase === 3 ? -0.45 : 0
    head.current.rotation.z += ((Math.sin(t * 0.7) * 0.2 + snap) - head.current.rotation.z) * (snap ? 0.6 : 0.15)
    head.current.rotation.x = 0.28 + Math.sin(t * 0.5) * 0.06
    // hovers just off the floor
    body.current.position.y = 0.06 + Math.sin(t * 1.6) * 0.04
    // fingers twitch
    arms.current.forEach((g, i) => g && (g.rotation.x = Math.sin(t * 9 + i * 2) * 0.04 + (Math.floor(t * 4 + i) % 9 === 0 ? -0.25 : 0)))
  })
  return (
    <group ref={groupRef}>
      <group ref={body}>
        <mesh geometry={dressGeo} material={dress} />
        {/* blood soaked into the front of the dress */}
        <mesh material={blood} position={[0, 1.05, -0.19]} rotation={[0.08, 0, 0]} scale={[1, 1.6, 1]}>
          <circleGeometry args={[0.09, 12]} />
        </mesh>
        {[-0.05, 0.03, 0.08].map((x, i) => (
          <mesh key={i} material={blood} position={[x, 0.78 - i * 0.05, -0.215 - i * 0.02]} rotation={[0.12, 0, 0]}>
            <planeGeometry args={[0.025, 0.5 + i * 0.12]} />
          </mesh>
        ))}
        {/* bony shoulders, arms hanging far too low, long black claws */}
        {[-1, 1].map((sd, k) => (
          <group key={sd} ref={(g) => g && (arms.current[k] = g)} position={[0.18 * sd, 1.45, 0]} rotation={[0, 0, 0.08 * sd]}>
            <mesh material={dress} position={[0, -0.18, 0]}>
              <capsuleGeometry args={[0.045, 0.3, 4, 8]} />
            </mesh>
            <mesh material={skin} position={[0, -0.6, 0]}>
              <capsuleGeometry args={[0.027, 0.5, 4, 8]} />
            </mesh>
            <mesh material={skin} position={[0, -0.92, -0.01]} scale={[0.75, 1.5, 0.45]}>
              <sphereGeometry args={[0.042, 8, 6]} />
            </mesh>
            {[-0.022, -0.008, 0.008, 0.022].map((fx, j) => (
              <group key={j} position={[fx, -0.98, -0.01]} rotation={[0.25, 0, fx * 6]}>
                <mesh material={skin} position={[0, -0.07, 0]}>
                  <cylinderGeometry args={[0.006, 0.005, 0.15, 5]} />
                </mesh>
                <mesh material={hair} position={[0, -0.17, -0.01]} rotation={[0.3, 0, 0]}>
                  <coneGeometry args={[0.006, 0.07, 5]} />
                </mesh>
              </group>
            ))}
          </group>
        ))}
        <mesh material={skin} position={[0, 1.58, 0]}>
          <cylinderGeometry args={[0.035, 0.05, 0.16, 8]} />
        </mesh>
        <group ref={head} position={[0, 1.71, 0]}>
          <mesh material={skin} scale={[0.82, 1.2, 0.9]}>
            <sphereGeometry args={[0.1, 16, 14]} />
          </mesh>
          {/* hollow sockets with burning red pupils */}
          {[-1, 1].map((sd) => (
            <group key={sd} position={[0.034 * sd, 0.02, -0.08]}>
              <mesh material={mouth} scale={[1.2, 0.85, 0.4]}>
                <sphereGeometry args={[0.024, 10, 8]} />
              </mesh>
              <mesh material={eyes} position={[0, 0, -0.008]}>
                <sphereGeometry args={[0.012, 8, 6]} />
              </mesh>
              <sprite material={glow as THREE.SpriteMaterial} position={[0, 0, -0.03]} scale={[0.16, 0.16, 1]} />
            </group>
          ))}
          {/* gaping, stretched mouth */}
          <mesh material={mouth} position={[0, -0.07, -0.075]} scale={[0.75, 1.9, 0.4]}>
            <sphereGeometry args={[0.028, 10, 8]} />
          </mesh>
          {/* blood tears */}
          {[-1, 1].map((sd) => (
            <mesh key={'t' + sd} material={blood} position={[0.036 * sd, -0.04, -0.091]}>
              <planeGeometry args={[0.007, 0.08]} />
            </mesh>
          ))}
          {/* wet black hair parted just enough to see the face */}
          <mesh material={hair} position={[0, 0.03, 0.01]} scale={[1.06, 1.1, 1.06]}>
            <sphereGeometry args={[0.105, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
          </mesh>
          <mesh material={hair} position={[0, -0.34, 0.06]} scale={[1.15, 1, 0.4]}>
            <capsuleGeometry args={[0.1, 0.6, 4, 10]} />
          </mesh>
          {[-1, 1].map((sd) => (
            <mesh key={'h' + sd} material={hair} position={[0.075 * sd, -0.25, -0.05]} rotation={[0, 0, -0.06 * sd]} scale={[0.45, 1, 0.35]}>
              <capsuleGeometry args={[0.08, 0.55, 4, 8]} />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  )
}

function inCorr(x: number, z: number) {
  return x > corridor.minX + 0.4 && x < corridor.maxX - 0.4 && z > corridor.minZ + 0.5 && z < corridor.maxZ - 0.5
}

export function Ghost() {
  const group = useRef<THREE.Group>(null!)
  const smoke = useRef<THREE.Points>(null!)
  const mats = useMemo(
    () => [
      new THREE.MeshStandardMaterial({ color: '#b9bcb2', emissive: '#7f9488', emissiveIntensity: 0.4, roughness: 1, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: '#a9ada3', emissive: '#56685e', emissiveIntensity: 0.5, roughness: 0.95, transparent: true, opacity: 0, depthWrite: false }),
      new THREE.MeshStandardMaterial({ color: '#030202', roughness: 0.35, transparent: true, opacity: 0, depthWrite: false }),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.2, 0.15), toneMapped: false, transparent: true, opacity: 0, depthWrite: false }),
      new THREE.MeshStandardMaterial({ color: '#4a0006', emissive: '#2a0003', roughness: 0.4, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0, depthWrite: false }),
      new THREE.SpriteMaterial({ map: softDot(), color: new THREE.Color(3, 0.1, 0.05), toneMapped: false, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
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
  const shadowFig = useRef<THREE.Mesh>(null!)
  const underDoor = useRef<THREE.Mesh>(null!)
  const windowFig = useRef<THREE.Mesh>(null!)
  const fx = useRef({ cross: 0, crossZ: 0, crossDir: 1, under: 0, underDoor: '', win: 0 })

  const ai = useRef({
    state: 'hidden' as GState,
    t: 0,
    next: 14,
    duration: 0,
    lookedAt: 0,
    stepAcc: 0,
    chaseCooldown: 40,
    eventCd: {} as Record<string, number>,
    lastChaseEnd: 0,
    caught: false,
    ending: false,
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
    const off3 = bus.on('ghost-event', (name: string) => run(name))
    return () => {
      off1()
      off2()
      off3()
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
    if (s !== 'chasing' && useGame.getState().chase) useGame.getState().setChase(false)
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
    if (ok('watch')) options.push(['watch', 3])
    if (ok('stalk') && intensity !== 'low' && inCorridor) options.push(['stalk', 2])
    if (ok('appear') && intensity !== 'low') options.push(['appear', 2])
    if (ok('chase') && set.chases && intensity !== 'low' && inCorridor && g.discovered.length >= 1 && a.chaseCooldown <= 0 && p.z < -3 && p.z > -36) options.push(['chase', intensity === 'extreme' ? 3 : 1.6])
    for (const e of ['shadowCross', 'chandelier', 'portrait', 'footsteps', 'chair', 'window', 'flicker', 'underDoor', 'whisper', 'lightning']) {
      if (ok(e)) options.push([e, 1.4])
    }
    if (room === 1 && ok('mirror')) options.push(['mirror', 2])
    const total = options.reduce((s, o) => s + o[1], 0)
    let r = Math.random() * total
    let pick = options[0]?.[0]
    for (const o of options) {
      r -= o[1]
      if (r <= 0) {
        pick = o[0]
        break
      }
    }
    if (pick) run(pick)
  }

  function run(name: string) {
    const a = ai.current
    const g = useGame.getState()
    const p = rt.player
    const gh = rt.ghost
    const cd = (n: string, s: number) => (a.eventCd[n] = s)
    const at = (x: number, z: number, y = 1) => ({ x, y, z })
    switch (name) {
      case 'watch': {
        // silhouette at the far end of the hallway, or in the doorway of the room you are in
        const room = roomAt(p.x, p.z)
        if (room === 0) {
          const ahead = rt.camDir.z < 0
          const z = ahead ? Math.max(-37, p.z - 11) : Math.min(1.2, p.z + 11)
          if (Math.abs(z - p.z) < 5) return run('footsteps')
          gh.pos.set(THREE.MathUtils.clamp(p.x * 0.3, -1.2, 1.2), 0, z)
        } else {
          const d = doors.find((d) => d.room === room)!
          if ((rt.doorAngle[d.id] ?? 0) < 0.5) return run('whisper')
          gh.pos.set(d.center[0] > 0 ? 0.9 : d.center[0] < 0 ? -0.9 : 0, 0, d.center[1] + (d.id === 'd8' ? 1.2 : 0))
        }
        audio.whisper(at(gh.pos.x, gh.pos.z, 1.6), 0.35)
        setState('watching', 3.5 + Math.random() * 2)
        cd('watch', 40)
        break
      }
      case 'stalk': {
        const back = new THREE.Vector3(-rt.camDir.x, 0, -rt.camDir.z).normalize().multiplyScalar(7)
        const x = THREE.MathUtils.clamp(p.x + back.x, -1.4, 1.4), z = THREE.MathUtils.clamp(p.z + back.z, -37, 1.5)
        if (!inCorr(x, z)) return run('footsteps')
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
          // doors are only ever opened or closed by the visitor
          return run('whisper')
        } else {
          const d = cands[Math.floor(Math.random() * cands.length)]
          gh.pos.set(d.center[0] + (d.center[0] < 0 ? -1.0 : 1.0), 0, d.center[1])
        }
        setState('appearing', 1.6)
        if (g.settings.jumpScares && g.settings.intensity === 'extreme') audio.sting(0.5)
        else audio.whisper(at(gh.pos.x, gh.pos.z, 1.6), 0.5)
        cd('appear', 50)
        break
      }
      case 'chase': {
        setState('chasing', 16)
        rt.lightsFlicker = 1
        audio.sting(0.35)
        a.chaseCooldown = g.settings.intensity === 'extreme' ? 45 : 80
        cd('chase', a.chaseCooldown)
        g.notify('RUN', 'Hold SHIFT and get inside any room.')
        break
      }
      case 'shadowCross': {
        const z = p.z + (rt.camDir.z < 0 ? -6 : 6)
        if (!inCorr(0, z)) return
        fx.current.cross = 1.6
        fx.current.crossZ = z
        fx.current.crossDir = Math.random() < 0.5 ? 1 : -1
        audio.footstep(at(0, z, 0), 0.4, true)
        cd('shadowCross', 45)
        break
      }
      case 'doorClose': {
        const open = doors.filter((d) => g.doors[d.id] && !d.exit && Math.hypot(d.center[0] - p.x, d.center[1] - p.z) > 3.5 && roomAt(p.x, p.z) !== d.room)
        if (!open.length) return
        const d = open[Math.floor(Math.random() * open.length)]
        g.setDoor(d.id, false)
        setTimeout(() => audio.slam(at(d.center[0], d.center[1])), 450)
        cd('doorClose', 50)
        break
      }
      case 'chandelier':
        bus.emit('chandelier')
        cd('chandelier', 60)
        break
      case 'portrait':
        if (Math.abs(p.z + 18) < 7 && roomAt(p.x, p.z) === 0) {
          bus.emit('portrait')
          cd('portrait', 60)
        }
        break
      case 'footsteps': {
        const back = new THREE.Vector3(-rt.camDir.x, 0, -rt.camDir.z).normalize()
        for (let i = 0; i < 5; i++) {
          setTimeout(() => audio.footstep(at(rt.player.x + back.x * (5 - i * 0.6), rt.player.z + back.z * (5 - i * 0.6), 0), 0.6, true), i * 520)
        }
        cd('footsteps', 35)
        break
      }
      case 'chair':
        if (Math.abs(p.z + 10) < 9) {
          bus.emit('chair')
          cd('chair', 70)
        }
        break
      case 'window':
        if (p.z < -20 && roomAt(p.x, p.z) === 0) {
          fx.current.win = 2.2
          bus.emit('lightning')
          cd('window', 70)
        }
        break
      case 'flicker':
        rt.flashFlicker = 1.2
        rt.lightsFlicker = 0.6
        cd('flicker', 30)
        break
      case 'underDoor': {
        const closed = doors.filter((d) => !g.doors[d.id] && !d.locked && !d.exit && Math.hypot(d.center[0] - p.x, d.center[1] - p.z) < 8)
        if (!closed.length) return
        const d = closed[Math.floor(Math.random() * closed.length)]
        fx.current.under = 2.4
        fx.current.underDoor = d.id
        audio.footstep(at(d.center[0], d.center[1], 0), 0.4, true)
        cd('underDoor', 50)
        break
      }
      case 'whisper': {
        const ang = Math.random() * Math.PI * 2
        audio.whisper(at(p.x + Math.cos(ang) * 3, p.z + Math.sin(ang) * 3, 1.6), 0.45)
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

  function caught() {
    const g = useGame.getState()
    ai.current.caught = true
    rt.action = 'fear'
    rt.frozen = true
    rt.shake = 1
    if (g.settings.jumpScares) audio.sting(0.9)
    g.setScare(g.settings.jumpScares ? 'jump' : 'soft')
    setTimeout(() => {
      rt.teleport = { ...rt.checkpoint }
      rt.action = 'none'
      rt.frozen = false
      ai.current.caught = false
      useGame.getState().setScare(null)
      useGame.getState().notify('YOU WOKE UP AGAIN', 'Your memories are safe. She is still out there.')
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
    if (reading && a.state !== 'hidden' && a.state !== 'cooldown' && a.state !== 'disappearing' && !a.ending) {
      setState('disappearing')
    }

    const toP = new THREE.Vector3(p.x - gh.pos.x, 0, p.z - gh.pos.z)
    const dist = toP.length()
    gh.dist = dist
    let targetOpacity = 0

    switch (a.state) {
      case 'hidden': {
        if (!reading && !rt.frozen && !a.ending) {
          const pace = set.intensity === 'extreme' ? 1.7 : set.intensity === 'low' ? 0.55 : 1
          a.next -= dt * pace
          if (a.next <= 0) {
            a.next = 16 + Math.random() * 18
            pickEvent()
          }
        }
        break
      }
      case 'watching': {
        targetOpacity = 0.85
        gh.yaw = Math.atan2(toP.x, toP.z)
        if (canSee(gh.pos.x, gh.pos.z, 0.9)) a.lookedAt += dt
        if (a.t > a.duration || dist < 3.2 || a.lookedAt > 2.4) setState('disappearing')
        break
      }
      case 'stalking': {
        targetOpacity = 0.75
        gh.yaw = Math.atan2(toP.x, toP.z)
        if (dist > 5.5) {
          const step = Math.min(dist - 5.5, 1.5 * dt)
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
        targetOpacity = 0.9
        gh.yaw = Math.atan2(toP.x, toP.z)
        if (a.t > a.duration) setState('disappearing')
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
            rt.action = 'lookback'
            setTimeout(() => rt.action === 'lookback' && (rt.action = 'none'), 900)
            if (set.jumpScares) audio.sting(0.45)
          }
          break
        }
        targetOpacity = 0.95
        gh.yaw = Math.atan2(toP.x, toP.z)
        const speed = set.intensity === 'extreme' ? 3.9 : 3.4
        gh.pos.addScaledVector(toP.clone().normalize(), speed * dt)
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
        if (a.t > (set.intensity === 'extreme' ? 6 : 12)) setState('hidden')
        break
      }
    }

    // fade in / out
    const cur = mats[0].opacity
    const speedF = a.state === 'appearing' ? 8 : a.state === 'disappearing' ? 3 : 3.5
    const op = cur + (targetOpacity - cur) * Math.min(1, dt * speedF)
    const flick = targetOpacity > 0 && Math.random() < 0.04 ? 0.3 : 1
    mats[0].opacity = op * flick
    mats[1].opacity = op * flick
    mats[2].opacity = Math.min(1, op * 1.15) * flick
    mats[3].opacity = Math.min(1, op * 1.4) * (Math.random() < 0.03 ? 0.2 : 1)
    mats[4].opacity = Math.min(1, op * 1.1) * flick
    mats[5].opacity = Math.min(1, op * 1.2) * flick
    mats[6].opacity = mats[3].opacity * 0.9
    gh.opacity = op
    gh.visible = op > 0.02
    group.current.visible = gh.visible
    group.current.position.set(gh.pos.x, 0.05 + Math.sin(state.clock.elapsedTime * 1.7) * 0.04, gh.pos.z)
    group.current.rotation.y = gh.yaw

    // smoke where she fades
    smokeMat.opacity = a.state === 'disappearing' ? 0.5 * (1 - a.t / 0.7) : op * 0.18
    smoke.current.position.copy(group.current.position)
    smoke.current.rotation.y += dt * 0.6

    // fear: heartbeat + breathing respond to her proximity
    const vis = gh.visible ? 1 : 0
    const prox = vis * THREE.MathUtils.clamp(1 - dist / 14, 0, 1)
    const chaseK = a.state === 'chasing' ? 1 : 0
    rt.fear += (Math.max(prox, chaseK) - rt.fear) * Math.min(1, dt * 1.5)
    audio.heartbeat(60 + rt.fear * 90, 0.15 + rt.fear * 0.75)
    audio.setBreath(chaseK * (rt.running ? 1 : 0.6))

    // --- secondary visual events ---
    const F = fx.current
    if (F.cross > 0) {
      F.cross -= dt
      const k = 1 - F.cross / 1.6
      shadowFig.current.visible = true
      shadowFig.current.position.set(-2 + k * 4 * (F.crossDir > 0 ? 1 : -1) + (F.crossDir > 0 ? 0 : 4), 1.1, F.crossZ)
    } else shadowFig.current.visible = false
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
    if (F.win > 0) {
      F.win -= dt
      windowFig.current.visible = F.win > 0.4 && F.win < 2.0
    } else windowFig.current.visible = false
  })

  return (
    <>
      <GhostModel groupRef={group} mats={mats} />
      <points ref={smoke} geometry={smokeGeo} material={smokeMat} />
      <mesh ref={shadowFig} visible={false} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[0.6, 2.0]} />
        <meshBasicMaterial color="#000" transparent opacity={0.75} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={underDoor} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.35, 0.22]} />
        <meshBasicMaterial color="#000" transparent opacity={0.85} depthWrite={false} />
      </mesh>
      <mesh ref={windowFig} visible={false} position={[1.86, 2.35, -29.3]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[0.38, 1.3]} />
        <meshBasicMaterial color="#000" transparent opacity={0.9} depthWrite={false} />
      </mesh>
    </>
  )
}
