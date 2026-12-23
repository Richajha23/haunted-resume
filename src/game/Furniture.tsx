// Furniture that does not always stay where it was put.
import * as THREE from 'three'
import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { bus, rt } from './runtime'
import { audio } from './audio'
import { CHAIRS } from './Spirits'
import { Prop } from './Props'

export function RockingChair({ id }: { id: keyof typeof CHAIRS }) {
  const g = useRef<THREE.Group>(null!)
  const C = CHAIRS[id]
  useFrame(() => void (g.current.rotation.x = rt.rock[id].a))
  return (
    <group position={[C.x, 0, C.z]} rotation={[0, C.yaw, 0]}>
      <group ref={g}>
        <Prop name="Rockingchair_01" />
      </group>
    </group>
  )
}

/** rolls a little way out of the dark, and a little further back */
export function Wheelchair() {
  const g = useRef<THREE.Group>(null!)
  const s = useRef({ t: 9 }).current
  useEffect(
    () =>
      bus.on('wheelchair', () => {
        s.t = 0
        audio.play('drag', { at: { x: -1.2, y: 0.4, z: -25.6 }, vol: 0.8, rate: 0.8 })
        audio.play('creak', { at: { x: -1.2, y: 0.4, z: -25.6 }, vol: 0.8, delay: 1.6 })
      }),
    [],
  )
  useFrame((_, dt) => {
    s.t += dt
    const k = s.t > 7 ? 0 : Math.min(1, s.t / 2.2) * (1 - THREE.MathUtils.smoothstep(s.t, 4.5, 7))
    const e = k * k * (3 - 2 * k)
    g.current.position.set(-1.25 + e * 0.16, 0, -25.6 + e * 0.6)
    g.current.rotation.y = 1.1 - e * 0.7
  })
  return (
    <group ref={g} position={[-1.25, 0, -25.6]} rotation={[0, 1.1, 0]}>
      <Prop name="wheelchair_01" scale={0.95} />
    </group>
  )
}
