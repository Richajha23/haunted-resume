import * as THREE from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { items, Item } from './layout'
import { rt, bus } from './runtime'
import { textTex, portraitTex, softDot } from './textures'
import { registerFlicker } from './Mansion'
import { audio } from './audio'
import { useGame } from '../state/store'
import { skills, experience, projects, achievements, education } from '../data/resume'

type V3 = [number, number, number]
const itemById = Object.fromEntries(items.map((i) => [i.id, i])) as Record<string, Item>
const I = (id: string) => ({ interact: `item:${id}` })

// Small hovering ember that marks every interactive object.
function Marker({ id, color = '#ffcf8a' }: { id: string; color?: string }) {
  const it = itemById[id]
  const ref = useRef<THREE.Mesh>(null!)
  const mat = useMemo(() => new THREE.SpriteMaterial({ map: softDot(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), [color])
  useFrame((s) => {
    const t = s.clock.elapsedTime
    ref.current.position.y = it.pos[1] + 0.55 + Math.sin(t * 2 + it.pos[0]) * 0.05
    const d = Math.hypot(rt.player.x - it.pos[0], rt.player.z - it.pos[2])
    const near = d < it.radius
    mat.opacity = near ? 0.95 : 0.45 + Math.sin(t * 3) * 0.15
    ref.current.scale.setScalar(near ? 0.28 : 0.18)
  })
  return <sprite ref={ref as any} material={mat} position={[it.pos[0], it.pos[1] + 0.55, it.pos[2]]} />
}

function RoomLight({ pos, color, intensity = 6, distance = 9, flicker = false }: { pos: V3; color: string; intensity?: number; distance?: number; flicker?: boolean }) {
  const l = useRef<THREE.PointLight>(null!)
  useEffect(() => (flicker ? registerFlicker({ light: l.current, base: intensity, seed: Math.random() * 50 }) : undefined), [])
  return <pointLight ref={l} position={pos} color={color} intensity={intensity} distance={distance} decay={2} />
}

function Candle({ pos, light = false }: { pos: V3; light?: boolean }) {
  const f = useRef<THREE.Mesh>(null!)
  useFrame((s) => {
    const t = s.clock.elapsedTime
    f.current.scale.set(1, 1 + Math.sin(t * 17 + pos[0] * 9) * 0.2, 1)
  })
  return (
    <group position={pos}>
      <mesh position={[0, 0.07, 0]}>
        <cylinderGeometry args={[0.025, 0.028, 0.14, 10]} />
        <meshStandardMaterial color="#d8cfc4" roughness={0.9} />
      </mesh>
      <mesh ref={f} position={[0, 0.17, 0]}>
        <coneGeometry args={[0.012, 0.05, 8]} />
        <meshBasicMaterial color="#ffc070" toneMapped={false} />
      </mesh>
      {light && <RoomLight pos={[0, 0.3, 0]} color="#ff9c4a" intensity={2.2} distance={5} flicker />}
    </group>
  )
}

const wood = new THREE.MeshStandardMaterial({ color: '#2a1a10', roughness: 0.75 })
const darkWood = new THREE.MeshStandardMaterial({ color: '#170e08', roughness: 0.7 })
const metal = new THREE.MeshStandardMaterial({ color: '#2a2c2e', roughness: 0.45, metalness: 0.7 })
const gold = new THREE.MeshStandardMaterial({ color: '#b08a3e', roughness: 0.3, metalness: 0.95 })
const cloth = new THREE.MeshStandardMaterial({ color: '#4c3d36', roughness: 1 })
const paper = new THREE.MeshStandardMaterial({ color: '#cfc2a8', roughness: 1 })

// ---------------- ROOM 1: The Forgotten Identity (bedroom) ----------------
function Room1() {
  const mirrorGhost = useRef<THREE.Mesh>(null!)
  const ghostMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#d8dbe0', transparent: true, opacity: 0 }), [])
  useEffect(
    () =>
      bus.on('mirror', () => {
        ghostMat.opacity = 0.55
        audio.whisper({ x: -5.5, y: 1.4, z: -9.7 }, 0.6)
        setTimeout(() => (ghostMat.opacity = 0), 650)
      }),
    [],
  )
  return (
    <group>
      <RoomLight pos={[-5.5, 3.1, -6]} color="#c98a3c" intensity={3} flicker />
      {/* bed */}
      <group position={[-7.75, 0, -4.05]}>
        <mesh material={darkWood} position={[0, 0.25, 0]}>
          <boxGeometry args={[2.2, 0.3, 2.2]} />
        </mesh>
        <mesh material={cloth} position={[0, 0.5, 0]} rotation={[0, 0, 0.02]}>
          <boxGeometry args={[2.1, 0.22, 2.1]} />
        </mesh>
        <mesh position={[-0.75, 0.65, 0]}>
          <boxGeometry args={[0.45, 0.14, 1.6]} />
          <meshStandardMaterial color="#b9ad9c" roughness={1} />
        </mesh>
        <mesh material={darkWood} position={[-1.08, 1.0, 0]}>
          <boxGeometry args={[0.08, 1.8, 2.2]} />
        </mesh>
        {/* torn blanket */}
        <mesh position={[0.3, 0.63, 0.1]} rotation={[-Math.PI / 2, 0, 0.2]}>
          <planeGeometry args={[1.5, 2.0]} />
          <meshStandardMaterial color="#5a1a1e" roughness={1} side={THREE.DoubleSide} />
        </mesh>
      </group>
      {/* nightstand + diary */}
      <group position={[-8.55, 0, -5.85]}>
        <mesh material={wood} position={[0, 0.33, 0]}>
          <boxGeometry args={[0.6, 0.66, 0.6]} />
        </mesh>
        <mesh position={[0, 0.7, 0]} rotation={[0, 0.3, 0]} userData={I('diary')}>
          <boxGeometry args={[0.24, 0.06, 0.32]} />
          <meshStandardMaterial color="#4a0f12" roughness={0.6} emissive="#3a0000" emissiveIntensity={0.4} />
        </mesh>
        <Candle pos={[0.18, 0.66, 0.18]} light />
      </group>
      {/* dresser with old photographs */}
      <group position={[-3.55, 0, -2.35]}>
        <mesh material={wood} position={[0, 0.5, 0]}>
          <boxGeometry args={[1.8, 1.0, 0.5]} />
        </mesh>
        {[-0.6, -0.1, 0.45].map((x, i) => (
          <group key={i} position={[x, 1.15, 0]} rotation={[0.15, Math.PI + (i - 1) * 0.2, 0]}>
            <mesh material={gold}>
              <boxGeometry args={[0.24, 0.3, 0.02]} />
            </mesh>
            <mesh position={[0, 0, -0.012]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[0.19, 0.24]} />
              <meshStandardMaterial map={portraitTex(40 + i)} />
            </mesh>
          </group>
        ))}
        <Candle pos={[0.8, 1.0, 0.05]} />
        <Candle pos={[0.7, 1.0, -0.05]} />
      </group>
      {/* antique mirror on the north wall */}
      <group position={[-5.5, 1.45, -9.86]}>
        <mesh material={gold}>
          <boxGeometry args={[1.25, 2.1, 0.08]} />
        </mesh>
        <mesh position={[0, 0, 0.045]} userData={I('mirror')}>
          <planeGeometry args={[1.05, 1.9]} />
          <meshStandardMaterial color="#1d2328" metalness={1} roughness={0.08} />
        </mesh>
        {/* crack lines */}
        {[0.4, -0.7, 1.4].map((r, i) => (
          <mesh key={i} position={[0.15 - i * 0.12, 0.2 - i * 0.2, 0.05]} rotation={[0, 0, r]}>
            <planeGeometry args={[0.01, 0.9]} />
            <meshBasicMaterial color="#9aa3aa" transparent opacity={0.5} />
          </mesh>
        ))}
        {/* the reflection that is not yours */}
        <mesh ref={mirrorGhost} material={ghostMat} position={[0.25, -0.15, 0.052]}>
          <planeGeometry args={[0.32, 1.1]} />
        </mesh>
      </group>
      <Candle pos={[-6.3, 0, -9.5]} />
      <Candle pos={[-4.8, 0, -9.55]} />
      <Marker id="diary" color="#ff8a5c" />
      <Marker id="mirror" color="#9bafc9" />
    </group>
  )
}

// ---------------- ROOM 2: The Forbidden Laboratory ----------------
function Screen({ id, title, lines, pos, rotY, color = '#3fd6c4', w = 0.9, h = 0.6, desk = true }: { id: string; title: string; lines: string[]; pos: V3; rotY: number; color?: string; w?: number; h?: number; desk?: boolean }) {
  const tex = useMemo(() => textTex(id, lines, { title, fg: color, scan: true, bg: '#020a09' }), [id])
  const mat = useRef<THREE.MeshStandardMaterial>(null!)
  useFrame((s) => {
    const t = s.clock.elapsedTime
    const flick = Math.sin(t * 40 + pos[0] * 7) > 0.96 ? 0.3 : 1
    mat.current.emissiveIntensity = (0.9 + Math.sin(t * 3 + pos[2]) * 0.1) * flick * (rt.lightsFlicker > 0.3 && Math.random() < 0.3 ? 0.1 : 1)
  })
  return (
    <group position={pos} rotation={[0, rotY, 0]}>
      {desk && (
        <mesh material={metal} position={[0, -0.6, 0.15]}>
          <boxGeometry args={[w + 0.3, 0.05, 0.6]} />
        </mesh>
      )}
      {desk && (
        <mesh material={metal} position={[0, -0.95, 0.15]}>
          <boxGeometry args={[w + 0.2, 0.7, 0.5]} />
        </mesh>
      )}
      <mesh material={metal} position={[0, 0, -0.06]} userData={I(id)}>
        <boxGeometry args={[w + 0.08, h + 0.08, 0.1]} />
      </mesh>
      <mesh position={[0, 0, 0.0]} userData={I(id)}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial ref={mat} map={tex} emissiveMap={tex} emissive="#ffffff" emissiveIntensity={1} toneMapped={false} />
      </mesh>
    </group>
  )
}

function Sparks({ pos }: { pos: V3 }) {
  const N = 24
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3))
    return g
  }, [])
  const vel = useMemo(() => new Float32Array(N * 3), [])
  const st = useRef({ next: 2, life: 0 })
  const mat = useMemo(() => new THREE.PointsMaterial({ color: '#bff8ff', size: 0.04, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), [])
  useFrame((_, dt) => {
    const s = st.current
    const p = geo.attributes.position as THREE.BufferAttribute
    s.next -= dt
    if (s.next <= 0) {
      s.next = 1.5 + Math.random() * 4
      s.life = 0.6
      for (let i = 0; i < N; i++) {
        p.setXYZ(i, 0, 0, 0)
        vel[i * 3] = (Math.random() - 0.5) * 3
        vel[i * 3 + 1] = Math.random() * 2
        vel[i * 3 + 2] = Math.random() * 2
      }
      if (useGame.getState().currentRoom === 2) audio.spark({ x: pos[0], y: pos[1], z: pos[2] })
    }
    if (s.life > 0) {
      s.life -= dt
      for (let i = 0; i < N; i++) {
        vel[i * 3 + 1] -= 9 * dt
        p.setXYZ(i, p.getX(i) + vel[i * 3] * dt, p.getY(i) + vel[i * 3 + 1] * dt, p.getZ(i) + vel[i * 3 + 2] * dt)
      }
      p.needsUpdate = true
    }
    mat.opacity = Math.max(0, s.life / 0.6)
  })
  return <points geometry={geo} material={mat} position={pos} />
}

