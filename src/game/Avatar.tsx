import * as THREE from 'three'
import { useMemo, useRef, useEffect, useState, Suspense, Component, ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF, useAnimations } from '@react-three/drei'
import { rt } from './runtime'
import { avatarRefs } from './refs'
import { PlayerCharacter, RichaCharacter } from './Characters'
import { useGame } from '../state/store'

// ------------------------------------------------------------------------------------------
// Richa's playable character.
//
// The default is a procedurally built, jointed human figure: long dark centre-parted hair,
// adventurer look: white tank crop top, dark cargo trousers, leather belt and crossbody strap, brown boots, hair pulled back into a long ponytail and a handheld flashlight. It is NOT a scan of her face.
//
// To use a real personalised 3D model, export a rigged GLB (e.g. from Avaturn / Ready Player Me /
// Blender) to /public/models/richa.glb with animation clips named Idle, Walk and Run.
// The game detects the file automatically and uses it instead. See README.md.
// ------------------------------------------------------------------------------------------

export { avatarRefs }

const SKIN = '#c8937a'
const SWEATER = '#e8e4dc' // fitted white tank crop top
const NAVY = '#3a3b41'
const DENIM = '#24252a' // dark cargo trousers
const SHIRT = '#eef1f5'
const HAIR = '#1c120d'

function mat(color: string, rough = 0.85, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra })
}

export type Who = 'richa' | 'visitor'

