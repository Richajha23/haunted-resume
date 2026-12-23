// A colony of bats in Room 04 (The Secret Basement). They hang from the ceiling until the visitor walks in, then burst
// into a swarm that comes straight at her before it circles the room and settles again. Now and then the same colony
// pours down the corridor. Either way she drops into a crouch and covers her head (Characters.tsx, 'cower').
// The whole colony is three instanced meshes, so it costs three draw calls.
import * as THREE from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { bus, react, rt } from './runtime'
import { roomAt, roomDefs, ROOM_H } from './layout'
import { audio } from './audio'
import { useGame } from '../state/store'

const ROOM = 4
const COUNT = 26
const SIZE = 1.9

function wingGeometry() {
  // a membrane stretched over four finger bones, bowed between them
  const s = new THREE.Shape()
  s.moveTo(0, 0.03)
  s.bezierCurveTo(0.05, 0.075, 0.1, 0.1, 0.135, 0.085)
  s.quadraticCurveTo(0.21, 0.09, 0.28, 0.02)
  s.quadraticCurveTo(0.225, 0.02, 0.215, -0.045)
  s.quadraticCurveTo(0.17, -0.02, 0.145, -0.075)
  s.quadraticCurveTo(0.105, -0.03, 0.07, -0.07)
  s.quadraticCurveTo(0.04, -0.03, 0, -0.045)
  const g = new THREE.ShapeGeometry(s, 6)
  g.rotateX(-Math.PI / 2)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(p.getX(i) * 22) * 0.012)
  g.computeVertexNormals()
  return g
}
function bodyGeometry() {
  const parts = [
    new THREE.SphereGeometry(0.03, 10, 8).scale(0.95, 0.9, 1.7),
    new THREE.SphereGeometry(0.02, 10, 8).translate(0, 0.008, 0.055),
    new THREE.SphereGeometry(0.009, 6, 5).scale(1, 0.8, 1.3).translate(0, 0.002, 0.075),
    new THREE.ConeGeometry(0.009, 0.034, 5).rotateZ(-0.25).translate(0.013, 0.034, 0.052),
    new THREE.ConeGeometry(0.009, 0.034, 5).rotateZ(0.25).translate(-0.013, 0.034, 0.052),
    new THREE.ConeGeometry(0.004, 0.03, 4).rotateX(-1.7).translate(0.012, -0.008, -0.055),
    new THREE.ConeGeometry(0.004, 0.03, 4).rotateX(-1.7).translate(-0.012, -0.008, -0.055),
  ].map((g) => g.toNonIndexed())
  const g = mergeGeometries(parts)!
  g.computeVertexNormals()
  return g
}

