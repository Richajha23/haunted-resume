// A small, fixed pool of real lights shared by the whole mansion.
// Every lamp registers a "virtual" light. Each frame the few that matter (same room, or a room whose door
// is open) borrow a real one. The number of real lights never changes, so shaders are never recompiled,
// lamps never shine through walls, and the cost per pixel stays flat however many lamps the house has.
import * as THREE from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { rt } from './runtime'
import { roomAt, roomDefs } from './layout'
import { useGame } from '../state/store'

export type VLightData = {
  anchor: THREE.Object3D
  world: THREE.Vector3
  color: THREE.Color
  base: number
  distance: number
  flicker: boolean
  seed: number
  room: number
  /** optional live intensity (overrides base) */
  live?: () => number
  mat?: THREE.MeshStandardMaterial
  slot: number
  now: number
}
const all = new Set<VLightData>()

export function VLight({ pos = [0, 0, 0], color, intensity = 5, distance = 9, flicker = false, live, room, bulb }: { pos?: [number, number, number]; color: string; intensity?: number; distance?: number; flicker?: boolean; live?: () => number; room?: number; bulb?: React.MutableRefObject<THREE.MeshStandardMaterial> }) {
  const ref = useRef<THREE.Group>(null!)
  useEffect(() => {
    const world = ref.current.getWorldPosition(new THREE.Vector3())
    const d: VLightData = { anchor: ref.current, world, color: new THREE.Color(color), base: intensity, distance, flicker, seed: Math.random() * 100, room: room ?? roomAt(world.x, world.z), live, mat: bulb?.current, slot: -1, now: intensity }
    all.add(d)
    return () => {
      all.delete(d)
    }
  }, [])
  return <group ref={ref} position={pos} />
}

function reachable(room: number, here: number, camRoom: number) {
  if (room === here || room === camRoom) return true
  const open = (r: number) => r === 0 || (rt.doorAngle[roomDefs.find((d) => d.id === r)!.door] ?? 0) > 0.03
  if (here === 0) return open(room)
  return room === 0 && open(here)
}

export function LightPool() {
  const graphics = useGame((s) => s.settings.graphics)
  const n = graphics === 'low' ? 3 : graphics === 'medium' ? 4 : 6
  return <Pool key={n} n={n} />
}

function Pool({ n }: { n: number }) {
  const lights = useMemo(() => Array.from({ length: n }, () => new THREE.PointLight('#fff', 0, 9, 2)), [n])
  const owner = useRef<(VLightData | null)[]>(Array(n).fill(null))
  const next = useRef(0)
  useFrame((s, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const t = s.clock.elapsedTime
    const hard = rt.lightsFlicker
    rt.lightsFlicker = Math.max(0, rt.lightsFlicker - dt * 0.24)
    rt.blackout = Math.max(0, rt.blackout - dt)
    for (const v of all) {
      let k = 1
      if (v.flicker) {
        k = 0.88 + Math.sin(t * 7 + v.seed) * 0.05 + Math.sin(t * 13.3 + v.seed * 2) * 0.05
        if (Math.sin(t * 0.37 + v.seed) > 0.985) k *= 0.5 + Math.random() * 0.4
        if (hard > 0) k *= Math.random() < 0.35 * hard ? 0.02 : 1 - hard * 0.5 * Math.random()
      }
      if (rt.blackout > 0 && v.flicker) k = rt.blackout < 0.5 && Math.random() < 0.4 ? 0.7 : 0
      v.now = (v.live ? v.live() : v.base) * k
      if (v.mat) v.mat.emissiveIntensity = 2.4 * k
    }
    next.current -= dt
    if (next.current <= 0) {
      next.current = 0.15
      const here = roomAt(rt.player.x, rt.player.z), cam = roomAt(rt.camPos.x, rt.camPos.z)
      const ranked: [number, VLightData][] = []
      for (const v of all) {
        if (!reachable(v.room, here, cam)) continue
        v.anchor.getWorldPosition(v.world)
        const d2 = (v.world.x - rt.player.x) ** 2 + (v.world.z - rt.player.z) ** 2
        if (d2 > 20 * 20) continue
        // lights already shining keep a small advantage so they do not swap back and forth
        ranked.push([(((v.live ? v.live() : v.base) + 0.5) / (6 + d2)) * (v.slot >= 0 ? 1.3 : 1) * (v.room === here ? 1.6 : 1), v])
      }
      ranked.sort((a, b) => b[0] - a[0])
      const want = new Set(ranked.slice(0, n).map((r) => r[1]))
      const own = owner.current
      own.forEach((v, i) => {
        if (v && (!want.has(v) || !all.has(v)) && lights[i].intensity < 0.05) {
          v.slot = -1
          own[i] = null
        }
      })
      for (const v of want) {
        if (v.slot >= 0) continue
        const i = own.indexOf(null)
        if (i < 0) break
        own[i] = v
        v.slot = i
        lights[i].color.copy(v.color)
        lights[i].distance = v.distance
        lights[i].intensity = 0
      }
      own.forEach((v) => v && ((v as any).keep = want.has(v)))
    }
    owner.current.forEach((v, i) => {
      const L = lights[i]
      if (!v) return void (L.intensity = 0)
      v.anchor.getWorldPosition(L.position)
      const goal = (v as any).keep ? v.now : 0
      // quick for flicker, but never a pop when a lamp is borrowed or released
      L.intensity += (goal - L.intensity) * Math.min(1, dt * 14)
    })
  })
  return (
    <>
      {lights.map((l, i) => (
        <primitive key={i} object={l} />
      ))}
    </>
  )
}