function Room2() {
  const holo = useRef<THREE.Group>(null!)
  const holoMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#3fd6c4', wireframe: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }), [])
  useFrame((s) => {
    const t = s.clock.elapsedTime
    holo.current.rotation.y = t * 0.4
    holo.current.children.forEach((c, i) => (c.rotation.x = t * (0.3 + i * 0.2)))
    holoMat.opacity = 0.4 + Math.sin(t * 5) * 0.1
  })
  const g = Object.fromEntries(skills.map((s) => [s.id, s]))
  const scr = (id: string, pos: V3, rotY: number) => <Screen key={id} id={id} title={g[id].title.toUpperCase()} lines={['> ' + g[id].items.slice(0, 4).join('  ·  '), g[id].items.length > 4 ? '...' : '', '[ PRESS E TO ACCESS ]']} pos={pos} rotY={rotY} />
  return (
    <group>
      <RoomLight pos={[5.5, 3.2, -6]} color="#3fd6c4" intensity={3} flicker />
      {scr('lang', [3.7, 1.45, -9.75], 0)}
      {scr('mobile', [5.6, 1.45, -9.75], 0)}
      {scr('backend', [7.5, 1.45, -9.75], 0)}
      {scr('tools', [7.5, 1.45, -2.25], Math.PI)}
      {scr('deploy', [5.6, 1.45, -2.25], Math.PI)}
      {scr('cs', [3.9, 1.45, -2.25], Math.PI)}
      {/* big machines on the east wall */}
      {(['db', 'cloud'] as const).map((id, i) => (
        <group key={id}>
          <mesh material={metal} position={[8.6, 1.1, i === 0 ? -7.6 : -4.4]}>
            <boxGeometry args={[0.6, 2.2, 1.3]} />
          </mesh>
          <Screen id={id} title={g[id].title.toUpperCase()} lines={g[id].items.slice(0, 3).concat('[ PRESS E ]')} pos={[8.28, 1.55, i === 0 ? -7.6 : -4.4]} rotY={-Math.PI / 2} desk={false} w={0.95} h={0.65} color="#7cf7a8" />
          {[0, 1, 2, 3].map((k) => (
            <mesh key={k} position={[8.29, 0.45 + k * 0.12, (i === 0 ? -7.6 : -4.4) - 0.35]} rotation={[0, -Math.PI / 2, 0]}>
              <circleGeometry args={[0.025, 8]} />
              <meshBasicMaterial color={k % 2 ? '#dc143c' : '#3fd6c4'} toneMapped={false} />
            </mesh>
          ))}
        </group>
      ))}
      <Sparks pos={[8.3, 2.1, -6]} />
      <Sparks pos={[3.2, 2.0, -9.6]} />
      {/* hologram table */}
      <group position={[5.6, 0, -6]}>
        <mesh material={metal} position={[0, 0.45, 0]} userData={{ interact: 'item:ai' }}>
          <cylinderGeometry args={[0.75, 0.8, 0.9, 20]} />
        </mesh>
        <mesh position={[0, 0.91, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.7, 32]} />
          <meshBasicMaterial color="#0a3a36" toneMapped={false} />
        </mesh>
        <Screen id="ai" title="AI & LLM AUTOMATIONS" lines={['> ' + g.ai.items.join('  ·  '), '', '[ PRESS E TO ACCESS ]']} pos={[0, 1.02, 0.55]} rotY={0} desk={false} w={0.9} h={0.32} color="#c4a6ff" />
        <group ref={holo} position={[0, 1.6, 0]} userData={{ interact: 'item:ai' }}>
          <mesh material={holoMat}>
            <icosahedronGeometry args={[0.38, 1]} />
          </mesh>
          <mesh material={holoMat}>
            <torusGeometry args={[0.6, 0.01, 6, 48]} />
          </mesh>
          <mesh material={holoMat}>
            <torusGeometry args={[0.7, 0.01, 6, 48]} />
          </mesh>
        </group>
        <pointLight position={[0, 1.5, 0]} color="#3fd6c4" intensity={3} distance={5} decay={2} />
      </group>
      {['lang', 'mobile', 'backend', 'db', 'cloud', 'tools', 'deploy', 'cs'].map((id) => (
        <Marker key={id} id={id} color="#3fd6c4" />
      ))}
      <Marker id="ai" color="#c4a6ff" />
    </group>
  )
}

