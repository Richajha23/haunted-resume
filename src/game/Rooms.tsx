import * as THREE from 'three'
import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { items, Item, roomDefs, roomAt } from './layout'
import { rt, bus } from './runtime'
import { textTex, softDot, rugTex, worldBox } from './textures'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { VLight } from './lights'
import { Prop } from './Props'
import { Candle, MirrorGlass, paintingTex } from './Decor'
import { pbr } from './pbr'
import { RoundedBox, useGLTF } from '@react-three/drei'
import { audio } from './audio'
import { haunt } from './Spirits'
import { RockingChair } from './Furniture'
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
  return <VLight pos={pos} color={color} intensity={intensity} distance={distance} flicker={flicker} />
}

const darkWood = pbr('dark_wooden_planks', { color: '#6a5140', normal: 0.7 })
const metal = new THREE.MeshStandardMaterial({ color: '#33373a', roughness: 0.5, metalness: 0.55 })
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
        // where there is a real reflection, someone real is standing in it (Spirits.tsx)
        if (haunt(Math.random() < 0.7 ? 'girl' : 'widow', 'mirror')) return
        ghostMat.opacity = 0.55
        audio.whisper({ x: -5.5, y: 1.4, z: -9.7 }, 0.6)
        setTimeout(() => (ghostMat.opacity = 0), 650)
      }),
    [],
  )
  return (
    <group>
      <RoomLight pos={[-5.5, 3.1, -6]} color="#c98a3c" intensity={3} flicker />
      <Prop name="GothicBed_01" pos={[-7.75, 0, -4.05]} rot={[0, Math.PI / 2, 0]} scale={1.1} tint="#a89a8c" />
      {/* nightstand + diary */}
      <group position={[-8.55, 0, -5.85]}>
        <Prop name="ClassicNightstand_01" rot={[0, Math.PI / 2, 0]} scale={[1, 0.95, 1]} />
        <mesh position={[0, 0.7, 0]} rotation={[0, 0.3, 0]} userData={I('diary')}>
          <boxGeometry args={[0.24, 0.06, 0.32]} />
          <meshStandardMaterial color="#4a0f12" roughness={0.6} emissive="#3a0000" emissiveIntensity={0.4} />
        </mesh>
        <Candle pos={[0.18, 0.66, 0.18]} light />
      </group>
      {/* dresser with old photographs */}
      <group position={[-3.55, 0, -2.35]}>
        <Prop name="GothicCommode_01" rot={[0, Math.PI, 0]} scale={[1.25, 0.83, 0.9]} />
        {[-0.6, -0.1, 0.45].map((x, i) => (
          <group key={i} position={[x, 1.15, 0]} rotation={[0.15, Math.PI + (i - 1) * 0.2, 0]}>
            <mesh material={gold}>
              <boxGeometry args={[0.24, 0.3, 0.02]} />
            </mesh>
            <mesh position={[0, 0, -0.012]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[0.19, 0.24]} />
              <meshStandardMaterial map={paintingTex(['9', '21', '27'][i])} />
            </mesh>
          </group>
        ))}
        <Candle pos={[0.8, 1.0, 0.05]} />
        <Candle pos={[0.7, 1.0, -0.05]} />
      </group>
      {/* antique mirror on the north wall */}
      <group position={[-5.5, 1.45, -9.86]}>
        <Prop name="ornate_mirror_01" pos={[0, 0.12, 0]} scale={[2.75, 3.0, 2]} />
        <group position={[0, 0, 0.05]}>
          <MirrorGlass w={0.96} h={1.62} room={1} interact="item:mirror" />
        </group>
        {/* crack lines */}
        {[0.4, -0.7, 1.4].map((r, i) => (
          <mesh key={i} position={[0.15 - i * 0.12, 0.2 - i * 0.2, 0.054]} rotation={[0, 0, r]}>
            <planeGeometry args={[0.004, 0.55]} />
            <meshBasicMaterial color="#9aa3aa" transparent opacity={0.5} />
          </mesh>
        ))}
        {/* the reflection that is not yours */}
        <mesh ref={mirrorGhost} material={ghostMat} position={[0.18, -0.15, 0.058]}>
          <planeGeometry args={[0.32, 1.1]} />
        </mesh>
      </group>
      <Prop name="GothicCabinet_01" pos={[-3.2, 0, -9.35]} scale={0.9} />
      <RockingChair id="bedroom" />
      <mesh rotation={[-Math.PI / 2, 0, 0.12]} position={[-5.4, 0.006, -6.2]} receiveShadow>
        <planeGeometry args={[2.2, 3.6]} />
        <meshStandardMaterial map={rugTex()} roughness={1} />
      </mesh>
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
        <Prop name="metal_office_desk" pos={[0, -pos[1], 0.36]} scale={[0.93, 1.02, 0.85]} tint="#9aa39c" />
      )}
      {desk && (
        <mesh material={metal} position={[0, -h / 2 - 0.16, -0.05]}>
          <boxGeometry args={[0.2, 0.3, 0.07]} />
        </mesh>
      )}
      {desk && (
        <group position={[0, 0.82 - pos[1], 0.42]}>
          <RoundedBox args={[0.46, 0.035, 0.17]} radius={0.012} material={metal} castShadow />
          {[0, 1, 2, 3].map((k) => (
            <mesh key={k} position={[0, 0.022, -0.055 + k * 0.035]}>
              <boxGeometry args={[k === 3 ? 0.2 : 0.42, 0.012, 0.026]} />
              <meshStandardMaterial color="#6d6a60" roughness={0.8} />
            </mesh>
          ))}
        </group>
      )}
      <RoundedBox args={[w + 0.14, h + 0.14, 0.13]} radius={0.035} position={[0, 0, -0.072]} material={metal} userData={I(id)} castShadow />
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
          <RoundedBox args={[0.6, 2.2, 1.3]} radius={0.03} position={[8.6, 1.1, i === 0 ? -7.6 : -4.4]} material={metal} castShadow receiveShadow />
          {[0.28, 0.42, 0.56, 0.7, 1.98, 2.06].map((y) => (
            <mesh key={y} position={[8.297, y, (i === 0 ? -7.6 : -4.4) + 0.2]}>
              <boxGeometry args={[0.012, 0.03, 0.72]} />
              <meshStandardMaterial color="#0b0c0d" roughness={0.9} />
            </mesh>
          ))}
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
        <VLight pos={[0, 1.5, 0]} color="#3fd6c4" intensity={3} distance={5} />
      </group>
      <Prop name="vintage_microscope" pos={[4.6, 0.81, -9.2]} rot={[0, 0.5, 0]} />
      <Prop name="vintage_microscope" pos={[6.6, 0.81, -2.75]} rot={[0, 2.6, 0]} />
      <Prop name="Television_01" pos={[2.65, 0, -9.35]} rot={[0, 0.5, 0]} />
      <Prop name="wheelchair_01" pos={[3.0, 0, -7.6]} rot={[0, 2.1, 0]} scale={0.95} />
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
      <Prop name="hanging_picture_frame_01" scale={[1.75, 1.58, 3]} tint="#d8b878" interact={`item:${id}`} />
      <mesh position={[0, 0, 0.048]} userData={I(id)}>
        <planeGeometry args={[0.86, 1.12]} />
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
      {/* a long table where the family sorted its photographs */}
      <Prop name="WoodenTable_01" pos={[-5.5, 0, -14]} scale={[1, 1, 1.05]} tint="#b59a86" />
      <Prop name="marble_bust_01" pos={[-6.05, 0.55, -14]} rot={[0, 0.6, 0]} scale={0.8} tint="#b9b2a6" />
      <Candle pos={[-5.1, 0.55, -13.95]} light />
      <Candle pos={[-4.92, 0.55, -14.1]} scale={0.7} />
      <Prop name="book_encyclopedia_set_01" pos={[-5.75, 0.55, -14.1]} rot={[0, 0.2, 0]} />
      <Prop name="ArmChair_01" pos={[-2.85, 0, -17.1]} rot={[0, -0.75, 0]} scale={0.95} tint="#8d7f78" />
      <Prop name="hanging_picture_frame_01" pos={[-8.72, 0.62, -17.55]} rot={[-0.16, Math.PI / 2 - 0.35, 0]} scale={[1.6, 1.4, 2]} tint="#a08a60" />
      <Prop name="fancy_picture_frame_01" pos={[-3.0, 0.36, -10.32]} rot={[0.2, Math.PI, 0]} scale={1.5} />
      {['techpro', 'influence', 'corizo', 'salesforce'].map((id) => (
        <Marker key={id} id={id} color="#e0c48a" />
      ))}
    </group>
  )
}