/** who: 'richa' is the trapped girl; 'visitor' is the person playing (hooded jacket, jeans, short hair, flashlight) */
export function ProceduralAvatar({ who = 'richa' }: { who?: Who }) {
  const V_ = who === 'visitor'
  const m = useMemo(
    () => ({
      skin: mat(V_ ? '#b98568' : SKIN, 0.6),
      sweater: mat(V_ ? '#2e3a33' : SWEATER, V_ ? 0.85 : 0.6),
      sleeve: mat(V_ ? '#2e3a33' : SKIN, V_ ? 0.85 : 0.6),
      skirt: mat(DENIM, 0.75, { side: THREE.DoubleSide }),
      boot: mat('#2a1d15', 0.55, { metalness: 0.05 }),
      leather: mat('#5a3622', 0.6),
      buckle: mat('#b9bcc2', 0.3, { metalness: 0.9 }),
      navy: mat(NAVY, 0.8),
      denim: mat(V_ ? '#27344a' : DENIM, 0.9),
      hair: mat(HAIR, 0.55, { metalness: 0.05 }),
      white: mat('#0f0f12', 0.35, { metalness: 0.2 }),
      sole: mat('#050505', 0.8),
      shirt: mat(SHIRT, 0.8),
      eye: mat('#f2eee8', 0.3),
      iris: mat('#1e120c', 0.2),
      lips: mat(V_ ? '#8e5a4c' : '#a5615a', 0.5),
      brow: mat('#1a100c', 0.8),
      metal: mat('#2b2b2e', 0.35, { metalness: 0.8 }),
      lens: new THREE.MeshStandardMaterial({ color: '#fff7e0', emissive: '#fff2c8', emissiveIntensity: 0 }),
      scrunchie: mat('#d9d6d0', 0.9),
    }),
    [],
  )

  const root = useRef<THREE.Group>(null!)
  const hips = useRef<THREE.Group>(null!)
  const torso = useRef<THREE.Group>(null!)
  const chest = useRef<THREE.Group>(null!)
  const head = useRef<THREE.Group>(null!)
  const eyes = useRef<THREE.Group>(null!)
  const hairBack = useRef<THREE.Mesh>(null!)
  const lSh = useRef<THREE.Group>(null!)
  const rSh = useRef<THREE.Group>(null!)
  const lEl = useRef<THREE.Group>(null!)
  const rEl = useRef<THREE.Group>(null!)
  const lHip = useRef<THREE.Group>(null!)
  const rHip = useRef<THREE.Group>(null!)
  const lKn = useRef<THREE.Group>(null!)
  const rKn = useRef<THREE.Group>(null!)
  const hand = useRef<THREE.Group>(null!)
  const st = useRef({ phase: 0, blink: 2.5, blinkT: 0, look: 0, lookT: 0, lookTarget: 0, actT: 0, lastAction: 'none' })

  useEffect(() => {
    if (!V_) return
    avatarRefs.hand = hand.current
    return () => {
      avatarRefs.hand = null
    }
  }, [])

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const s = st.current
    const t = state.clock.elapsedTime
    const D = V_ ? { speed: rt.speed, action: rt.action, fear: rt.fear } : rt.richa
    const flash = V_ && useGame.getState().flashlight
    const speed = D.speed
    const running = speed > 3
    const moving = speed > 0.2
    if (D.action !== s.lastAction) {
      s.lastAction = D.action
      s.actT = 0
    }
    s.actT += dt

    // stride
    s.phase += dt * (running ? 9.5 : 6.2) * Math.min(1, speed / 1.8)
    const amp = moving ? (running ? 0.85 : 0.5) * Math.min(1, speed / 1.6) : 0
    const sw = Math.sin(s.phase)
    const lerp = (o: THREE.Object3D, ax: 'x' | 'y' | 'z', v: number, k = 12) => {
      o.rotation[ax] += (v - o.rotation[ax]) * Math.min(1, dt * k)
    }

    // legs
    lerp(lHip.current, 'x', sw * amp)
    lerp(rHip.current, 'x', -sw * amp)
    lerp(lKn.current, 'x', -Math.max(0, -Math.cos(s.phase)) * amp * 1.4 - (moving ? 0.05 : 0))
    lerp(rKn.current, 'x', -Math.max(0, Math.cos(s.phase)) * amp * 1.4 - (moving ? 0.05 : 0))

    // body
    const breath = Math.sin(t * (running ? 5 : 1.6)) * (running ? 0.02 : 0.012)
    chest.current.scale.set(1 + breath, 1 + breath * 0.6, 1 + breath)
    let hipY = 0.92 + (moving ? Math.abs(Math.cos(s.phase)) * (running ? 0.04 : 0.025) : 0)
    let lean = running ? 0.22 : moving ? 0.06 : 0
    let torsoYaw = 0
    let headYaw = 0
    let headPitch = 0
    let lArm = -sw * amp * 0.9
    let rArm = sw * amp * 0.9
    let lElb = 0.15 + (running ? 0.9 : 0.2)
    let rElb = 0.15 + (running ? 0.9 : 0.2)
    let lArmZ = -0.08
    let rArmZ = 0.08

    // idle nervous look-around
    if (!moving) {
      s.lookT -= dt
      if (s.lookT <= 0) {
        s.lookT = 1.5 + Math.random() * 3
        s.lookTarget = (Math.random() - 0.5) * 1.2
      }
      s.look += (s.lookTarget - s.look) * Math.min(1, dt * 2.5)
      headYaw = s.look
    } else s.look *= 0.9

    // flashlight arm: right arm raised forward
    if (flash && D.action === 'none') {
      rArm = 1.15 + Math.sin(t * 1.3) * 0.02
      rElb = 0.25
      rArmZ = 0.02
    }

    // actions
    const a = D.action
    const at = s.actT
    if (a === 'door') {
      const k = Math.sin(Math.min(1, at / 0.9) * Math.PI)
      lArm = 1.3 * k + lArm * (1 - k)
      lElb = 0.4
      lean = 0.1 * k
    } else if (a === 'fear') {
      const k = Math.min(1, at / 0.25)
      lArm = 2.2 * k
      rArm = flash ? rArm : 2.0 * k
      lElb = 1.9 * k
      rElb = flash ? rElb : 1.9 * k
      lArmZ = 0.3 * k
      rArmZ = -0.3 * k
      hipY -= 0.12 * k
      lean = -0.15 * k
      headPitch = 0.35 * k
    } else if (a === 'lookback') {
      const k = Math.min(1, at / 0.5)
      torsoYaw = 0.9 * k
      headYaw = 1.25 * k
      lArm = 0.3 * k
    } else if (a === 'wake') {
      // kneeling on the floor -> standing up
      const k = THREE.MathUtils.smoothstep(at, 0.4, 2.6)
      hipY = 0.5 + 0.42 * k
      lean = 0.5 * (1 - k)
      headPitch = 0.4 * (1 - k)
      lHip.current.rotation.x = 1.4 * (1 - k)
      rHip.current.rotation.x = 0.2 * (1 - k)
      lKn.current.rotation.x = -2.2 * (1 - k)
      rKn.current.rotation.x = -2.4 * (1 - k)
      lArm = 0.6 * (1 - k)
      rArm = 0.6 * (1 - k)
      if (at > 2.6) headYaw = Math.sin(at * 1.4) * 0.7
    } else if (a === 'listen') {
      // heard something: freezes, crouches a little, sweeps head and flashlight left and right
      const k = Math.min(1, at / 0.3)
      headYaw = Math.sin(at * 2.2) * 1.05 * k
      torsoYaw = Math.sin(at * 2.2 - 0.5) * 0.4 * k
      headPitch = -0.05
      hipY -= 0.05 * k
      lean = 0.1 * k
      lArm = 0.35 * k
      lElb = 0.9 * k
      if (flash) rArm = 1.05 + Math.sin(at * 2.2 - 0.3) * 0.12
    } else if (a === 'chained') {
      // kneeling, wrists chained above her head, struggling now and then
      const tug = Math.max(0, Math.sin(t * 0.9)) ** 6
      // upright kneel: knees on the floor, shins flat behind her
      hipY = 0.5
      lean = 0.06 + tug * 0.1
      headPitch = 0.3 - tug * 0.35
      torsoYaw = Math.sin(t * 1.3) * 0.12 + Math.sin(t * 17) * 0.03 * tug
      headYaw = s.look * 0.6
      lHip.current.rotation.x = 0.12
      rHip.current.rotation.x = 0.08
      lKn.current.rotation.x = -1.5
      rKn.current.rotation.x = -1.52
      lArm = 2.75 + tug * 0.15
      rArm = 2.75 + tug * 0.15
      lArmZ = 0.32
      rArmZ = -0.32
      lElb = 0.35 + tug * 0.4
      rElb = 0.35 + tug * 0.4
    } else if (a === 'grabbed') {
      // dragged backwards by the ghost, reaching out for help
      const shake = Math.sin(t * 19) * 0.05
      lean = -0.32
      hipY -= 0.06
      lArm = 1.55 + shake
      rArm = 1.45 - shake
      lElb = 0.15
      rElb = 0.2
      lArmZ = -0.1
      rArmZ = 0.1
      headPitch = -0.15
      torsoYaw = shake * 2
      lKn.current.rotation.x = -0.35
      rKn.current.rotation.x = -0.2
    } else if (a === 'pickup') {
      const k = Math.sin(Math.min(1, at / 1.2) * Math.PI)
      lean = 0.7 * k
      rArm = 1.0 * k
      hipY -= 0.18 * k
      lKn.current.rotation.x = -0.5 * k
      rKn.current.rotation.x = -0.5 * k
    }

    // running away from her: deeper lean, pumping arms, panicked glances over the shoulder
    if (a === 'none' && running && D.fear > 0.45) {
      lean = 0.32
      lArm *= 1.25
      if (!flash) rArm *= 1.25
      const glance = Math.sin(t * 1.4)
      if (glance > 0.8) {
        headYaw = 1.15
        torsoYaw = 0.35
      }
    }

    hips.current.position.y += (hipY - hips.current.position.y) * Math.min(1, dt * 10)
    lerp(torso.current, 'x', lean, 8)
    lerp(torso.current, 'y', torsoYaw, 6)
    lerp(head.current, 'y', headYaw, 6)
    lerp(head.current, 'x', headPitch + (moving ? Math.sin(s.phase * 2) * 0.03 : 0), 6)
    lerp(lSh.current, 'x', lArm)
    lerp(rSh.current, 'x', rArm)
    lerp(lSh.current, 'z', lArmZ)
    lerp(rSh.current, 'z', rArmZ)
    lerp(lEl.current, 'x', lElb)
    lerp(rEl.current, 'x', rElb)

    // hair sway
    if (hairBack.current) hairBack.current.rotation.x = 0.08 + lean * 0.6 + (moving ? Math.sin(s.phase) * 0.04 : Math.sin(t) * 0.01)

    // blink
    s.blink -= dt
    if (s.blink <= 0) {
      s.blinkT = 0.13
      s.blink = 2.2 + Math.random() * 3.5
    }
    if (s.blinkT > 0) s.blinkT -= dt
    eyes.current.scale.y = s.blinkT > 0 ? 0.1 : 1

    m.lens.emissiveIntensity = flash ? 3 : 0
    hand.current.visible = V_
  })

  const V = (x: number, y: number, z: number) => [x, y, z] as [number, number, number]

  const arm = (side: 1 | -1, sh: any, el: any, isRight: boolean) => (
    <group ref={sh} position={V(0.2 * side, 0.4, 0)}>
      {/* sleeveless: bare shoulder and arm */}
      <mesh material={m.sleeve} position={V(0, -0.03, 0)} castShadow>
        <sphereGeometry args={[V_ ? 0.062 : 0.052, 12, 10]} />
      </mesh>
      <mesh material={m.sleeve} position={V(0, -0.15, 0)} castShadow>
        <capsuleGeometry args={[V_ ? 0.052 : 0.042, 0.2, 4, 10]} />
      </mesh>
      <group ref={el} position={V(0, -0.29, 0)}>
        <mesh material={m.sleeve} position={V(0, -0.12, 0)} castShadow>
          <capsuleGeometry args={[V_ ? 0.046 : 0.037, 0.19, 4, 10]} />
        </mesh>
        <mesh material={m.skin} position={V(0, -0.3, 0)} scale={V(0.8, 1.15, 0.55)}>
          <sphereGeometry args={[0.048, 12, 10]} />
        </mesh>
        {isRight && (
          <group ref={hand} position={V(0, -0.31, -0.02)} rotation={[-Math.PI / 2, 0, 0]}>
            <mesh material={m.metal} position={V(0, 0.02, 0)}>
              <cylinderGeometry args={[0.02, 0.018, 0.2, 10]} />
            </mesh>
            <mesh material={m.metal} position={V(0, 0.13, 0)}>
              <cylinderGeometry args={[0.032, 0.022, 0.06, 12]} />
            </mesh>
            <mesh material={m.lens} position={V(0, 0.162, 0)}>
              <cylinderGeometry args={[0.028, 0.028, 0.005, 12]} />
            </mesh>
          </group>
        )}
      </group>
    </group>
  )

  const leg = (side: 1 | -1, hp: any, kn: any) => (
    <group ref={hp} position={V(0.09 * side, 0, 0)}>
      <mesh material={m.denim} position={V(0, -0.22, 0)} castShadow>
        <cylinderGeometry args={[0.08, 0.066, 0.44, 12]} />
      </mesh>
      {/* cargo pocket on the outer thigh */}
      <mesh material={m.denim} position={V(0.072 * side, -0.27, 0)} castShadow>
        <boxGeometry args={[0.03, 0.12, 0.09]} />
      </mesh>
      <group ref={kn} position={V(0, -0.44, 0)}>
        <mesh material={m.denim} position={V(0, -0.15, 0)} castShadow>
          <cylinderGeometry args={[0.064, 0.056, 0.3, 12]} />
        </mesh>
        {/* brown leather boots */}
        <mesh material={m.boot} position={V(0, -0.36, 0)} castShadow>
          <cylinderGeometry args={[0.052, 0.05, 0.16, 12]} />
        </mesh>
        <group position={V(0, -0.45, -0.035)}>
          <mesh material={m.boot} position={V(0, 0.02, 0)}>
            <boxGeometry args={[0.095, 0.07, 0.24]} />
          </mesh>
          <mesh material={m.sole} position={V(0, -0.02, 0)}>
            <boxGeometry args={[0.105, 0.025, 0.26]} />
          </mesh>
        </group>
      </group>
    </group>
  )

  return (
    <group ref={root}>
      <group ref={hips} position={V(0, 0.92, 0)}>
        {leg(-1, lHip, lKn)}
        {leg(1, rHip, rKn)}
        {/* trouser waist + wide leather belt with a metal buckle */}
        <mesh material={m.denim} position={V(0, 0.0, 0)} castShadow>
          <cylinderGeometry args={[0.15, 0.17, 0.16, 18]} />
        </mesh>
        <mesh material={m.leather} position={V(0, 0.075, 0)}>
          <cylinderGeometry args={[0.155, 0.155, 0.04, 20]} />
        </mesh>
        <mesh material={m.buckle} position={V(0, 0.075, -0.156)}>
          <boxGeometry args={[0.045, 0.035, 0.008]} />
        </mesh>
        <group ref={torso} position={V(0, 0.1, 0)}>
          {/* bare midriff between the tank top and the trousers */}
          <mesh material={V_ ? m.sweater : m.skin} position={V(0, 0.03, 0)} castShadow>
            <cylinderGeometry args={[V_ ? 0.16 : 0.142, V_ ? 0.168 : 0.15, 0.1, 16]} />
          </mesh>
          <group ref={chest}>
            <mesh material={m.sweater} position={V(0, 0.27, 0)} castShadow>
              <cylinderGeometry args={[0.18, 0.148, 0.34, 16]} />
            </mesh>
            {/* rounded shoulders */}
            <mesh material={m.sweater} position={V(0, 0.42, 0)} scale={V(1, 0.45, 0.75)}>
              <sphereGeometry args={[0.2, 16, 10]} />
            </mesh>
            {/* scoop neckline of the tank top */}
            {!V_ && (
              <mesh material={m.skin} position={V(0, 0.42, -0.11)} rotation={[0.55, 0, 0]} scale={V(1.25, 0.75, 0.3)}>
                <sphereGeometry args={[0.07, 12, 8]} />
              </mesh>
            )}
            {V_ && (
              <>
                {/* hood lying on the back of the jacket, and the front zip */}
                <mesh material={m.sweater} position={V(0, 0.46, 0.11)} scale={V(1.2, 0.7, 0.8)}>
                  <sphereGeometry args={[0.1, 14, 10]} />
                </mesh>
                <mesh material={m.metal} position={V(0, 0.25, -0.172)}>
                  <boxGeometry args={[0.008, 0.36, 0.006]} />
                </mesh>
              </>
            )}
            {/* leather crossbody strap over the left shoulder, with buckles, to a pack on the back */}
            <mesh material={m.leather} position={V(-0.02, 0.27, -0.172)} rotation={[0.05, 0, -0.62]}>
              <boxGeometry args={[0.045, 0.46, 0.012]} />
            </mesh>
            <mesh material={m.leather} position={V(-0.02, 0.27, 0.172)} rotation={[-0.05, 0, 0.62]}>
              <boxGeometry args={[0.045, 0.46, 0.012]} />
            </mesh>
            <mesh material={m.leather} position={V(-0.155, 0.44, 0)} rotation={[0, 0, 0.5]}>
              <boxGeometry args={[0.05, 0.03, 0.36]} />
            </mesh>
            {[0.36, 0.31].map((y, i) => (
              <mesh key={i} material={m.buckle} position={V(-0.085 + i * 0.03, y, -0.18)} rotation={[0, 0, -0.62]}>
                <boxGeometry args={[0.06, 0.018, 0.01]} />
              </mesh>
            ))}
            <mesh material={m.leather} position={V(0.06, 0.12, 0.2)} castShadow>
              <boxGeometry args={[0.16, 0.2, 0.08]} />
            </mesh>
            {arm(-1, lSh, lEl, false)}
            {arm(1, rSh, rEl, true)}
            {/* neck */}
            <mesh material={m.skin} position={V(0, 0.52, 0)}>
              <cylinderGeometry args={[0.045, 0.05, 0.1, 12]} />
            </mesh>
            <group ref={head} position={V(0, 0.62, 0)}>
              <mesh material={m.skin} scale={V(0.88, 1.12, 0.95)} castShadow>
                <sphereGeometry args={[0.1, 20, 16]} />
              </mesh>
              {/* face */}
              <group ref={eyes} position={V(0, 0.015, -0.085)}>
                {[-1, 1].map((sx) => (
                  <group key={sx} position={V(0.034 * sx, 0, 0)}>
                    <mesh material={m.eye} scale={V(1, 0.6, 0.5)}>
                      <sphereGeometry args={[0.016, 10, 8]} />
                    </mesh>
                    <mesh material={m.iris} position={V(0, 0, -0.007)}>
                      <sphereGeometry args={[0.008, 8, 6]} />
                    </mesh>
                  </group>
                ))}
              </group>
              {[-1, 1].map((sx) => (
                <mesh key={sx} material={m.brow} position={V(0.035 * sx, 0.042, -0.088)} rotation={[0, 0, -0.12 * sx]}>
                  <boxGeometry args={[0.03, 0.006, 0.006]} />
                </mesh>
              ))}
              <mesh material={m.skin} position={V(0, -0.012, -0.098)} rotation={[-0.3, 0, 0]}>
                <coneGeometry args={[0.012, 0.035, 6]} />
              </mesh>
              <mesh material={m.lips} position={V(0, -0.052, -0.088)} scale={V(1, 0.45, 0.5)}>
                <sphereGeometry args={[0.019, 10, 6]} />
              </mesh>
              {/* hair: centre-parted, pulled back into a long ponytail */}
              <mesh material={m.hair} position={V(0, 0.028, 0.008)} scale={V(0.95, 1.05, 1.02)}>
                <sphereGeometry args={[0.108, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
              </mesh>
              <mesh material={m.skin} position={V(0, 0.14, -0.02)}>
                <boxGeometry args={[0.004, 0.003, 0.09]} />
              </mesh>
              {!V_ && (
                <>
              {[-1, 1].map((sx) => (
                <mesh key={sx} material={m.hair} position={V(0.083 * sx, -0.06, -0.035)} rotation={[0.1, 0, 0.1 * sx]} scale={V(0.35, 1, 0.35)}>
                  <capsuleGeometry args={[0.03, 0.16, 4, 8]} />
                </mesh>
              ))}
              {/* hair gathered at the back of the head + tie */}
              <mesh material={m.hair} position={V(0, -0.01, 0.095)} scale={V(1, 0.9, 0.8)}>
                <sphereGeometry args={[0.055, 12, 10]} />
              </mesh>
              <mesh material={m.leather} position={V(0, -0.05, 0.12)} rotation={[1.3, 0, 0]}>
                <torusGeometry args={[0.025, 0.008, 6, 12]} />
              </mesh>
              <mesh ref={hairBack} material={m.hair} position={V(0, -0.24, 0.12)} scale={V(0.6, 1, 0.55)}>
                <capsuleGeometry args={[0.06, 0.48, 4, 12]} />
              </mesh>
                </>
              )}
            </group>
          </group>
        </group>
      </group>
    </group>
  )
}

// ---------- optional GLB avatar ----------

function GLBAvatar({ url }: { url: string }) {
  const { scene, animations } = useGLTF(url)
  const ref = useRef<THREE.Group>(null!)
  const { actions } = useAnimations(animations, ref)
  const cur = useRef<string>('')
  const handObj = useRef<THREE.Object3D>(new THREE.Object3D())

  useEffect(() => {
    scene.traverse((o: any) => {
      if (o.isMesh) o.castShadow = true
    })
    const box = new THREE.Box3().setFromObject(scene)
    const h = box.max.y - box.min.y
    if (h > 0) scene.scale.setScalar(1.62 / h)
    let rightHand: THREE.Object3D | null = null
    scene.traverse((o) => {
      if (!rightHand && /right.?hand|hand_?r\b|RightHand/i.test(o.name)) rightHand = o
    })
    const target = (rightHand as THREE.Object3D | null) ?? scene
    target.add(handObj.current)
  }, [scene])

  useFrame(() => {
    const find = (n: string) => Object.entries(actions).find(([k]) => k.toLowerCase().includes(n.toLowerCase()))?.[1]
    // optional clips for reactions; falls back to locomotion when a clip is missing
    const ACTION_CLIPS: Record<string, string> = { door: 'OpenDoor', fear: 'Fear', lookback: 'LookBack', listen: 'LookAround', wake: 'StandUp', pickup: 'PickUp', chained: 'Chained', grabbed: 'Grabbed' }
    const D = rt.richa
    const clip = ACTION_CLIPS[D.action]
    const loco = D.speed > 3 ? 'Run' : D.speed > 0.2 ? 'Walk' : 'Idle'
    const want = clip && find(clip) ? clip : loco
    if (want !== cur.current) {
      const next = find(want) ?? find('Idle')
      const prev = find(cur.current)
      prev?.fadeOut(0.25)
      next?.reset().fadeIn(0.25).play()
      cur.current = want
    }
  })
  return <primitive ref={ref} object={scene} rotation={[0, Math.PI, 0]} />
}

export class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { err: boolean }> {
  state = { err: false }
  static getDerivedStateFromError() {
    return { err: true }
  }
  render() {
    return this.state.err ? this.props.fallback : this.props.children
  }
}

export const AVATAR_GLB = '/models/richa.glb'

export function useGlbAvailable(url = AVATAR_GLB) {
  const [ok, setOk] = useState(false)
  useEffect(() => {
    fetch(url, { method: 'HEAD' })
      .then((r) => {
        const type = r.headers.get('content-type') || ''
        setOk(r.ok && !type.includes('text/html'))
      })
      .catch(() => setOk(false))
  }, [url])
  return ok
}

export function Avatar({ glb, who = 'richa' }: { glb: boolean; who?: Who }) {
  // the jointed figure is only a safety net while a model loads, or if one is missing
  if (who === 'visitor' || !glb) {
    const back = <ProceduralAvatar who={who} />
    return (
      <Boundary fallback={back}>
        <Suspense fallback={null}>{who === 'visitor' ? <PlayerCharacter /> : <RichaCharacter />}</Suspense>
      </Boundary>
    )
  }
  return (
    <Boundary fallback={<ProceduralAvatar />}>
      <Suspense fallback={<ProceduralAvatar />}>
        <GLBAvatar url={AVATAR_GLB} />
      </Suspense>
    </Boundary>
  )
}