// ---------------- ROOM 3: Chamber of Memories (gallery) ----------------
function Frame({ id, pos, rotY }: { id: string; pos: V3; rotY: number }) {
  const exp = experience.find((e) => e.id === id)!
  const tex = useMemo(() => textTex('frame' + id, [exp.role, exp.dates], { title: exp.company, bg: '#1b120c', fg: '#d8cfc4', titleColor: '#e0c48a', font: 'Georgia, serif', border: '#6b4e22', w: 400, h: 500 }), [id])
  const mat = useRef<THREE.MeshStandardMaterial>(null!)
  useFrame((_, dt) => {
    const d = Math.hypot(rt.player.x - pos[0], rt.player.z - pos[2])
    const want = d < 2.6 ? 0.9 : 0.12
    mat.current.emissiveIntensity += (want - mat.current.emissiveIntensity) * Math.min(1, dt * 3)
  })
  return (
    <group position={pos} rotation={[0, rotY, 0]}>
      <mesh material={gold} userData={I(id)}>
        <boxGeometry args={[1.05, 1.3, 0.08]} />
      </mesh>
      <mesh position={[0, 0, 0.045]} userData={I(id)}>
        <planeGeometry args={[0.85, 1.08]} />
        <meshStandardMaterial ref={mat} map={tex} emissiveMap={tex} emissive="#ffe2b0" emissiveIntensity={0.12} roughness={0.8} />
      </mesh>
      {/* brass picture lamp */}
      <mesh material={gold} position={[0, 0.75, 0.12]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.03, 0.03, 0.5, 10]} />
      </mesh>
    </group>
  )
}