// ---------------- ROOM 4: The Secret Basement ----------------
function Room4() {
  const red = useRef(6)
  const st = useRef({ next: 6, show: 0 })
  useFrame((s, dt) => {
    const t = s.clock.elapsedTime
    red.current = 5 + Math.sin(t * 2.4) * 3
    const S = st.current
    if (useGame.getState().currentRoom === 4 && !useGame.getState().panel) S.next -= dt
    if (S.next <= 0) {
      S.next = 9 + Math.random() * 12
      audio.whisper({ x: 6.6, y: 1.5, z: -17.8 }, 0.35)
    }
  })
  const p = Object.fromEntries(projects.map((x) => [x.id, x]))
  return (
    <group>
      <VLight pos={[5.5, 3.2, -14]} color="#dc143c" intensity={6} distance={10} live={() => red.current} />
      <mesh position={[5.5, 3.45, -14]}>
        <boxGeometry args={[0.3, 0.12, 0.3]} />
        <meshBasicMaterial color="#ff2040" toneMapped={false} />
      </mesh>
      <Screen id="rayzokart" title={p.rayzokart.name} lines={[p.rayzokart.tagline, p.rayzokart.stack.join(' · '), '[ BOOT — PRESS E ]']} pos={[4.4, 1.45, -17.75]} rotY={0} color="#ff4a5c" />
      <Screen id="voting" title={p.voting.name.toUpperCase()} lines={[p.voting.tagline, p.voting.stack.join(' · '), '[ BOOT — PRESS E ]']} pos={[6.6, 1.45, -17.75]} rotY={0} color="#ff4a5c" />
      <Screen id="calculator" title={p.calculator.name.toUpperCase()} lines={[p.calculator.tagline, p.calculator.stack.join(' · '), '[ BOOT — PRESS E ]']} pos={[8.75, 1.45, -14]} rotY={-Math.PI / 2} color="#ff4a5c" />
      {/* cables */}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[3 + i * 1.3, 0.03, -16.5 + (i % 2) * 0.6]} rotation={[0, 0.3 * i, Math.PI / 2]}>
          <torusGeometry args={[0.6 + i * 0.1, 0.02, 6, 24, Math.PI]} />
          <meshStandardMaterial color="#0c0c0c" roughness={0.6} />
        </mesh>
      ))}
      {/* server rack + crates */}
      <RoundedBox args={[0.8, 2, 0.8]} radius={0.025} position={[2.6, 1, -10.6]} material={metal} castShadow />
      {Array.from({ length: 6 }).map((_, k) => (
        <mesh key={'u' + k} position={[3.002, 0.4 + k * 0.28, -10.6]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[0.7, 0.24]} />
          <meshStandardMaterial color={k % 2 ? '#15181a' : '#1d2124'} roughness={0.6} metalness={0.4} />
        </mesh>
      ))}
      {[0, 1, 2, 3, 4, 5].map((k) => (
        <mesh key={k} position={[3.01, 0.4 + k * 0.28, -10.6]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[0.6, 0.03]} />
          <meshBasicMaterial color={k % 3 ? '#1aff6a' : '#ff2040'} toneMapped={false} />
        </mesh>
      ))}
      <Prop name="SchoolDesk_01" pos={[8.1, 0, -11.0]} rot={[0, -0.9, 0]} />
      <Prop name="Television_01" pos={[7.0, 0, -10.6]} rot={[0, 0.2, 0]} />
      <Prop name="Television_01" pos={[7.02, 0.45, -10.6]} rot={[0, -0.25, 0.02]} scale={0.95} />
      <Prop name="Television_01" pos={[6.3, 0, -10.55]} rot={[0, -0.3, 0]} scale={1.05} />
      {['rayzokart', 'voting', 'calculator'].map((id) => (
        <Marker key={id} id={id} color="#ff4a5c" />
      ))}
    </group>
  )
}

