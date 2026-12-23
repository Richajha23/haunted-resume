import * as THREE from 'three'
import { useMemo, useRef } from 'react'
import { audio } from './audio'
import { useFrame } from '@react-three/fiber'
import { doors, DoorDef } from './layout'
import { react, rt } from './runtime'
import { useGame } from '../state/store'
import { carvedDoor, plaqueTex } from './Decor'
import { pbr } from './pbr'
import { rooms } from '../data/resume'

function Door({ d }: { d: DoorDef }) {
  const hinge = useRef<THREE.Group>(null!)
  const plaque = useRef<THREE.MeshStandardMaterial>(null!)
  const solid = pbr('dark_wooden_planks', { color: d.width > 2 ? '#6d5340' : '#8a6a52', normal: 0.8, roughness: 0.85 })
  // each leaf can thin out on its own when it swings between the camera and the visitor
  const wood = useMemo(() => {
    const m = solid.clone()
    m.onBeforeCompile = solid.onBeforeCompile
    m.customProgramCacheKey = solid.customProgramCacheKey
    return m
  }, [solid])
  const extras = useRef<THREE.Group>(null!)
  const clear = useRef(1)
  const brass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#8a6a3a', metalness: 0.9, roughness: 0.35 }), [])
  const room = rooms.find((r) => r.id === d.room)
  const thick = 0.08
  const brassPlate = useMemo(() => (room ? plaqueTex(room.code, room.name) : null), [room])

  useFrame((_, dt) => {
    const open = !!useGame.getState().doors[d.id]
    const cur = rt.doorAngle[d.id] ?? 0
    const target = open ? 1 : 0
    // eased hinge: slow start, heavier swing when closing by itself
    const flung = !open && rt.slam[d.id]
    const speed = open ? 0.9 : flung ? 5.5 : 1.6
    let next = cur + Math.sign(target - cur) * dt * speed
    if (Math.abs(target - next) < 0.01 || Math.sign(target - next) !== Math.sign(target - cur)) next = target
    rt.doorAngle[d.id] = next
    if (flung && next === 0) {
      rt.slam[d.id] = false
      const far = Math.hypot(d.center[0] - rt.player.x, d.center[1] - rt.player.z)
      audio.slam({ x: d.center[0], y: 1.2, z: d.center[1] }, true)
      rt.shake = Math.max(rt.shake, 0.5 / (1 + far * 0.2))
      if (far < 11) react('startle', 900)
    }
    const e = next < 0.5 ? 2 * next * next : 1 - Math.pow(-2 * next + 2, 2) / 2
    hinge.current.rotation.y = d.closed + (d.open - d.closed) * e
    // an open leaf must never hide her: is it on the line from the camera to the visitor?
    let hide = false
    if (next > 0.05 && !useGame.getState().settings.firstPerson) {
      const a = hinge.current.rotation.y, hx = d.hinge[0], hz = d.hinge[1], ex = hx + Math.cos(a) * d.width, ez = hz - Math.sin(a) * d.width
      const cx = rt.camPos.x, cz = rt.camPos.z, side = (px: number, pz: number, qx: number, qz: number, rx: number, rz: number) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px)
      const cross = (px: number, pz: number) => side(hx, hz, ex, ez, cx, cz) * side(hx, hz, ex, ez, px, pz) < 0 && side(cx, cz, px, pz, hx, hz) * side(cx, cz, px, pz, ex, ez) < 0
      // three sight lines: her middle and both shoulders. Also a leaf the lens is about to touch
      const rx = Math.cos(rt.camYaw) * 0.3, rz = -Math.sin(rt.camYaw) * 0.3
      const u = THREE.MathUtils.clamp(((cx - hx) * (ex - hx) + (cz - hz) * (ez - hz)) / (d.width * d.width), 0, 1)
      hide = cross(rt.player.x, rt.player.z) || cross(rt.player.x + rx, rt.player.z + rz) || cross(rt.player.x - rx, rt.player.z - rz) || Math.hypot(cx - hx - u * (ex - hx), cz - hz - u * (ez - hz)) < 0.32
    }
    clear.current += ((hide ? 0.12 : 1) - clear.current) * (1 - Math.exp(-dt * 12))
    const see = clear.current > 0.97
    if (wood.transparent === see) {
      wood.transparent = !see
      wood.depthWrite = see
      wood.needsUpdate = true
    }
    wood.opacity = see ? 1 : clear.current
    extras.current.visible = clear.current > 0.6
    if (plaque.current && room) {
      const discovered = useGame.getState().discovered.includes(d.room)
      plaque.current.emissiveIntensity = discovered ? 0.9 : 0.25 + Math.sin(performance.now() / 600) * 0.1
    }
  })

  const interact = `door:${d.id}`
  return (
    <group position={[d.hinge[0], 0, d.hinge[1]]}>
      <group ref={hinge}>
        <mesh material={wood} position={[d.width / 2, d.height / 2, 0]} castShadow receiveShadow userData={{ interact }}>
          <primitive object={carvedDoor(d.width - 0.02, d.height - 0.02, thick)} attach="geometry" />
        </mesh>
        <group ref={extras}>
        {[-1, 1].map((s) => (
          <group key={s} position={[d.width - 0.16, d.height * 0.45, (s * thick) / 2 + s * 0.03]}>
            <mesh material={brass}>
              <sphereGeometry args={[0.035, 10, 8]} />
            </mesh>
            <mesh material={brass} position={[0, 0, -s * 0.015]}>
              <cylinderGeometry args={[0.04, 0.04, 0.01, 12]} />
            </mesh>
          </group>
        ))}
        {room && !d.exit && (
          <mesh position={[d.width / 2, d.height * 0.655, -thick / 2 - 0.008]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[0.52, 0.173]} />
            <meshStandardMaterial ref={plaque} map={brassPlate} emissiveMap={brassPlate} metalness={0.45} roughness={0.42} emissive={room.theme} emissiveIntensity={0.3} />
          </mesh>
        )}
        {room && !d.exit && (
          <mesh position={[d.width / 2, d.height * 0.655, thick / 2 + 0.008]}>
            <planeGeometry args={[0.52, 0.173]} />
            <meshStandardMaterial map={brassPlate} emissiveMap={brassPlate} metalness={0.45} roughness={0.42} emissive={room.theme} emissiveIntensity={0.3} />
          </mesh>
        )}
        </group>
      </group>
      {/* frame */}
      <DoorFrame d={d} />
    </group>
  )
}

function DoorFrame({ d }: { d: DoorDef }) {
  const m = pbr('dark_wooden_planks', { color: '#4f3c30', normal: 0.6 })
  // frame is built in hinge space with rotation = closed angle so it lines the opening
  const w = d.width
  return (
    <group rotation={[0, d.closed, 0]}>
      <mesh material={m} position={[-0.06, d.height / 2, 0]}>
        <boxGeometry args={[0.12, d.height + 0.1, 0.3]} />
      </mesh>
      <mesh material={m} position={[w + 0.06, d.height / 2, 0]}>
        <boxGeometry args={[0.12, d.height + 0.1, 0.3]} />
      </mesh>
      <mesh material={m} position={[w / 2, d.height + 0.08, 0]}>
        <boxGeometry args={[w + 0.36, 0.16, 0.32]} />
      </mesh>
    </group>
  )
}

export function Doors() {
  return (
    <>
      {doors.map((d) => (
        <Door key={d.id} d={d} />
      ))}
    </>
  )
}