function Room3() {
  return (
    <group>
      <RoomLight pos={[-5.5, 3.2, -14]} color="#e0c48a" intensity={1.2} flicker />
      <Frame id="techpro" pos={[-8.85, 1.7, -12.2]} rotY={Math.PI / 2} />
      <Frame id="influence" pos={[-8.85, 1.7, -15.8]} rotY={Math.PI / 2} />
      <Frame id="corizo" pos={[-5.5, 1.7, -17.85]} rotY={0} />
      <Frame id="salesforce" pos={[-5.5, 1.7, -10.15]} rotY={Math.PI} />
      {/* bench */}
      <group position={[-5.5, 0, -14]}>
        <mesh material={cloth} position={[0, 0.45, 0]}>
          <boxGeometry args={[1.8, 0.12, 0.7]} />
        </mesh>
        {[-0.8, 0.8].map((x) => (
          <mesh key={x} material={darkWood} position={[x, 0.2, 0]}>
            <boxGeometry args={[0.1, 0.4, 0.6]} />
          </mesh>
        ))}
      </group>
      {/* covered frames leaning on the wall */}
      <mesh position={[-2.6, 0.7, -16.9]} rotation={[0, -0.6, 0.1]}>
        <boxGeometry args={[0.9, 1.3, 0.05]} />
        <meshStandardMaterial color="#b4aa98" roughness={1} />
      </mesh>
      {['techpro', 'influence', 'corizo', 'salesforce'].map((id) => (
        <Marker key={id} id={id} color="#e0c48a" />
      ))}
    </group>
  )
}