// ---------------- ROOM 5: Hall of Glory ----------------
const V2 = (a: number[][]) => a.map(([x, y]) => new THREE.Vector2(x, y))
const cupGeo = new THREE.LatheGeometry(V2([[0, 0], [0.075, 0], [0.078, 0.012], [0.07, 0.022], [0.05, 0.03], [0.022, 0.05], [0.014, 0.075], [0.022, 0.092], [0.024, 0.1], [0.014, 0.112], [0.02, 0.13], [0.052, 0.155], [0.082, 0.2], [0.093, 0.255], [0.096, 0.3], [0.104, 0.312], [0.1, 0.318], [0.09, 0.3], [0.076, 0.21], [0.04, 0.16], [0, 0.15]]), 40)
const handleGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.088, 0.285], [0.13, 0.3], [0.152, 0.262], [0.135, 0.21], [0.1, 0.19], [0.072, 0.182]].map(([x, y]) => new THREE.Vector3(x, y, 0))), 28, 0.0075, 10)
const starGeo = (() => {
  const sh = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2, q = i % 2 ? 0.045 : 0.11
    i ? sh.lineTo(Math.cos(a) * q, Math.sin(a) * q) : sh.moveTo(Math.cos(a) * q, Math.sin(a) * q)
  }
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.016, bevelSize: 0.014, bevelSegments: 3 })
  return g.translate(0, 0.27, -0.006)
})()
const plinth = new THREE.MeshStandardMaterial({ color: '#16110f', roughness: 0.25, metalness: 0.1 })
function Trophy({ pos, kind = 'cup' }: { pos: V3; kind?: 'cup' | 'medal' | 'star' }) {
  return (
    <group position={pos}>
      {kind !== 'medal' && (
        <mesh material={plinth} position={[0, 0.025, 0]} castShadow>
          <cylinderGeometry args={[0.088, 0.1, 0.05, 32]} />
        </mesh>
      )}
      {kind === 'cup' && (
        <group position={[0, 0.05, 0]}>
          <mesh geometry={cupGeo} material={gold} castShadow />
          <mesh geometry={handleGeo} material={gold} />
          <mesh geometry={handleGeo} material={gold} rotation={[0, Math.PI, 0]} />
        </group>
      )}
      {kind === 'medal' && (
        <group rotation={[-0.12, Math.PI / 2, 0]}>
          <mesh position={[0, 0.25, 0]}>
            <boxGeometry args={[0.045, 0.2, 0.004]} />
            <meshStandardMaterial color="#6d0d10" roughness={0.8} />
          </mesh>
          <mesh material={gold} position={[0, 0.12, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.058, 0.058, 0.009, 36]} />
          </mesh>
          <mesh material={gold} position={[0, 0.12, 0]}>
            <torusGeometry args={[0.055, 0.0055, 8, 36]} />
          </mesh>
        </group>
      )}
      {kind === 'star' && (
        <group rotation={[0, Math.PI / 2, 0]}>
          <mesh material={gold} position={[0, 0.11, 0]}>
            <cylinderGeometry args={[0.01, 0.018, 0.13, 14]} />
          </mesh>
          <mesh geometry={starGeo} material={gold} castShadow />
        </group>
      )}
    </group>
  )
}

