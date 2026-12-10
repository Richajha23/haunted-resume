import * as THREE from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { wallBoxes, roomDefs, corridor, CORRIDOR_H, Rect } from './layout'
import { rt, bus } from './runtime'
import { wallpaperTex, floorTex, ceilingTex, rugTex, webTex, portraitTex, worldBox } from './textures'
import { audio } from './audio'
import { useGame } from '../state/store'

function plane(w: number, h: number, tile = 2) {
  const g = new THREE.PlaneGeometry(w, h)
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * h) / tile)
  return g
}

function regionTint(cx: number, cz: number) {
  // lab + basement get cold concrete, everything else old wallpaper
  if (cx > 2.2 && cz < -2 && cz > -18) return 'lab'
  return 'paper'
}

function Walls() {
  const paper = useMemo(() => new THREE.MeshStandardMaterial({ map: wallpaperTex(), roughness: 0.92 }), [])
  const concrete = useMemo(() => new THREE.MeshStandardMaterial({ map: wallpaperTex('#1e2223'), roughness: 0.95 }), [])
  const trim = useMemo(() => new THREE.MeshStandardMaterial({ color: '#160e09', roughness: 0.7 }), [])
  const items = useMemo(
    () =>
      wallBoxes.map((b) => {
        const w = b.maxX - b.minX, d = b.maxZ - b.minZ
        const y0 = b.y0 ?? 0, y1 = b.y1 ?? 3
        const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2
        return { geo: worldBox(w, y1 - y0, d), pos: [cx, (y0 + y1) / 2, cz] as [number, number, number], lab: regionTint(cx, cz) === 'lab', w, d, y0 }
      }),
    [],
  )
  return (
    <group>
      {items.map((it, i) => (
        <group key={i}>
          <mesh geometry={it.geo} position={it.pos} material={it.lab ? concrete : paper} receiveShadow castShadow />
          {it.y0 === 0 && (
            <mesh position={[it.pos[0], 0.09, it.pos[2]]} material={trim}>
              <boxGeometry args={[it.w + 0.04, 0.18, it.d + 0.04]} />
            </mesh>
          )}
        </group>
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
  const floorMat = useMemo(() => new THREE.MeshStandardMaterial({ map: floorTex(), roughness: 0.75 }), [])
  const labFloor = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2a2b2b', roughness: 0.6, metalness: 0.2 }), [])
  const ceilMat = useMemo(() => new THREE.MeshStandardMaterial({ map: ceilingTex(), roughness: 1 }), [])
  return (
    <group>
      <FloorAndCeiling r={corridor} h={CORRIDOR_H} floorMat={floorMat} ceilMat={ceilMat} />
      {roomDefs.map((rd) => (
        <FloorAndCeiling key={rd.id} r={rd.rect} h={rd.h} floorMat={rd.id === 2 || rd.id === 4 ? labFloor : floorMat} ceilMat={ceilMat} />
      ))}
      {/* thresholds under doors so there is no gap */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, -16]} receiveShadow>
        <planeGeometry args={[1.5, 34]} />
        <meshStandardMaterial map={rugTex()} roughness={1} />
      </mesh>
    </group>
  )
}

// ---- lights that flicker ----
type Fl = { light: THREE.PointLight; base: number; seed: number; mat?: THREE.MeshStandardMaterial }
const flickerList: Fl[] = []
export function registerFlicker(f: Fl) {
  flickerList.push(f)
  return () => {
    const i = flickerList.indexOf(f)
    if (i >= 0) flickerList.splice(i, 1)
  }
}

function Sconce({ pos, side }: { pos: [number, number, number]; side: 1 | -1 }) {
  const light = useRef<THREE.PointLight>(null!)
  const bulb = useRef<THREE.MeshStandardMaterial>(null!)
  useEffect(() => registerFlicker({ light: light.current, base: 5, seed: Math.random() * 100, mat: bulb.current }), [])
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
      <pointLight ref={light} position={[side * -0.3, 0.2, 0]} color="#ff9e57" intensity={5} distance={9} decay={2} />
    </group>
  )
}

function Chandelier({ pos, light = true }: { pos: [number, number, number]; light?: boolean }) {
  const g = useRef<THREE.Group>(null!)
  const pl = useRef<THREE.PointLight>(null!)
  const swing = useRef({ amp: 0.015, t: Math.random() * 10 })
  const brass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4a3a22', metalness: 0.85, roughness: 0.45 }), [])
  const flame = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffcf8a', emissive: '#ff9a3c', emissiveIntensity: 3 }), [])
  const web = useMemo(() => new THREE.MeshBasicMaterial({ map: webTex(), transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }), [])
  useEffect(() => {
    const off = bus.on('chandelier', () => {
      swing.current.amp = 0.22
      audio.creak({ x: pos[0], y: pos[1], z: pos[2] }, 0.4, 2.2)
    })
    const un = light && pl.current ? registerFlicker({ light: pl.current, base: 7, seed: Math.random() * 100 }) : () => {}
    return () => {
      off()
      un()
    }
  }, [])
  useFrame((_, dt) => {
    const s = swing.current
    s.t += dt
    s.amp += (0.015 - s.amp) * dt * 0.25
    g.current.rotation.z = Math.sin(s.t * 1.6) * s.amp
    g.current.rotation.x = Math.cos(s.t * 1.3) * s.amp * 0.5
  })
  const arms = 6
  return (
    <group position={pos}>
      <group ref={g}>
        <mesh material={brass} position={[0, -0.4, 0]}>
          <cylinderGeometry args={[0.012, 0.012, 0.8, 6]} />
        </mesh>
        <mesh material={brass} position={[0, -0.85, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.45, 0.025, 8, 28]} />
        </mesh>
        <mesh material={brass} position={[0, -0.95, 0]}>
          <sphereGeometry args={[0.09, 12, 10]} />
        </mesh>
        {Array.from({ length: arms }).map((_, i) => {
          const a = (i / arms) * Math.PI * 2
          const x = Math.cos(a) * 0.45, z = Math.sin(a) * 0.45
          return (
            <group key={i} position={[x, -0.85, z]}>
              <mesh position={[0, 0.07, 0]}>
                <cylinderGeometry args={[0.018, 0.018, 0.14, 6]} />
                <meshStandardMaterial color="#d8cfc4" roughness={0.9} />
              </mesh>
              {i % 2 === 0 && (
                <mesh material={flame} position={[0, 0.17, 0]}>
                  <coneGeometry args={[0.014, 0.05, 6]} />
                </mesh>
              )}
            </group>
          )
        })}
        <mesh material={web} position={[0.2, -0.75, 0]} rotation={[0, 0.4, Math.PI]}>
          <planeGeometry args={[0.5, 0.6]} />
        </mesh>
        {light && <pointLight ref={pl} position={[0, -0.75, 0]} color="#ffae63" intensity={7} distance={10} decay={2} />}
      </group>
    </group>
  )
}

function Portrait({ pos, rotY, seed, haunted = false }: { pos: [number, number, number]; rotY: number; seed: number; haunted?: boolean }) {
  const mat = useRef<THREE.MeshStandardMaterial>(null!)
  const calm = useMemo(() => portraitTex(seed, 'calm'), [seed])
  const scream = useMemo(() => portraitTex(seed, 'scream'), [seed])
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
      <mesh position={[0, 0, -0.02]}>
        <boxGeometry args={[0.86, 1.06, 0.06]} />
        <meshStandardMaterial color="#3a2a14" metalness={0.7} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0, 0.015]}>
        <planeGeometry args={[0.7, 0.9]} />
        <meshStandardMaterial ref={mat} map={calm} roughness={0.8} />
      </mesh>
    </group>
  )
}