// ---------------- ROOM 4: The Secret Basement ----------------
function Room4() {
  const red = useRef<THREE.PointLight>(null!)
  const shadow = useRef<THREE.Mesh>(null!)
  const st = useRef({ next: 6, show: 0 })
  useFrame((s, dt) => {
    const t = s.clock.elapsedTime
    red.current.intensity = 5 + Math.sin(t * 2.4) * 3
    const S = st.current
    if (useGame.getState().currentRoom === 4 && !useGame.getState().panel) S.next -= dt
    if (S.next <= 0) {
      S.next = 9 + Math.random() * 12
      S.show = 1.1
      audio.whisper({ x: 6.6, y: 1.5, z: -17.8 }, 0.35)
    }
    S.show = Math.max(0, S.show - dt)
    shadow.current.visible = S.show > 0
    shadow.current.position.x = 6.6 + (1.1 - S.show) * 0.6
  })
  const p = Object.fromEntries(projects.map((x) => [x.id, x]))
  return (
    <group>
      <pointLight ref={red} position={[5.5, 3.2, -14]} color="#dc143c" intensity={6} distance={10} decay={2} />
      <mesh position={[5.5, 3.45, -14]}>
        <boxGeometry args={[0.3, 0.12, 0.3]} />
        <meshBasicMaterial color="#ff2040" toneMapped={false} />
      </mesh>
      <Screen id="rayzokart" title={p.rayzokart.name} lines={[p.rayzokart.tagline, p.rayzokart.stack.join(' · '), '[ BOOT — PRESS E ]']} pos={[4.4, 1.45, -17.75]} rotY={0} color="#ff4a5c" />
      <Screen id="voting" title={p.voting.name.toUpperCase()} lines={[p.voting.tagline, p.voting.stack.join(' · '), '[ BOOT — PRESS E ]']} pos={[6.6, 1.45, -17.75]} rotY={0} color="#ff4a5c" />
      <Screen id="calculator" title={p.calculator.name.toUpperCase()} lines={[p.calculator.tagline, p.calculator.stack.join(' · '), '[ BOOT — PRESS E ]']} pos={[8.75, 1.45, -14]} rotY={-Math.PI / 2} color="#ff4a5c" />
      {/* ghostly silhouette that passes behind the monitors */}
      <mesh ref={shadow} position={[6.6, 1.55, -17.86]} visible={false}>
        <planeGeometry args={[0.45, 1.5]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.85} />
      </mesh>
      {/* cables */}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[3 + i * 1.3, 0.03, -16.5 + (i % 2) * 0.6]} rotation={[0, 0.3 * i, Math.PI / 2]}>
          <torusGeometry args={[0.6 + i * 0.1, 0.02, 6, 24, Math.PI]} />
          <meshStandardMaterial color="#0c0c0c" roughness={0.6} />
        </mesh>
      ))}
      {/* server rack + crates */}
      <mesh material={metal} position={[2.6, 1, -10.6]}>
        <boxGeometry args={[0.8, 2, 0.8]} />
      </mesh>
      {[0, 1, 2, 3, 4, 5].map((k) => (
        <mesh key={k} position={[3.01, 0.4 + k * 0.28, -10.6]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[0.6, 0.03]} />
          <meshBasicMaterial color={k % 3 ? '#1aff6a' : '#ff2040'} toneMapped={false} />
        </mesh>
      ))}
      <mesh material={darkWood} position={[8.3, 0.35, -10.8]} rotation={[0, 0.3, 0]}>
        <boxGeometry args={[0.7, 0.7, 0.7]} />
      </mesh>
      {['rayzokart', 'voting', 'calculator'].map((id) => (
        <Marker key={id} id={id} color="#ff4a5c" />
      ))}
    </group>
  )
}

