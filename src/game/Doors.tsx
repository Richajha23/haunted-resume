import * as THREE from 'three'
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { doors, DoorDef } from './layout'
import { rt } from './runtime'
import { useGame } from '../state/store'
import { carvedDoor, plaqueTex } from './Decor'
import { pbr } from './pbr'
import { rooms } from '../data/resume'

function Door({ d }: { d: DoorDef }) {
  const hinge = useRef<THREE.Group>(null!)
  const plaque = useRef<THREE.MeshStandardMaterial>(null!)
  const wood = pbr('dark_wooden_planks', { color: d.width > 2 ? '#6d5340' : '#8a6a52', normal: 0.8, roughness: 0.85 })
  const brass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#8a6a3a', metalness: 0.9, roughness: 0.35 }), [])
  const room = rooms.find((r) => r.id === d.room)
  const thick = 0.08
  const brassPlate = useMemo(() => (room ? plaqueTex(room.code, room.name) : null), [room])

  useFrame((_, dt) => {
    const open = !!useGame.getState().doors[d.id]
    const cur = rt.doorAngle[d.id] ?? 0
    const target = open ? 1 : 0
    // eased hinge: slow start, heavier swing when closing by itself
    const speed = open ? 0.9 : 1.6
    let next = cur + Math.sign(target - cur) * dt * speed
    if (Math.abs(target - next) < 0.01 || Math.sign(target - next) !== Math.sign(target - cur)) next = target
    rt.doorAngle[d.id] = next
    const e = next < 0.5 ? 2 * next * next : 1 - Math.pow(-2 * next + 2, 2) / 2
    hinge.current.rotation.y = d.closed + (d.open - d.closed) * e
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