function Window({ pos, rotY, w = 1.1, h = 1.8 }: { pos: [number, number, number]; rotY: number; w?: number; h?: number }) {
  const pane = useRef<THREE.MeshBasicMaterial>(null!)
  const frame = useMemo(() => new THREE.MeshStandardMaterial({ color: '#120b07', roughness: 0.8 }), [])
  useFrame(() => {
    const l = rt.lightning
    pane.current.color.setRGB(0.07 + l * 0.8, 0.09 + l * 0.85, 0.14 + l * 0.9)
  })
  return (
    <group position={pos} rotation={[0, rotY, 0]}>
      <mesh>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial ref={pane} color="#14192a" toneMapped={false} />
      </mesh>
      {/* broken shard */}
      <mesh position={[w * 0.18, h * 0.22, 0.003]} rotation={[0, 0, 0.6]}>
        <circleGeometry args={[0.16, 3]} />
        <meshBasicMaterial color="#020203" />
      </mesh>
      <mesh material={frame} position={[0, 0, 0.02]}>
        <boxGeometry args={[0.05, h, 0.05]} />
      </mesh>
      <mesh material={frame} position={[0, h * 0.12, 0.02]}>
        <boxGeometry args={[w, 0.05, 0.05]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} material={frame} position={[(s * w) / 2, 0, 0.03]}>
          <boxGeometry args={[0.1, h + 0.1, 0.08]} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={'h' + s} material={frame} position={[0, (s * h) / 2, 0.03]}>
          <boxGeometry args={[w + 0.1, 0.1, 0.08]} />
        </mesh>
      ))}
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
      <meshStandardMaterial color="#3b0b10" roughness={0.95} side={THREE.DoubleSide} transparent opacity={0.92} />
    </mesh>
  )
}

