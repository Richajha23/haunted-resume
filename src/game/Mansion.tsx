import * as THREE from 'three'
import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { wallBoxes, roomDefs, corridor, CORRIDOR_H, Rect } from './layout'
import { rt, bus } from './runtime'
import { rugTex, webTex, worldBox } from './textures'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { pbr } from './pbr'
import { Prop } from './Props'
import { VLight } from './lights'
import { StormWindow, paintingTex } from './Decor'
import { Garden } from './Garden'
import { RockingChair, Wheelchair } from './Furniture'
import { audio } from './audio'
import { useGame } from '../state/store'

function plane(w: number, h: number, tile = 2) {
  const g = new THREE.PlaneGeometry(w, h)
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * h) / tile)
  return g
}

function region(cx: number, cz: number) {
  // laboratory + basement: bare concrete. Final hall: broken plaster. Everything else: rotting wallpaper
  if (cx > 2.2 && cz < -2 && cz > -18) return 'concrete'
  if (cz < -38.2) return 'plaster'
  return 'paper'
}

/** walls, skirting and panelling are merged into one mesh per material, so the whole shell costs a few draw calls */
function Walls() {
  const parts = useMemo(() => {
    const geo: Record<string, THREE.BufferGeometry[]> = { paper: [], concrete: [], plaster: [], wood: [] }
    const put = (k: string, w: number, h: number, d: number, x: number, y: number, z: number) => geo[k].push(worldBox(w, h, d).translate(x, y, z))
    for (const b of wallBoxes) {
      const w = b.maxX - b.minX, d = b.maxZ - b.minZ
      const y0 = b.y0 ?? 0, y1 = b.y1 ?? 3
      const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2
      const kind = region(cx, cz)
      put(kind, w, y1 - y0, d, cx, (y0 + y1) / 2, cz)
      if (y0 !== 0) continue
      // thin side grows outwards only, so panelling never pokes into door openings
      const gx = w < d ? 1 : 0, gz = 1 - gx
      put('wood', w + 0.06 * gx, 0.2, d + 0.06 * gz, cx, 0.1, cz)
      if (kind === 'paper') {
        put('wood', w + 0.03 * gx, 0.78, d + 0.03 * gz, cx, 0.56, cz)
        put('wood', w + 0.08 * gx, 0.06, d + 0.08 * gz, cx, 0.98, cz)
      }
      put('wood', w + 0.1 * gx, 0.12, d + 0.1 * gz, cx, y1 - 0.06, cz)
    }
    return Object.entries(geo).map(([k, g]) => [k, mergeGeometries(g)!] as const)
  }, [])
  const mats: Record<string, THREE.Material> = {
    paper: pbr('decrepit_wallpaper', { color: '#c9b8aa' }),
    concrete: pbr('concrete_wall_006', { color: '#8b908f' }),
    plaster: pbr('damaged_plaster', { color: '#9b938a' }),
    wood: pbr('dark_wooden_planks', { color: '#6b5242', normal: 0.6 }),
  }
  return (
    <group>
      {parts.map(([k, g]) => (
        <mesh key={k} geometry={g} material={mats[k]} receiveShadow castShadow={k !== 'wood'} />
      ))}
    </group>
  )
}

function FloorAndCeiling({ r, h, floorMat, ceilMat }: { r: Rect; h: number; floorMat: THREE.Material; ceilMat: THREE.Material }) {
  const w = r.maxX - r.minX, d = r.maxZ - r.minZ
  const cx = (r.minX + r.maxX) / 2, cz = (r.minZ + r.maxZ) / 2
  const fg = useMemo(() => plane(w, d, 2.5), [w, d])
  return (
    <>
      <mesh geometry={fg} material={floorMat} position={[cx, 0, cz]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow userData={{ floor: true }} />
      <mesh geometry={fg} material={ceilMat} position={[cx, h, cz]} rotation={[Math.PI / 2, 0, 0]} />
    </>
  )
}

function Floors() {
  const floorMat = pbr('dark_wooden_planks', { color: '#b39a88', roughness: 0.8 })
  const labFloor = pbr('dirty_tiles', { color: '#8d9490', roughness: 0.75 })
  const ceilMat = pbr('damaged_plaster', { color: '#5d5650' })
  return (
    <group>
      <FloorAndCeiling r={corridor} h={CORRIDOR_H} floorMat={floorMat} ceilMat={ceilMat} />
      {roomDefs.map((rd) => (
        <FloorAndCeiling key={rd.id} r={rd.rect} h={rd.h} floorMat={rd.id === 2 || rd.id === 4 ? labFloor : floorMat} ceilMat={ceilMat} />
      ))}
      {/* thresholds under doors so there is no gap */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, -16]} receiveShadow>
        <planeGeometry args={[1.5, 34]} />
        <meshStandardMaterial map={rugTex()} roughness={1} />
      </mesh>
    </group>
  )
}