// ---------------- ROOM 5: Hall of Glory ----------------
function Trophy({ pos, kind = 'cup' }: { pos: V3; kind?: 'cup' | 'medal' | 'star' }) {
  return (
    <group position={pos}>
      {kind === 'cup' && (
        <>
          <mesh material={gold} position={[0, 0.05, 0]}>
            <cylinderGeometry args={[0.07, 0.09, 0.08, 12]} />
          </mesh>
          <mesh material={gold} position={[0, 0.15, 0]}>
            <cylinderGeometry args={[0.015, 0.015, 0.14, 8]} />
          </mesh>
          <mesh material={gold} position={[0, 0.29, 0]}>
            <cylinderGeometry args={[0.1, 0.04, 0.16, 16, 1, true]} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} material={gold} position={[s * 0.1, 0.29, 0]} rotation={[0, 0, Math.PI / 2]}>
              <torusGeometry args={[0.04, 0.008, 6, 12, Math.PI]} />
            </mesh>
          ))}
        </>
      )}
      {kind === 'medal' && (
        <>
          <mesh position={[0, 0.25, 0]}>
            <boxGeometry args={[0.05, 0.2, 0.005]} />
            <meshStandardMaterial color="#8B0000" />
          </mesh>
          <mesh material={gold} position={[0, 0.12, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.06, 0.06, 0.01, 20]} />
          </mesh>
        </>
      )}
      {kind === 'star' && (
        <mesh material={gold} position={[0, 0.2, 0]}>
          <octahedronGeometry args={[0.12, 0]} />
        </mesh>
      )}
    </group>
  )
}

function Cabinet({ id, z, kind }: { id: string; z: number; kind: 'cup' | 'medal' | 'star' }) {
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#a8b8c8', transparent: true, opacity: 0.18, roughness: 0.1, metalness: 0.3, depthWrite: false }), [])
  return (
    <group position={[-8.55, 0, z]}>
      <mesh material={darkWood} position={[0, 0.4, 0]}>
        <boxGeometry args={[0.6, 0.8, 1.6]} />
      </mesh>
      <mesh material={glass} position={[0, 1.35, 0]} userData={I(id)}>
        <boxGeometry args={[0.58, 1.1, 1.55]} />
      </mesh>
      <mesh material={darkWood} position={[0, 1.93, 0]}>
        <boxGeometry args={[0.62, 0.06, 1.62]} />
      </mesh>
      <Trophy pos={[0, 0.82, -0.35]} kind={kind} />
      <Trophy pos={[0, 0.82, 0.35]} kind="medal" />
    </group>
  )
}

function Certificate({ id, pos, rotY, title, line }: { id: string; pos: V3; rotY: number; title: string; line: string }) {
  const tex = useMemo(() => textTex('cert' + id, [line], { title: 'Certificate', bg: '#d9ccb0', fg: '#3a2a1a', titleColor: '#6b1010', font: 'Georgia, serif', border: '#8a6a2a', w: 512, h: 360 }), [id])
  return (
    <group position={pos} rotation={[0, rotY, 0]}>
      <mesh material={gold} userData={I(id)}>
        <boxGeometry args={[1.0, 0.75, 0.05]} />
      </mesh>
      <mesh position={[0, 0, 0.03]} userData={I(id)}>
        <planeGeometry args={[0.9, 0.64]} />
        <meshStandardMaterial map={tex} roughness={1} />
      </mesh>
    </group>
  )
}

function TrophySpot() {
  const target = useMemo(() => {
    const o = new THREE.Object3D()
    o.position.set(-5.5, 0, -22)
    return o
  }, [])
  return (
    <>
      <primitive object={target} />
      <spotLight position={[-5.5, 3.5, -22]} target={target} color="#ffe2a8" intensity={14} angle={0.35} penumbra={0.5} distance={6} decay={2} />
    </>
  )
}

function Room5() {
  const floating = useRef<THREE.Group>(null!)
  useFrame((s) => {
    const t = s.clock.elapsedTime
    floating.current.rotation.y = t * 0.6
    floating.current.position.y = 1.35 + Math.sin(t * 1.2) * 0.08
  })
  const a = Object.fromEntries(achievements.map((x) => [x.id, x]))
  return (
    <group>
      <RoomLight pos={[-5.5, 3.2, -22]} color="#e8b84a" intensity={2.4} flicker />
      <Cabinet id="sih" z={-19.6} kind="star" />
      <Cabinet id="hackathons" z={-22} kind="cup" />
      <Cabinet id="scintillations" z={-24.4} kind="cup" />
      <Certificate id="fresher" pos={[-5.5, 1.6, -25.85]} rotY={0} title={a.fresher.title} line={a.fresher.title} />
      <Certificate id="dance" pos={[-5.5, 1.6, -18.15]} rotY={Math.PI} title={a.dance.title} line={a.dance.title} />
      {/* pedestal with floating trophy under a spotlight */}
      <mesh material={darkWood} position={[-5.5, 0.5, -22]}>
        <cylinderGeometry args={[0.35, 0.42, 1, 16]} />
      </mesh>
      <group ref={floating} position={[-5.5, 1.35, -22]} scale={1.8}>
        <Trophy pos={[0, 0, 0]} kind="cup" />
      </group>
      <TrophySpot />
      {['sih', 'hackathons', 'scintillations', 'fresher', 'dance'].map((id) => (
        <Marker key={id} id={id} color="#e8b84a" />
      ))}
    </group>
  )
}