function Staircase() {
  const wood = useMemo(() => new THREE.MeshStandardMaterial({ map: floorTex(), color: '#7a6a5a', roughness: 0.8 }), [])
  const dark = useMemo(() => new THREE.MeshStandardMaterial({ color: '#140c08', roughness: 0.7 }), [])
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
  const wood = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2b1a10', roughness: 0.7 }), [])
  const velvet = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4a1a22', roughness: 1 }), [])
  return (
    <group>
      <group position={[-1.7, 0, -10]}>
        <mesh material={wood} position={[0, 0.78, 0]}>
          <boxGeometry args={[0.5, 0.05, 1.2]} />
        </mesh>
        {[[-0.2, -0.5], [-0.2, 0.5], [0.2, -0.5], [0.2, 0.5]].map(([x, z], i) => (
          <mesh key={i} material={wood} position={[x, 0.39, z]}>
            <boxGeometry args={[0.04, 0.78, 0.04]} />
          </mesh>
        ))}
        <mesh position={[0, 0.9, 0.3]}>
          <cylinderGeometry args={[0.03, 0.03, 0.2, 8]} />
          <meshStandardMaterial color="#d8cfc4" />
        </mesh>
      </group>
      <group ref={chair} position={[-1.35, 0, -11.1]}>
        <mesh material={velvet} position={[0, 0.48, 0]}>
          <boxGeometry args={[0.5, 0.08, 0.5]} />
        </mesh>
        <mesh material={velvet} position={[-0.22, 0.95, 0]}>
          <boxGeometry args={[0.06, 0.9, 0.48]} />
        </mesh>
        {[[-0.2, -0.2], [-0.2, 0.2], [0.2, -0.2], [0.2, 0.2]].map(([x, z], i) => (
          <mesh key={i} material={wood} position={[x, 0.22, z]}>
            <boxGeometry args={[0.04, 0.45, 0.04]} />
          </mesh>
        ))}
      </group>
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
  const ground = useMemo(() => new THREE.MeshStandardMaterial({ color: '#0d1210', roughness: 1 }), [])
  const tree = useMemo(() => new THREE.MeshBasicMaterial({ color: '#020304' }), [])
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
      <mesh material={ground} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, -75]}>
        <planeGeometry args={[80, 50]} />
      </mesh>
      <mesh position={[6, 22, -120]}>
        <sphereGeometry args={[4, 24, 16]} />
        <meshBasicMaterial color="#dfe7f2" toneMapped={false} />
      </mesh>
      {Array.from({ length: 14 }).map((_, i) => {
        const x = (i % 2 ? 1 : -1) * (4 + ((i * 37) % 13)), z = -58 - ((i * 53) % 30)
        return (
          <group key={i} position={[x, 0, z]}>
            <mesh material={tree} position={[0, 3, 0]}>
              <cylinderGeometry args={[0.1, 0.25, 6, 6]} />
            </mesh>
            <mesh material={tree} position={[0.6, 4.5, 0]} rotation={[0, 0, -0.8]}>
              <cylinderGeometry args={[0.03, 0.08, 2.5, 5]} />
            </mesh>
            <mesh material={tree} position={[-0.5, 3.8, 0]} rotation={[0, 0, 0.9]}>
              <cylinderGeometry args={[0.03, 0.08, 2, 5]} />
            </mesh>
          </group>
        )
      })}
      <primitive object={target} />
      <spotLight ref={exitLight} position={[0, 4, -53]} target={target} color="#9bafc9" intensity={4} angle={0.6} penumbra={0.8} distance={20} decay={1.5} />
      {/* moonlight leaking under the exit door */}
      <mesh position={[0, 0.02, -49.8]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.1, 0.25]} />
        <meshBasicMaterial color="#9bafc9" transparent opacity={0.5} toneMapped={false} />
      </mesh>
    </group>
  )
}