function Sconce({ pos, side }: { pos: [number, number, number]; side: 1 | -1 }) {
  const bulb = useRef<THREE.MeshStandardMaterial>(null!)
  return (
    <group position={pos}>
      <mesh position={[side * -0.05, 0, 0]}>
        <boxGeometry args={[0.06, 0.25, 0.12]} />
        <meshStandardMaterial color="#5c4426" metalness={0.8} roughness={0.4} />
      </mesh>
      <mesh position={[side * -0.16, 0.12, 0]}>
        <cylinderGeometry args={[0.025, 0.03, 0.12, 8]} />
        <meshStandardMaterial ref={bulb} color="#ffd9a0" emissive="#ffb36b" emissiveIntensity={2} />
      </mesh>
      <VLight pos={[side * -0.3, 0.2, 0]} color="#ff9e57" intensity={6} distance={9} flicker bulb={bulb} />
    </group>
  )
}

function Chandelier({ pos, light = true }: { pos: [number, number, number]; light?: boolean }) {
  const g = useRef<THREE.Group>(null!)
  const swing = useRef({ amp: 0.015, t: Math.random() * 10 })
  const web = useMemo(() => new THREE.MeshBasicMaterial({ map: webTex(), transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }), [])
  useEffect(() => {
    const off = bus.on('chandelier', () => {
      swing.current.amp = 0.22
      audio.creak({ x: pos[0], y: pos[1], z: pos[2] }, 0.4, 2.2)
    })
    return () => {
      off()
    }
  }, [])
  useFrame((_, dt) => {
    const s = swing.current
    s.t += dt
    s.amp += (0.015 - s.amp) * dt * 0.25
    g.current.rotation.z = Math.sin(s.t * 1.6) * s.amp
    g.current.rotation.x = Math.cos(s.t * 1.3) * s.amp * 0.5
  })
  return (
    <group position={pos}>
      <group ref={g}>
        <mesh position={[0, -0.25, 0]}>
          <cylinderGeometry args={[0.012, 0.012, 0.5, 6]} />
          <meshStandardMaterial color="#3a2f22" metalness={0.8} roughness={0.5} />
        </mesh>
        <Prop name="Chandelier_01" pos={[0, -0.42, 0]} scale={1.35} />
        <mesh material={web} position={[0.2, -0.45, 0]} rotation={[0, 0.4, Math.PI]}>
          <planeGeometry args={[0.5, 0.6]} />
        </mesh>
        {light && <VLight pos={[0, -1.0, 0]} color="#ffae63" intensity={9} distance={11} flicker />}
      </group>
    </group>
  )
}

