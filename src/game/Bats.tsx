// A colony of bats in Room 04 (The Secret Basement). They hang from the ceiling until the
// visitor walks in, then burst into a squeaking swarm that circles the room and swoops low,
// and after a while they settle back to roost.
import * as THREE from 'three'
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { rt } from './runtime'
import { roomAt, roomDefs, ROOM_H } from './layout'
import { audio } from './audio'
import { useGame } from '../state/store'

const ROOM = 4
const COUNT = 18

function wingGeometry() {
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  s.bezierCurveTo(0.05, 0.06, 0.16, 0.09, 0.26, 0.05)
  s.lineTo(0.22, 0.0)
  s.quadraticCurveTo(0.19, -0.01, 0.17, -0.05)
  s.quadraticCurveTo(0.13, -0.03, 0.1, -0.06)
  s.quadraticCurveTo(0.06, -0.03, 0.03, -0.05)
  s.lineTo(0, 0)
  const g = new THREE.ShapeGeometry(s)
  g.rotateX(-Math.PI / 2)
  return g
}

export function Bats() {
  const def = roomDefs.find((r) => r.id === ROOM)!
  const R = def.rect
  const cx = def.center[0], cz = def.center[1]
  const wingGeo = useMemo(wingGeometry, [])
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2b2420', roughness: 0.7, emissive: '#1a0d0d', emissiveIntensity: 0.6, side: THREE.DoubleSide }), [])
  const eyeMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ff3030', toneMapped: false }), [])
  const refs = useRef<THREE.Group[]>([])
  const wings = useRef<{ l: THREE.Object3D; r: THREE.Object3D }[]>([])
  const bats = useMemo(
    () =>
      Array.from({ length: COUNT }, (_, i) => ({
        roost: new THREE.Vector3(R.minX + 0.8 + Math.random() * (R.maxX - R.minX - 1.6), ROOM_H - 0.22, R.minZ + 0.8 + Math.random() * (R.maxZ - R.minZ - 1.6)),
        pos: new THREE.Vector3(),
        phase: Math.random() * 10,
        speed: 0.9 + Math.random() * 0.7,
        rad: 1.2 + Math.random() * 1.8,
        h: 1.4 + Math.random() * (ROOM_H - 2),
        dir: i % 2 ? 1 : -1,
        flap: Math.random() * 6,
      })),
    [],
  )
  const st = useRef({ flying: 0, wasIn: false, squeak: 0, blend: 0 })

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const t = state.clock.elapsedTime
    const S = st.current
    const p = rt.player
    const inRoom = roomAt(p.x, p.z) === ROOM
    const g = useGame.getState()
    const reading = !!g.panel || g.paused

    // walking in disturbs them
    if (inRoom && !S.wasIn && S.flying <= 0) {
      S.flying = 14
      audio.bats({ x: cx, y: ROOM_H - 0.4, z: cz }, 0.5)
      setTimeout(() => audio.bats({ x: cx + 1, y: 2, z: cz }, 0.4), 500)
      rt.fear = Math.max(rt.fear, 0.6)
    }
    S.wasIn = inRoom
    if (!reading) S.flying -= dt
    const flying = S.flying > 0
    S.blend += ((flying ? 1 : 0) - S.blend) * Math.min(1, dt * (flying ? 3 : 0.6))
    if (flying && inRoom) {
      S.squeak -= dt
      if (S.squeak <= 0) {
        S.squeak = 1.2 + Math.random() * 2
        audio.bats({ x: cx + (Math.random() - 0.5) * 4, y: 2.2, z: cz + (Math.random() - 0.5) * 4 }, 0.3)
      }
    }

    bats.forEach((b, i) => {
      const grp = refs.current[i]
      const w = wings.current[i]
      if (!grp || !w) return
      // flight path: wobbly circles around the room, with dives toward the visitor
      const a = b.phase + t * b.speed * b.dir
      const dive = Math.max(0, Math.sin(t * 0.7 + i)) ** 8
      let fx = cx + Math.cos(a) * b.rad + Math.sin(t * 2.3 + i) * 0.3
      let fz = cz + Math.sin(a * 1.3) * b.rad * 0.9
      let fy = b.h + Math.sin(t * 3 + i) * 0.25
      if (inRoom) {
        fx += (p.x - fx) * dive * 0.6
        fz += (p.z - fz) * dive * 0.6
        fy += (1.7 - fy) * dive * 0.7
      }
      fx = THREE.MathUtils.clamp(fx, R.minX + 0.3, R.maxX - 0.3)
      fz = THREE.MathUtils.clamp(fz, R.minZ + 0.3, R.maxZ - 0.3)
      fy = THREE.MathUtils.clamp(fy, 0.8, ROOM_H - 0.3)
      const k = S.blend
      const prev = b.pos.clone()
      b.pos.set(b.roost.x + (fx - b.roost.x) * k, b.roost.y + (fy - b.roost.y) * k, b.roost.z + (fz - b.roost.z) * k)
      grp.position.copy(b.pos)
      const v = b.pos.clone().sub(prev)
      if (k > 0.05 && v.lengthSq() > 1e-6) grp.rotation.set(0, Math.atan2(v.x, v.z), 0)
      // hanging upside down while roosting, wings folded
      grp.rotation.z = (1 - k) * Math.PI
      b.flap += dt * (k > 0.05 ? 22 : 0)
      const beat = k > 0.05 ? Math.sin(b.flap) * 0.9 : 1.35
      w.l.rotation.z = beat
      w.r.rotation.z = -beat
    })
  })

  return (
    <group>
      {bats.map((_, i) => (
        <group key={i} ref={(o) => o && (refs.current[i] = o)} scale={2}>
          <mesh material={mat} scale={[0.6, 0.6, 1]}>
            <sphereGeometry args={[0.045, 8, 6]} />
          </mesh>
          <mesh material={mat} position={[0, 0.01, 0.05]}>
            <sphereGeometry args={[0.028, 8, 6]} />
          </mesh>
          {[-1, 1].map((sx) => (
            <mesh key={sx} material={mat} position={[0.016 * sx, 0.045, 0.06]}>
              <coneGeometry args={[0.009, 0.03, 4]} />
            </mesh>
          ))}
          {[-1, 1].map((sx) => (
            <mesh key={'e' + sx} material={eyeMat} position={[0.011 * sx, 0.015, 0.076]}>
              <sphereGeometry args={[0.005, 6, 4]} />
            </mesh>
          ))}
          <group ref={(o) => { if (o) { wings.current[i] = wings.current[i] || ({} as any); wings.current[i].l = o } }} position={[-0.02, 0, 0]}>
            <mesh material={mat} geometry={wingGeo} scale={[-1, 1, 1]} />
          </group>
          <group ref={(o) => { if (o) { wings.current[i] = wings.current[i] || ({} as any); wings.current[i].r = o } }} position={[0.02, 0, 0]}>
            <mesh material={mat} geometry={wingGeo} />
          </group>
        </group>
      ))}
    </group>
  )
}