/** panelled base, corner posts and a moulded cornice around the glass */
const cabinetGeo = (() => {
  const g: THREE.BufferGeometry[] = []
  const b = (w: number, h: number, d: number, x: number, y: number, z: number) => g.push(worldBox(w, h, d, 1.4).translate(x, y, z))
  b(0.58, 0.7, 1.58, 0, 0.42, 0)
  b(0.64, 0.1, 1.66, 0, 0.05, 0)
  b(0.66, 0.05, 1.68, 0, 0.79, 0)
  for (const z of [-0.39, 0.39]) {
    b(0.02, 0.5, 0.62, 0.297, 0.43, z)
    b(0.02, 0.38, 0.5, 0.309, 0.43, z)
  }
  for (const z of [-0.79, 0, 0.79]) b(0.05, 1.12, 0.05, 0.28, 1.36, z)
  for (const z of [-0.79, 0.79]) b(0.05, 1.12, 0.05, -0.28, 1.36, z)
  b(0.02, 1.12, 1.55, -0.29, 1.36, 0)
  b(0.62, 0.07, 1.64, 0, 1.94, 0)
  b(0.7, 0.05, 1.74, 0, 2.0, 0)
  b(0.5, 0.02, 1.5, 0, 1.36, 0)
  return mergeGeometries(g)!
})()