function FinalHall() {
  const pillar = useMemo(() => new THREE.MeshStandardMaterial({ color: '#1a1512', roughness: 0.8 }), [])
  return (
    <group>
      {[-40.5, -43.5, -46.5].map((z) =>
        [-3.3, 3.3].map((x) => (
          <mesh key={x + ':' + z} material={pillar} position={[x, CORRIDOR_H / 2, z]} castShadow>
            <boxGeometry args={[0.5, CORRIDOR_H, 0.5]} />
          </mesh>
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
    hemi.current.intensity = (0.55 + rt.lightning * 3) * brightness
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

function FlickerDriver() {
  useFrame((state) => {
    const t = state.clock.elapsedTime
    const hard = rt.lightsFlicker
    for (const f of flickerList) {
      let k = 0.85 + Math.sin(t * 7 + f.seed) * 0.05 + Math.sin(t * 13.3 + f.seed * 2) * 0.05
      // rare brownouts
      if (Math.sin(t * 0.37 + f.seed) > 0.985) k *= Math.random() * 0.5
      if (hard > 0) k *= Math.random() < 0.35 * hard ? 0.02 : 1 - hard * 0.5 * Math.random()
      f.light.intensity = f.base * k
      if (f.mat) f.mat.emissiveIntensity = 2 * k
    }
    rt.lightsFlicker = Math.max(0, rt.lightsFlicker - 0.004)
  })
  return null
}

export function Mansion() {
  const graphics = useGame((s) => s.settings.graphics)
  const lowFx = graphics === 'low'
  return (
    <group>
      <Walls />
      <Floors />
      <Lightning />
      <FlickerDriver />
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
      <Window pos={[1.88, 2.6, -29.5]} rotY={-Math.PI / 2} />
      <Window pos={[1.88, 2.9, -34.5]} rotY={-Math.PI / 2} />
      <Curtain pos={[1.84, 2.6, -28.7]} rotY={-Math.PI / 2} w={0.5} h={2.3} />
      <Curtain pos={[1.84, 2.6, -30.3]} rotY={-Math.PI / 2} w={0.5} h={2.3} phase={2} />
      <Window pos={[-8.88, 2, -6]} rotY={Math.PI / 2} />
      <Window pos={[8.88, 2, -22]} rotY={-Math.PI / 2} />
      <Window pos={[-8.88, 2, -22]} rotY={Math.PI / 2} />
      <Window pos={[-3.88, 2.2, -44]} rotY={Math.PI / 2} />
      <Window pos={[3.88, 2.2, -44]} rotY={-Math.PI / 2} />
      <Curtain pos={[-3.84, 2.2, -43.3]} rotY={Math.PI / 2} w={0.5} h={2.4} phase={1} />
      <Staircase />
      <SideTableAndChair />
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
    </group>
  )
}