export function Bats() {
  const def = roomDefs.find((r) => r.id === ROOM)!
  const R = def.rect
  const cx = def.center[0], cz = def.center[1]
  const mesh = useMemo(() => {
    const fur = new THREE.MeshStandardMaterial({ color: '#241b17', roughness: 0.95 })
    const skin = new THREE.MeshStandardMaterial({ color: '#3a2620', roughness: 0.55, side: THREE.DoubleSide, emissive: '#1a0806', emissiveIntensity: 0.5 })
    const body = new THREE.InstancedMesh(bodyGeometry(), fur, COUNT)
    const w = wingGeometry()
    const right = new THREE.InstancedMesh(w, skin, COUNT)
    const left = new THREE.InstancedMesh(w.clone().scale(-1, 1, 1), skin, COUNT)
    for (const m of [body, left, right]) m.frustumCulled = false
    return { body, left, right }
  }, [])
  const bats = useMemo(
    () =>
      Array.from({ length: COUNT }, (_, i) => ({
        roost: new THREE.Vector3(R.minX + 0.8 + Math.random() * (R.maxX - R.minX - 1.6), ROOM_H - 0.2, R.minZ + 0.8 + Math.random() * (R.maxZ - R.minZ - 1.6)),
        pos: new THREE.Vector3(0, -9, 0),
        q: new THREE.Quaternion(),
        phase: Math.random() * 10,
        speed: 0.9 + Math.random() * 0.7,
        rad: 1.2 + Math.random() * 1.8,
        h: 1.4 + Math.random() * (ROOM_H - 2),
        dir: i % 2 ? 1 : -1,
        flap: Math.random() * 6,
        ox: (Math.random() - 0.5) * 2.2,
        oy: (Math.random() - 0.5) * 1.1,
        lag: Math.random() * 0.75,
      })),
    [],
  )
  const st = useRef({ flying: 0, wasIn: false, squeak: 0, blend: 0, rush: 0, corridor: 0, from: new THREE.Vector3(), dir: 1, hit: false })
  const T = useMemo(() => ({ o: new THREE.Object3D(), w: new THREE.Object3D(), m: new THREE.Matrix4(), v: new THREE.Vector3(), e: new THREE.Euler() }), [])

  useEffect(
    () =>
      bus.on('bats-rush', () => {
        const S = st.current, p = rt.player
        if (S.corridor > 0 || roomAt(p.x, p.z) !== 0) return
        S.corridor = 3.4
        S.dir = rt.camDir.z < 0 ? 1 : -1 // they come from the dark ahead of her
        S.from.set(0, 2.5, p.z - S.dir * 13)
        S.hit = false
        audio.bats({ x: 0, y: 2.4, z: p.z - S.dir * 9 }, 0.6)
        setTimeout(() => audio.bats({ x: 0, y: 2, z: rt.player.z }, 0.7), 900)
      }),
    [],
  )
  const duck = (ms: number) => {
    const set = useGame.getState().settings
    react('cower', ms)
    if (rt.ghost.state !== 'chasing') rt.hold = Math.max(rt.hold, ms / 1000 - 0.25)
    if (set.jumpScares) audio.yelp(0.7)
    else audio.gasp(0.5)
    rt.shake = Math.max(rt.shake, 0.35)
    rt.fear = Math.max(rt.fear, 0.85)
  }

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const t = state.clock.elapsedTime
    const S = st.current
    const p = rt.player
    const inRoom = roomAt(p.x, p.z) === ROOM
    const g = useGame.getState()
    const reading = !!g.panel || g.paused || g.mapOpen || g.settingsOpen

    // walking in disturbs them
    if (inRoom && !S.wasIn && S.flying <= 0) {
      S.flying = 14
      S.rush = 2.2
      S.hit = false
      audio.bats({ x: cx, y: ROOM_H - 0.4, z: cz }, 0.6)
      setTimeout(() => audio.bats({ x: cx + 1, y: 2, z: cz }, 0.5), 500)
    }
    S.wasIn = inRoom
    if (!reading) S.flying -= dt
    S.rush = Math.max(0, S.rush - dt)
    if (!reading) S.corridor = Math.max(0, S.corridor - dt)
    const flying = S.flying > 0
    S.blend += ((flying ? 1 : 0) - S.blend) * Math.min(1, dt * (flying ? 5 : 0.6))
    if (flying && inRoom && !reading && (S.squeak -= dt) <= 0) {
      S.squeak = 1.6 + Math.random() * 2.4
      audio.bats({ x: cx + (Math.random() - 0.5) * 4, y: 2.2, z: cz + (Math.random() - 0.5) * 4 }, 0.3)
    }
    // nobody can see them: nothing to do
    const doorOpen = (rt.doorAngle.d4 ?? 0) > 0.02
    const show = S.corridor > 0 || inRoom || doorOpen
    mesh.body.visible = mesh.left.visible = mesh.right.visible = show
    if (!show) return

    const ck = 3.4 - S.corridor
    if (S.corridor > 0 && !S.hit && ck > 0.75 && !reading) {
      S.hit = true
      duck(2100)
    }
    if (S.rush > 0 && S.rush < 1.75 && !S.hit && inRoom && !reading) {
      S.hit = true
      duck(2000)
    }
    const { o, w, m, v, e } = T
    bats.forEach((b, i) => {
      const prev = v.copy(b.pos)
      let k = S.blend
      if (S.corridor > 0) {
        // a dark river along the ceiling that breaks around her head
        k = 1
        const u = (ck - b.lag) * 8.6
        const z = S.from.z + S.dir * u
        const near = Math.exp(-(((z - p.z) / 2.2) ** 2))
        const split = (b.ox >= 0 ? 1 : -1) * (0.35 + Math.abs(b.ox) * 0.4)
        b.pos.set(
          THREE.MathUtils.clamp(b.ox * 0.75 * (1 - near) + (p.x + split) * near + Math.sin(t * 9 + i) * 0.08, -1.7, 1.7),
          THREE.MathUtils.clamp(2.5 + b.oy * (1 - near * 0.4) - near * 0.75 + Math.sin(t * 11 + i * 2) * 0.09, 0.9, 3.9),
          z,
        )
      } else {
        // wobbly circles around the room, with dives toward the visitor
        const a = b.phase + t * b.speed * b.dir
        const dive = Math.max(0, Math.sin(t * 0.7 + i)) ** 8
        let fx = cx + Math.cos(a) * b.rad + Math.sin(t * 2.3 + i) * 0.3
        let fz = cz + Math.sin(a * 1.3) * b.rad * 0.9
        let fy = b.h + Math.sin(t * 3 + i) * 0.25
        if (inRoom) {
          const rush = S.rush > 0 ? THREE.MathUtils.smoothstep(Math.sin(((2.2 - S.rush) / 2.2) * Math.PI), 0, 0.8) * 0.85 : 0
          const pull = Math.max(dive * 0.6, rush)
          fx += (p.x + b.ox * 0.35 - fx) * pull
          fz += (p.z + b.oy * 0.6 - fz) * pull
          fy += (1.75 + b.oy * 0.4 - fy) * pull
        }
        fx = THREE.MathUtils.clamp(fx, R.minX + 0.3, R.maxX - 0.3)
        fz = THREE.MathUtils.clamp(fz, R.minZ + 0.3, R.maxZ - 0.3)
        fy = THREE.MathUtils.clamp(fy, 0.8, ROOM_H - 0.3)
        b.pos.set(b.roost.x + (fx - b.roost.x) * k, b.roost.y + (fy - b.roost.y) * k, b.roost.z + (fz - b.roost.z) * k)
      }
      const dx = b.pos.x - prev.x, dy = b.pos.y - prev.y, dz = b.pos.z - prev.z, h = Math.hypot(dx, dz)
      if (k > 0.05 && h > 1e-4) e.set(-Math.atan2(dy, h) * 0.6, Math.atan2(dx, dz), 0, 'YXZ')
      else e.set(0, b.phase, 0, 'YXZ')
      e.z = (1 - k) * Math.PI // hanging upside down while roosting, wings folded
      o.position.copy(b.pos)
      b.q.slerp(o.quaternion.setFromEuler(e), k > 0.05 ? Math.min(1, dt * 14) : 1)
      o.quaternion.copy(b.q)
      o.scale.setScalar(SIZE)
      o.updateMatrix()
      mesh.body.setMatrixAt(i, o.matrix)
      b.flap += dt * (k > 0.05 ? 26 + (i % 5) * 2 : 0)
      const beat = k > 0.05 ? Math.sin(b.flap) * 0.95 + 0.15 : 1.4
      for (const s of [1, -1]) {
        w.position.set(0.018 * s, 0.006, 0.01)
        w.rotation.set(0, k > 0.05 ? Math.cos(b.flap) * 0.18 * s : 0, beat * s)
        w.updateMatrix()
        ;(s > 0 ? mesh.right : mesh.left).setMatrixAt(i, m.multiplyMatrices(o.matrix, w.matrix))
      }
    })
    for (const x of [mesh.body, mesh.left, mesh.right]) x.instanceMatrix.needsUpdate = true
  })

  return (
    <>
      <primitive object={mesh.body} />
      <primitive object={mesh.left} />
      <primitive object={mesh.right} />
    </>
  )
}