// ---------------- ROOM 6: The Haunted Library ----------------
function Shelf({ pos, rotY, len }: { pos: V3; rotY: number; len: number }) {
  const books = useMemo(() => {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.9 }), 260)
    const m = new THREE.Matrix4()
    const c = new THREE.Color()
    let n = 0
    const palette = ['#4a1214', '#2c1d12', '#1c2a22', '#3a2a14', '#22161e', '#5a3a1a', '#16202a']
    for (let row = 0; row < 5; row++) {
      let x = -len / 2 + 0.05
      while (x < len / 2 - 0.08 && n < 260) {
        const w = 0.04 + Math.random() * 0.05
        const h = 0.24 + Math.random() * 0.12
        if (Math.random() < 0.06) {
          x += 0.12
          continue
        }
        m.compose(new THREE.Vector3(x + w / 2, 0.25 + row * 0.45 + h / 2, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, (Math.random() - 0.5) * 0.08)), new THREE.Vector3(w, h, 0.22))
        mesh.setMatrixAt(n, m)
        mesh.setColorAt(n, c.set(palette[Math.floor(Math.random() * palette.length)]))
        n++
        x += w + 0.005
      }
    }
    mesh.count = n
    return mesh
  }, [len])
  return (
    <group position={pos} rotation={[0, rotY, 0]}>
      <mesh material={darkWood} position={[0, 1.2, -0.14]}>
        <boxGeometry args={[len, 2.4, 0.05]} />
      </mesh>
      {[0, 1, 2, 3, 4, 5].map((r) => (
        <mesh key={r} material={darkWood} position={[0, 0.22 + r * 0.45, 0]}>
          <boxGeometry args={[len, 0.04, 0.32]} />
        </mesh>
      ))}
      <primitive object={books} />
    </group>
  )
}

function Book({ id, pos, glow }: { id: string; pos: V3; glow: string }) {
  const ref = useRef<THREE.Group>(null!)
  useFrame((s) => {
    const t = s.clock.elapsedTime
    ref.current.position.y = pos[1] + Math.sin(t * 1.5 + pos[0]) * 0.04
  })
  return (
    <group>
      <mesh material={darkWood} position={[pos[0], 0.45, pos[2]]}>
        <cylinderGeometry args={[0.12, 0.2, 0.9, 8]} />
      </mesh>
      <group ref={ref} position={pos} rotation={[-0.5, 0, 0]}>
        <mesh userData={I(id)}>
          <boxGeometry args={[0.36, 0.05, 0.28]} />
          <meshStandardMaterial color="#3a1a0c" emissive={glow} emissiveIntensity={0.6} />
        </mesh>
        <mesh position={[0, 0.03, 0]} userData={I(id)}>
          <boxGeometry args={[0.34, 0.02, 0.26]} />
          <meshStandardMaterial color="#e8dcc0" emissive={glow} emissiveIntensity={0.3} />
        </mesh>
      </group>
    </group>
  )
}

function FlyingBooks() {
  const g = useRef<THREE.Group>(null!)
  useFrame((s) => {
    const t = s.clock.elapsedTime
    g.current.children.forEach((c, i) => {
      const a = t * (0.25 + i * 0.03) + i * 1.3
      c.position.set(5.6 + Math.cos(a) * (1.4 + i * 0.15), 2.3 + Math.sin(t * 0.8 + i) * 0.3, -22 + Math.sin(a) * (1.4 + i * 0.15))
      c.rotation.set(Math.sin(t + i) * 0.4, -a, Math.sin(t * 2 + i) * 0.3)
    })
  })
  return (
    <group ref={g}>
      {Array.from({ length: 6 }).map((_, i) => (
        <mesh key={i}>
          <boxGeometry args={[0.28, 0.04, 0.2]} />
          <meshStandardMaterial color={['#4a1214', '#2c1d12', '#3a2a14'][i % 3]} />
        </mesh>
      ))}
    </group>
  )
}