function Cabinet({ id, z, kind }: { id: string; z: number; kind: 'cup' | 'medal' | 'star' }) {
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#a8b8c8', transparent: true, opacity: 0.18, roughness: 0.1, metalness: 0.3, depthWrite: false }), [])
  return (
    <group position={[-8.55, 0, z]}>
      <mesh material={darkWood} geometry={cabinetGeo} castShadow receiveShadow />
      <mesh material={glass} position={[0, 1.35, 0]} userData={I(id)}>
        <boxGeometry args={[0.58, 1.1, 1.55]} />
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
      <Prop name="hanging_picture_frame_01" rot={[0, 0, Math.PI / 2]} scale={[1.36, 1.24, 2]} tint="#d8b878" interact={`item:${id}`} />
      <mesh position={[0, 0, 0.036]} userData={I(id)}>
        <planeGeometry args={[0.86, 0.62]} />
        <meshStandardMaterial map={tex} roughness={1} />
      </mesh>
    </group>
  )
}

const marble = pbr('damaged_plaster', { color: '#b8b0a4', normal: 0.35, roughness: 0.6 })
const columnGeo = new THREE.LatheGeometry(V2([[0, 0], [0.42, 0], [0.42, 0.08], [0.38, 0.1], [0.39, 0.14], [0.33, 0.18], [0.27, 0.24], [0.25, 0.5], [0.26, 0.76], [0.31, 0.83], [0.36, 0.86], [0.36, 0.9], [0.41, 0.92], [0.41, 1], [0, 1]]), 36)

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
      <mesh geometry={columnGeo} material={marble} position={[-5.5, 0, -22]} scale={[1, 1, 1]} castShadow receiveShadow />
      <Prop name="GothicCommode_01" pos={[-2.5, 0, -25.4]} rot={[0, -Math.PI / 2 - 0.4, 0]} scale={0.9} tint="#a8988a" />
      <Prop name="vintage_grandfather_clock_01" pos={[-2.5, 0, -18.55]} rot={[0, -Math.PI / 2 - 0.5, 0]} scale={0.95} />
      <group ref={floating} position={[-5.5, 1.35, -22]} scale={1.8}>
        <Trophy pos={[0, 0, 0]} kind="cup" />
      </group>
      <VLight pos={[-5.5, 2.9, -22]} color="#ffe2a8" intensity={7} distance={5} />
      {['sih', 'hackathons', 'scintillations', 'fresher', 'dance'].map((id) => (
        <Marker key={id} id={id} color="#e8b84a" />
      ))}
    </group>
  )
}

const SHELF_Y = [0.12, 0.55, 0.98, 1.4, 1.82]