/** eye positions in each painting (u, v from the bottom left), found by looking at them */
const EYES: Record<number, [number, number, number, number]> = {
  4: [0.42, 0.565, 0.55, 0.565], 9: [0.45, 0.57, 0.58, 0.57], 13: [0.42, 0.565, 0.57, 0.565], 21: [0.43, 0.565, 0.57, 0.565], 27: [0.44, 0.57, 0.55, 0.57],
}
/** the painted irises slide toward whoever is looking */
function watching(m: THREE.MeshStandardMaterial, seed: number, gaze: { value: THREE.Vector2 }) {
  const e = EYES[seed]
  if (!e) return
  m.onBeforeCompile = (sh) => {
    sh.uniforms.gaze = gaze
    sh.uniforms.eyes = { value: new THREE.Vector4(...e) }
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 gaze; uniform vec4 eyes;').replace('#include <map_fragment>', `
      vec2 q = vMapUv;
      vec2 a = (q - eyes.xy) / vec2(.034, .016), b = (q - eyes.zw) / vec2(.034, .016);
      float w = exp(-dot(a, a)) + exp(-dot(b, b));
      diffuseColor *= texture2D(map, q - gaze * vec2(.017, .006) * w);`)
  }
  m.customProgramCacheKey = () => 'watching'
}

function Portrait({ pos, rotY, seed, haunted = false }: { pos: [number, number, number]; rotY: number; seed: number; haunted?: boolean }) {
  const mat = useRef<THREE.MeshStandardMaterial>(null as any)
  const calm = useMemo(() => paintingTex(String(seed)), [seed])
  const scream = useMemo(() => paintingTex(seed + 's'), [seed])
  const gaze = useMemo(() => ({ value: new THREE.Vector2() }), [])
  const own = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ map: calm, roughness: 0.45 })
    watching(m, seed, gaze)
    return m
  }, [])
  mat.current = own
  const [cs, sn] = useMemo(() => [Math.cos(rotY), Math.sin(rotY)], [rotY])
  useFrame((_, dt) => {
    const dx = rt.camPos.x - pos[0], dy = rt.camPos.y - pos[1], dz = rt.camPos.z - pos[2]
    const lx = dx * cs - dz * sn, lz = Math.max(0.4, dx * sn + dz * cs)
    const k = 1 - Math.exp(-dt * 2.2) // a moment late, like someone who was already looking
    gaze.value.x += (THREE.MathUtils.clamp((lx / lz) * 0.9, -1, 1) - gaze.value.x) * k
    gaze.value.y += (THREE.MathUtils.clamp(dy / lz, -1, 1) - gaze.value.y) * k
  })
  useEffect(() => {
    if (!haunted) return
    return bus.on('portrait', () => {
      mat.current.map = scream
      mat.current.needsUpdate = true
      audio.whisper({ x: pos[0], y: pos[1], z: pos[2] }, 0.5)
      setTimeout(() => {
        mat.current.map = calm
        mat.current.needsUpdate = true
      }, 900)
    })
  }, [])
  return (
    <group position={pos} rotation={[0, rotY, 0]}>
      <Prop name="hanging_picture_frame_01" scale={[1.45, 1.38, 2]} tint="#c9a96a" shadow={false} />
      <mesh position={[0, 0, 0.034]} material={own}>
        <planeGeometry args={[0.7, 0.98]} />
      </mesh>
    </group>
  )
}

function Curtain({ pos, rotY, w = 0.7, h = 2.2, phase = 0 }: { pos: [number, number, number]; rotY: number; w?: number; h?: number; phase?: number }) {
  const geo = useMemo(() => new THREE.PlaneGeometry(w, h, 10, 14), [w, h])
  const base = useMemo(() => Float32Array.from(geo.attributes.position.array as Float32Array), [geo])
  useFrame((state) => {
    const t = state.clock.elapsedTime + phase
    const p = geo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const x = base[i * 3], y = base[i * 3 + 1]
      const hang = (h / 2 - y) / h // 0 at top, 1 at bottom
      const z = Math.sin(x * 9 + t * 0.6) * 0.03 + Math.sin(t * 1.3 + x * 3 + y) * 0.08 * hang * (1 + rt.lightning * 2)
      p.setZ(i, z)
    }
    p.needsUpdate = true
    geo.computeVertexNormals()
  })
  return (
    <mesh geometry={geo} position={pos} rotation={[0, rotY, 0]}>
      <meshStandardMaterial color="#4a1015" roughness={0.95} side={THREE.DoubleSide} />
    </mesh>
  )
}

function Staircase() {
  const wood = pbr('dark_wooden_planks', { color: '#8d7462' })
  const dark = pbr('dark_wooden_planks', { color: '#4a382d', normal: 0.4 })
  const steps = 12
  const z0 = -27, z1 = -36.5
  const depth = (z0 - z1) / steps
  return (
    <group>
      {Array.from({ length: steps }).map((_, i) => (
        <mesh key={i} material={wood} position={[1.42, 0.15 * (i + 1), z0 - depth * (i + 0.5)]} castShadow receiveShadow>
          <boxGeometry args={[1.15, 0.3 * (i + 1), depth]} />
        </mesh>
      ))}
      {/* banister */}
      <mesh material={dark} position={[0.86, 1.8 + 1.0, (z0 + z1) / 2]} rotation={[Math.atan2(3.6, z0 - z1), 0, 0]}>
        <boxGeometry args={[0.07, 0.07, 10.2]} />
      </mesh>
      {Array.from({ length: 10 }).map((_, i) => {
        const z = z0 - (i + 0.5) * ((z0 - z1) / 10)
        const y = 0.3 * ((z0 - z) / depth)
        return (
          <mesh key={i} material={dark} position={[0.86, y + 0.55, z]}>
            <cylinderGeometry args={[0.02, 0.02, 1.1, 6]} />
          </mesh>
        )
      })}
      <mesh material={dark} position={[0.86, 0.6, z0 + 0.1]}>
        <boxGeometry args={[0.12, 1.2, 0.12]} />
      </mesh>
    </group>
  )
}

function Cobweb({ pos, rot, size = 0.9 }: { pos: [number, number, number]; rot: [number, number, number]; size?: number }) {
  const m = useMemo(() => new THREE.MeshBasicMaterial({ map: webTex(), transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }), [])
  return (
    <mesh material={m} position={pos} rotation={rot}>
      <planeGeometry args={[size, size]} />
    </mesh>
  )
}

function SideTableAndChair() {
  const chair = useRef<THREE.Group>(null!)
  const target = useRef(0)
  useEffect(
    () =>
      bus.on('chair', () => {
        target.current = target.current === 0 ? 0.55 : 0
        audio.scrape({ x: -1.4, y: 0.4, z: -11 })
      }),
    [],
  )
  useFrame((_, dt) => {
    chair.current.position.x += (-1.35 + target.current - chair.current.position.x) * Math.min(1, dt * 4)
    chair.current.rotation.y += (0.3 + target.current - chair.current.rotation.y) * Math.min(1, dt * 4)
  })
  return (
    <group>
      <Prop name="side_table_01" pos={[-1.62, 0, -10]} rot={[0, Math.PI / 2, 0]} scale={1.25} />
      <Prop name="marble_bust_01" pos={[-1.62, 0.69, -10]} rot={[0, Math.PI / 2, 0]} scale={0.95} tint="#b9b2a6" />
      <group ref={chair} position={[-1.35, 0, -11.1]}>
        <Prop name="ArmChair_01" rot={[0, Math.PI / 2, 0]} scale={0.95} tint="#a89a90" />
      </group>
    </group>
  )
}

/** the rest of the hall: things a family left behind */
function HallFurniture() {
  return (
    <group>
      <Prop name="vintage_grandfather_clock_01" pos={[-1.55, 0, -16.3]} rot={[0, Math.PI / 2, 0]} scale={0.95} />
      <Prop name="GothicCommode_01" pos={[1.58, 0, -10]} rot={[0, -Math.PI / 2, 0]} scale={0.95} tint="#b5a698" />
      <Wheelchair />
      <RockingChair id="hall" />
    </group>
  )
}

function StartFlashlight() {
  const g = useRef<THREE.Group>(null!)
  useFrame(() => {
    g.current.visible = !useGame.getState().flashlight && rt.action !== 'none' ? true : !useGame.getState().flashlight && rt.time < 8
  })
  return (
    <group ref={g} position={[0.35, 0.03, -0.55]} rotation={[0, 0.6, Math.PI / 2]}>
      <mesh>
        <cylinderGeometry args={[0.02, 0.018, 0.2, 10]} />
        <meshStandardMaterial color="#2b2b2e" metalness={0.8} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.032, 0.022, 0.06, 12]} />
        <meshStandardMaterial color="#2b2b2e" metalness={0.8} roughness={0.35} />
      </mesh>
    </group>
  )
}

function Outside() {
  const exitLight = useRef<THREE.SpotLight>(null!)
  const target = useMemo(() => {
    const o = new THREE.Object3D()
    o.position.set(0, 0, -42)
    return o
  }, [])
  useFrame(() => {
    const open = rt.doorAngle['exit'] ?? 0
    exitLight.current.intensity = 4 + open * 60
  })
  return (
    <group>
      <primitive object={target} />
      <spotLight ref={exitLight} position={[0, 4, -53]} target={target} color="#9bafc9" intensity={0} angle={0.6} penumbra={0.8} distance={20} decay={1.5} />
      {/* moonlight leaking under the exit door */}
      <mesh position={[0, 0.02, -49.8]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.1, 0.25]} />
        <meshBasicMaterial color="#9bafc9" transparent opacity={0.5} toneMapped={false} />
      </mesh>
    </group>
  )
}

function FinalHall() {
  const pillar = pbr('damaged_plaster', { color: '#8d857a' })
  const geo = useMemo(() => {
    // fluted stone column with a moulded base and capital
    const H = CORRIDOR_H
    const parts = [worldBox(0.62, 0.22, 0.62).translate(0, 0.11, 0), worldBox(0.62, 0.2, 0.62).translate(0, H - 0.1, 0)]
    const lathe = new THREE.LatheGeometry([[0.29, 0.22], [0.3, 0.27], [0.27, 0.32], [0.24, 0.36], [0.235, 0.42], [0.21, H - 0.5], [0.23, H - 0.46], [0.22, H - 0.42], [0.27, H - 0.32], [0.3, H - 0.2]].map(([a, b]) => new THREE.Vector2(a, b)), 48)
    const p = lathe.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i)
      if (y < 0.41 || y > H - 0.49) continue
      const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 - 0.05 * Math.abs(Math.sin(a * 8))
      p.setX(i, p.getX(i) * k)
      p.setZ(i, p.getZ(i) * k)
    }
    lathe.computeVertexNormals()
    const uv = lathe.attributes.uv as THREE.BufferAttribute
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i) * 2)
    return mergeGeometries([...parts, lathe])!
  }, [])
  return (
    <group>
      {[-40.5, -43.5, -46.5].map((z) =>
        [-3.3, 3.3].map((x) => (
          <mesh key={x + ':' + z} geometry={geo} material={pillar} position={[x, 0, z]} castShadow receiveShadow />
        )),
      )}
      <Chandelier pos={[0, CORRIDOR_H, -44]} light={false} />
    </group>
  )
}

function Lightning() {
  const hemi = useRef<THREE.HemisphereLight>(null!)
  const moon = useRef<THREE.SpotLight>(null!)
  const brightness = useGame((s) => s.settings.brightness)
  const st = useRef({ next: 12, flashes: 0, ft: 0 })
  const target = useMemo(() => {
    const o = new THREE.Object3D()
    o.position.set(-1, 0, -31)
    return o
  }, [])
  useEffect(() => bus.on('lightning', () => (st.current.next = 0)), [])
  useFrame((_, dt) => {
    const s = st.current
    const paused = useGame.getState().paused
    if (!paused) s.next -= dt
    if (s.next <= 0) {
      s.flashes = 2 + Math.floor(Math.random() * 2)
      s.ft = 0
      s.next = 22 + Math.random() * 30
      setTimeout(() => audio.thunder(0.5 + Math.random() * 0.4), 400 + Math.random() * 1400)
    }
    if (s.flashes > 0) {
      s.ft -= dt
      if (s.ft <= 0) {
        rt.lightning = 0.7 + Math.random() * 0.3
        s.flashes--
        s.ft = 0.08 + Math.random() * 0.15
      }
    }
    rt.lightning *= Math.pow(0.0005, dt)
    hemi.current.intensity = (0.85 + rt.lightning * 3) * brightness
    moon.current.intensity = 6 + rt.lightning * 120
  })
  return (
    <>
      <hemisphereLight ref={hemi} args={['#9bafc9', '#1a0d0a', 0.55]} />
      <primitive object={target} />
      <spotLight ref={moon} position={[4.5, 4, -31.5]} target={target} color="#9bafc9" intensity={6} angle={0.7} penumbra={0.9} distance={14} decay={1.5} />
    </>
  )
}

export function Mansion() {
  const graphics = useGame((s) => s.settings.graphics)
  const lowFx = graphics === 'low'
  return (
    <group>
      <Walls />
      <Floors />
      <Lightning />
      {/* corridor lighting */}
      <Sconce pos={[-1.87, 2.2, -2.6]} side={-1} />
      <Sconce pos={[1.87, 2.2, -10]} side={1} />
      <Sconce pos={[-1.87, 2.2, -18]} side={-1} />
      {!lowFx && <Sconce pos={[1.87, 2.2, -26]} side={1} />}
      <Sconce pos={[-1.87, 2.2, -34]} side={-1} />
      <Chandelier pos={[0, CORRIDOR_H, -8]} light={!lowFx} />
      <Chandelier pos={[0, CORRIDOR_H, -22]} />
      {/* paintings between doors */}
      <Portrait pos={[-1.87, 1.9, -10]} rotY={Math.PI / 2} seed={4} />
      <Portrait pos={[1.87, 1.9, -2.8]} rotY={-Math.PI / 2} seed={9} />
      <Portrait pos={[-1.87, 1.9, -18]} rotY={Math.PI / 2} seed={13} haunted />
      <Portrait pos={[1.87, 1.9, -18]} rotY={-Math.PI / 2} seed={21} />
      <Portrait pos={[-1.87, 1.9, -26]} rotY={Math.PI / 2} seed={27} />
      {/* exterior windows with moonlight */}
      <StormWindow pos={[1.88, 2.6, -29.5]} rotY={-Math.PI / 2} />
      <StormWindow pos={[1.88, 2.9, -34.5]} rotY={-Math.PI / 2} />
      <Curtain pos={[1.84, 2.6, -28.7]} rotY={-Math.PI / 2} w={0.5} h={2.3} />
      <Curtain pos={[1.84, 2.6, -30.3]} rotY={-Math.PI / 2} w={0.5} h={2.3} phase={2} />
      <StormWindow pos={[-8.88, 2, -6]} rotY={Math.PI / 2} />
      <StormWindow pos={[8.88, 2, -22]} rotY={-Math.PI / 2} />
      <StormWindow pos={[-8.88, 2, -22]} rotY={Math.PI / 2} />
      <StormWindow pos={[-3.88, 2.2, -44]} rotY={Math.PI / 2} />
      <StormWindow pos={[3.88, 2.2, -44]} rotY={-Math.PI / 2} />
      <Curtain pos={[-3.84, 2.2, -43.3]} rotY={Math.PI / 2} w={0.5} h={2.4} phase={1} />
      <Staircase />
      <SideTableAndChair />
      <HallFurniture />
      <StartFlashlight />
      {/* cobwebs in corridor corners */}
      <Cobweb pos={[-1.6, 3.9, 1.6]} rot={[0, Math.PI / 4, 0]} />
      <Cobweb pos={[1.6, 3.9, -12]} rot={[0, -Math.PI / 2, Math.PI]} />
      <Cobweb pos={[-1.6, 3.9, -37.6]} rot={[0, 0, Math.PI / 2]} />
      <Cobweb pos={[-8.6, 3.3, -9.6]} rot={[0, Math.PI / 4, 0]} size={1.1} />
      <Cobweb pos={[8.6, 3.3, -25.6]} rot={[0, -Math.PI / 4, 0]} size={1.1} />
      <Cobweb pos={[-8.6, 3.3, -33.6]} rot={[0, Math.PI / 4, 0]} size={1.2} />
      <FinalHall />
      <Outside />
      <Suspense fallback={null}>
        <Garden />
      </Suspense>
    </group>
  )
}