function Room6() {
  return (
    <group>
      <RoomLight pos={[5.5, 3.1, -22]} color="#d99a4e" intensity={1.6} flicker />
      <Shelf pos={[8.68, 0, -22]} rotY={-Math.PI / 2} len={7.4} />
      <Shelf pos={[5.3, 0, -25.68]} rotY={0} len={6} />
      <Shelf pos={[5.3, 0, -18.32]} rotY={Math.PI} len={6} />
      <Book id="btech" pos={[5.6, 1.05, -21.2]} glow="#ffcf6a" />
      <Book id="xii" pos={[4.1, 1.05, -23.4]} glow="#d99a4e" />
      <Book id="x" pos={[7.1, 1.05, -23.4]} glow="#d99a4e" />
      <Candle pos={[5.2, 0.9, -21.2]} light />
      <Candle pos={[3.0, 0, -19.0]} />
      <Candle pos={[8.0, 0, -25.0]} />
      <FlyingBooks />
      {['btech', 'xii', 'x'].map((id) => (
        <Marker key={id} id={id} color="#ffcf6a" />
      ))}
    </group>
  )
}

// ---------------- ROOM 7: The Cursed Archive ----------------
function Chest() {
  const lid = useRef<THREE.Group>(null!)
  const glow = useRef<THREE.PointLight>(null!)
  useFrame((_, dt) => {
    const open = !!useGame.getState().doors['chest']
    const target = open ? -1.9 : 0
    lid.current.rotation.x += (target - lid.current.rotation.x) * Math.min(1, dt * 2.5)
    glow.current.intensity = -lid.current.rotation.x * 2.5
  })
  const band = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2a2018', metalness: 0.8, roughness: 0.4 }), [])
  return (
    <group position={[-7.5, 0, -30]} rotation={[0, Math.PI / 2, 0]}>
      <mesh material={wood} position={[0, 0.3, 0]} userData={I('chest')}>
        <boxGeometry args={[1.1, 0.6, 0.7]} />
      </mesh>
      {[-0.35, 0.35].map((x) => (
        <mesh key={x} material={band} position={[x, 0.3, 0]}>
          <boxGeometry args={[0.06, 0.62, 0.72]} />
        </mesh>
      ))}
      <group ref={lid} position={[0, 0.6, -0.35]}>
        <mesh material={wood} position={[0, 0.08, 0.35]} userData={I('chest')}>
          <boxGeometry args={[1.1, 0.16, 0.7]} />
        </mesh>
        <mesh material={band} position={[0, 0.08, 0.71]}>
          <boxGeometry args={[0.16, 0.14, 0.03]} />
        </mesh>
      </group>
      {/* glowing resume inside */}
      <mesh position={[0, 0.55, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.6, 0.45]} />
        <meshBasicMaterial color="#ffd0c0" toneMapped={false} />
      </mesh>
      <pointLight ref={glow} position={[0, 1, 0]} color="#ff4a3a" intensity={0} distance={4} decay={2} />
    </group>
  )
}

function Room7() {
  return (
    <group>
      <RoomLight pos={[-5.5, 3.1, -30]} color="#b0122a" intensity={4} flicker />
      <Chest />
      {/* filing shelves and stacks of documents */}
      {[-27, -33].map((z) => (
        <group key={z} position={[-5.5, 0, z + (z > -30 ? -0.6 : 0.6)]}>
          <mesh material={darkWood} position={[0, 1.1, 0]}>
            <boxGeometry args={[3.5, 2.2, 0.4]} />
          </mesh>
          {[0, 1, 2, 3].map((r) => (
            <mesh key={r} material={paper} position={[0, 0.35 + r * 0.5, 0.1]}>
              <boxGeometry args={[3.2, 0.12, 0.3]} />
            </mesh>
          ))}
        </group>
      ))}
      {[[-3.4, -29], [-3.8, -31.5], [-6.6, -32.2]].map(([x, z], i) => (
        <mesh key={i} material={paper} position={[x, 0.08 + i * 0.03, z]} rotation={[0, i, 0]}>
          <boxGeometry args={[0.45, 0.16 + i * 0.06, 0.32]} />
        </mesh>
      ))}
      <Candle pos={[-8.4, 0, -28.4]} />
      <Candle pos={[-8.5, 0, -31.6]} />
      <Marker id="chest" color="#ff4a3a" />
    </group>
  )
}

// ---------------- ROOM 8: The Final Escape ----------------
function Room8() {
  return (
    <group>
      <Candle pos={[-3.3, 0, -40]} light />
      <Candle pos={[3.3, 0, -47]} />
      <Candle pos={[3.2, 0, -40.2]} />
      <Marker id="escape" color="#9bafc9" />
    </group>
  )
}

export function Rooms() {
  return (
    <group>
      <Room1 />
      <Room2 />
      <Room3 />
      <Room4 />
      <Room5 />
      <Room6 />
      <Room7 />
      <Room8 />
    </group>
  )
}

export const educationIds = education.map((e) => e.id)