// ---------------- ROOM 6: The Haunted Library ----------------
function Shelf({ pos, rotY, units, wide = 1 }: { pos: V3; rotY: number; units: number; wide?: number }) {
  const W = 1.38 * wide
  const books = useMemo(() => {
    const spine = new THREE.BoxGeometry(1, 1, 1)
    const mesh = new THREE.InstancedMesh(spine, new THREE.MeshStandardMaterial({ roughness: 0.78 }), units * 170)
    const m = new THREE.Matrix4(), c = new THREE.Color(), q = new THREE.Quaternion(), e = new THREE.Euler()
    let n = 0
    const palette = ['#4a1214', '#2c1d12', '#1c2a22', '#3a2a14', '#2a1a24', '#5a3a1a', '#16202a', '#6a5a3a', '#201510']
    for (let k = 0; k < units; k++) {
      const x0 = (k - (units - 1) / 2) * W
      for (const y of SHELF_Y) {
        let x = x0 - W / 2 + 0.09
        const end = x0 + W / 2 - 0.09
        while (x < end - 0.05 && n < units * 170) {
          if (Math.random() < 0.09) {
            x += 0.08 + Math.random() * 0.14
            continue
          }
          const w = 0.026 + Math.random() * 0.036, h = 0.2 + Math.random() * 0.1, d = 0.15 + Math.random() * 0.05
          const lean = Math.random() < 0.12 ? 0.16 : (Math.random() - 0.5) * 0.02
          mesh.setMatrixAt(n, m.compose(new THREE.Vector3(x + w / 2, y + h / 2, 0.02 + Math.random() * 0.03), q.setFromEuler(e.set(0, 0, lean)), new THREE.Vector3(w, h, d)))
          mesh.setColorAt(n++, c.set(palette[Math.floor(Math.random() * palette.length)]).multiplyScalar(0.7 + Math.random() * 0.6))
          x += w + 0.002 + Math.abs(lean) * 0.3
        }
      }
    }
    mesh.count = n
    mesh.receiveShadow = true
    return mesh
  }, [units, W])
  return (
    <group position={pos} rotation={[0, rotY, 0]}>
      {Array.from({ length: units }).map((_, k) => (
        <Prop key={k} name="wooden_bookshelf_worn" pos={[(k - (units - 1) / 2) * W, 0, 0]} scale={[wide, 1.12, 0.86]} tint="#a08c7c" shadow={false} />
      ))}
      <primitive object={books} />
    </group>
  )
}

const lecternGeo = new THREE.LatheGeometry(V2([[0, 0], [0.24, 0], [0.24, 0.05], [0.17, 0.09], [0.07, 0.14], [0.05, 0.3], [0.075, 0.36], [0.05, 0.42], [0.045, 0.7], [0.09, 0.78], [0.2, 0.84], [0.21, 0.88], [0, 0.88]]), 24)
/** two swelling pages meeting at the spine */
const openBookGeo = (() => {
  const g = new THREE.PlaneGeometry(0.44, 0.3, 40, 1).rotateX(-Math.PI / 2)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const u = Math.abs(p.getX(i)) / 0.22
    p.setY(i, 0.004 + 0.045 * Math.pow(Math.sin(Math.min(1, u * 1.04) * Math.PI), 0.7) * (1 - u * 0.45))
  }
  g.computeVertexNormals()
  return g
})()
let pages: THREE.Texture | null = null
function pageTex() {
  if (pages) return pages
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 350
  const x = c.getContext('2d')!
  x.fillStyle = '#d9c79f'
  x.fillRect(0, 0, 512, 350)
  const g = x.createLinearGradient(206, 0, 306, 0)
  g.addColorStop(0, 'rgba(60,35,10,0)')
  g.addColorStop(0.5, 'rgba(40,20,5,.75)')
  g.addColorStop(1, 'rgba(60,35,10,0)')
  x.strokeStyle = 'rgba(50,28,12,.62)'
  for (const ox of [34, 286])
    for (let r = 0; r < 19; r++) {
      x.lineWidth = 2.2
      let px = ox
      while (px < ox + 185 - (r % 7 === 6 ? 80 : 0)) {
        const w = 8 + Math.random() * 26
        x.beginPath()
        x.moveTo(px, 42 + r * 14.5)
        x.lineTo(Math.min(ox + 190, px + w), 42 + r * 14.5 + Math.random())
        x.stroke()
        px += w + 6
      }
    }
  x.fillStyle = g
  x.fillRect(206, 0, 100, 350)
  pages = new THREE.CanvasTexture(c)
  pages.colorSpace = THREE.SRGBColorSpace
  return pages
}

function Book({ id, pos, glow }: { id: string; pos: V3; glow: string }) {
  const ref = useRef<THREE.Group>(null!)
  useFrame((s) => {
    const t = s.clock.elapsedTime
    ref.current.position.y = pos[1] + Math.sin(t * 1.5 + pos[0]) * 0.04
  })
  return (
    <group>
      <mesh material={darkWood} geometry={lecternGeo} position={[pos[0], 0, pos[2]]} castShadow />
      <group ref={ref} position={pos} rotation={[-0.5, 0, 0]}>
        <mesh userData={I(id)} castShadow>
          <boxGeometry args={[0.46, 0.018, 0.32]} />
          <meshStandardMaterial color="#3a1a0c" emissive={glow} emissiveIntensity={0.18} roughness={0.7} />
        </mesh>
        <mesh geometry={openBookGeo} position={[0, 0.01, 0]} userData={I(id)}>
          <meshStandardMaterial map={pageTex()} emissiveMap={pageTex()} color="#efe2c4" emissive={glow} emissiveIntensity={0.42} side={THREE.DoubleSide} roughness={0.9} />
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
      <Shelf pos={[8.62, 0, -22]} rotY={-Math.PI / 2} units={5} wide={1.07} />
      <Shelf pos={[5.25, 0, -25.6]} rotY={0} units={4} wide={1.08} />
      <Shelf pos={[5.25, 0, -18.4]} rotY={Math.PI} units={4} wide={1.08} />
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
function ChestModel({ lid }: { lid: React.MutableRefObject<THREE.Object3D | null> }) {
  return (
    <Suspense fallback={null}>
      <ChestParts lid={lid} />
    </Suspense>
  )
}
function ChestParts({ lid }: { lid: React.MutableRefObject<THREE.Object3D | null> }) {
  const { scene } = useGLTF('/models/props/treasure_chest.glb')
  const o = useMemo(() => {
    const c = scene.clone(true)
    const top = c.getObjectByName('treasure_chest_lid')!, lock = c.getObjectByName('treasure_chest_lock')
    if (lock) top.attach(lock)
    c.traverse((m: any) => m.isMesh && (m.castShadow = m.receiveShadow = true))
    lid.current = top
    return c
  }, [scene])
  return <primitive object={o} userData={I('chest')} />
}
function Chest() {
  const lid = useRef<THREE.Object3D | null>(null)
  const ang = useRef(0)
  const glow = useRef(0)
  useFrame((_, dt) => {
    const open = !!useGame.getState().doors['chest']
    const target = open ? -1.9 : 0
    ang.current += (target - ang.current) * Math.min(1, dt * 2.5)
    if (lid.current) lid.current.rotation.x = ang.current
    glow.current = -ang.current * 2.5
  })
  return (
    <group position={[-7.5, 0, -30]} rotation={[0, Math.PI / 2, 0]} scale={1.18}>
      <ChestModel lid={lid} />
      {/* glowing resume inside */}
      <mesh position={[0, 0.33, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.62, 0.34]} />
        <meshBasicMaterial color="#ffd0c0" toneMapped={false} />
      </mesh>
      <VLight pos={[0, 1, 0]} color="#ff4a3a" intensity={0} distance={4} live={() => glow.current} />
    </group>
  )
}

function PaperStack({ pos, n, seed }: { pos: V3; n: number; seed: number }) {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.23, 0.006, 0.31), paper, n + 7)
    m.castShadow = m.receiveShadow = true
    const o = new THREE.Object3D(), r = (k: number) => Math.abs(Math.sin((k + seed * 31) * 127.1) * 43758.5) % 1
    for (let i = 0; i < n + 7; i++) {
      const loose = i >= n
      o.position.set(loose ? (r(i) - 0.5) * 1.3 : (r(i) - 0.5) * 0.03, loose ? 0.004 + (i - n) * 0.0012 : 0.004 + i * 0.0075, loose ? (r(i + 9) - 0.5) * 1.3 : (r(i + 5) - 0.5) * 0.03)
      o.rotation.set(0, loose ? r(i + 3) * 6 : seed + (r(i + 2) - 0.5) * 0.25, 0)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      m.setColorAt(i, new THREE.Color().setHSL(0.1, 0.25, 0.62 + r(i + 7) * 0.2))
    }
    return m
  }, [])
  return <primitive object={mesh} position={pos} />
}

function Room7() {
  return (
    <group>
      <RoomLight pos={[-5.5, 3.1, -30]} color="#b0122a" intensity={4} flicker />
      <Chest />
      {/* shelves of case files and bundled papers */}
      {[-26.45, -33.55].map((z, k) => (
        <group key={z} position={[-5.5, 0, z]} rotation={[0, k ? 0 : Math.PI, 0]}>
          <Shelf pos={[0, 0, 0]} rotY={0} units={3} wide={1.05} />
        </group>
      ))}
      <Prop name="SchoolDesk_01" pos={[-3.1, 0, -32.6]} rot={[0, -2.2, 0]} />
      <Prop name="wooden_display_shelves_01" pos={[-8.72, 0, -27.6]} />
      <Prop name="book_encyclopedia_set_01" pos={[-3.35, 0, -28.55]} rot={[0, 0.7, 0]} />
      {[[-3.4, -29], [-3.8, -31.5], [-6.6, -32.2]].map(([x, z], i) => (
        <PaperStack key={i} pos={[x, 0, z]} n={14 + i * 6} seed={i} />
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
      <Candle pos={[-3.2, 0, -39]} light />
      {[[-3.05, -39.2, 0.7], [-3.3, -39.3, 0.85], [3.3, -47.6, 1], [3.15, -47.4, 0.7], [3.2, -39.2, 1], [3.35, -39.0, 0.8], [-3.3, -47.6, 0.9]].map(([x, z, k], i) => (
        <Candle key={i} pos={[x, 0, z]} scale={k} />
      ))}
      <Prop name="vintage_telephone_wall_clock" pos={[2.1, 1.35, -49.86]} scale={1.25} />
      <Prop name="ArmChair_01" pos={[-3.2, 0, -48.9]} rot={[0, 0.7, 0]} tint="#7d706a" />
      <Marker id="escape" color="#9bafc9" />
    </group>
  )
}

/** a room nobody can see into costs nothing: hidden while its door is shut and no one is inside */
function Unseen({ id, children }: { id: number; children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null!)
  const t = useRef(0)
  useFrame((_, dt) => {
    // drawn during loading and a moment after, so its textures and shaders are ready before the door opens
    if (useGame.getState().loaded) t.current += dt
    const door = roomDefs.find((r) => r.id === id)!.door
    g.current.visible = t.current < 1 || (rt.doorAngle[door] ?? 0) > 0.001 || roomAt(rt.player.x, rt.player.z) === id || roomAt(rt.camPos.x, rt.camPos.z) === id
  })
  return <group ref={g}>{children}</group>
}

export function Rooms() {
  return (
    <group>
      {[Room1, Room2, Room3, Room4, Room5, Room6, Room7, Room8].map((R, i) => (
        <Unseen key={i} id={i + 1}>
          <R />
        </Unseen>
      ))}
    </group>
  )
}

export const educationIds = education.map((e) => e.id)
