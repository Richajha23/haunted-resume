import * as THREE from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree, advance } from '@react-three/fiber'
import { AdaptiveDpr, PerformanceMonitor } from '@react-three/drei'
import { EffectComposer, Bloom, Vignette, Noise, ChromaticAberration } from '@react-three/postprocessing'
import { BlendFunction } from 'postprocessing'
import { Mansion } from './Mansion'
import { Doors } from './Doors'
import { Rooms } from './Rooms'
import { Player, walkPath } from './Player'
import { Ghost } from './Ghost'
import { Richa } from './Richa'
import { Bats } from './Bats'
import { doors, doorById } from './layout'
import { rt, bus } from './runtime'
import { softDot } from './textures'
import { audio } from './audio'
import { useGame } from '../state/store'

function Dust({ count }: { count: number }) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const a = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      a[i * 3] = (Math.random() - 0.5) * 12
      a[i * 3 + 1] = Math.random() * 3.6
      a[i * 3 + 2] = (Math.random() - 0.5) * 12
    }
    g.setAttribute('position', new THREE.BufferAttribute(a, 3))
    return g
  }, [count])
  const mat = useMemo(() => new THREE.PointsMaterial({ map: softDot(), color: '#d8cfc4', size: 0.035, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }), [])
  const ref = useRef<THREE.Points>(null!)
  useFrame((s, dt) => {
    const p = geo.attributes.position as THREE.BufferAttribute
    const t = s.clock.elapsedTime
    for (let i = 0; i < count; i++) {
      let x = p.getX(i) + Math.sin(t * 0.3 + i) * 0.002
      let y = p.getY(i) - dt * 0.03
      let z = p.getZ(i) + Math.cos(t * 0.2 + i * 2) * 0.002
      if (y < 0) y = 3.6
      p.setXYZ(i, x, y, z)
    }
    p.needsUpdate = true
    // dust volume follows the player so it is always visible in the flashlight beam
    ref.current.position.set(rt.player.x, 0, rt.player.z)
  })
  return <points ref={ref} geometry={geo} material={mat} />
}

function FogLayer() {
  // low rolling fog sheets near the floor
  const mats = useMemo(
    () =>
      [0, 1, 2].map(
        () => new THREE.MeshBasicMaterial({ map: softDot(), color: '#8a93a3', transparent: true, opacity: 0.08, depthWrite: false }),
      ),
    [],
  )
  const ref = useRef<THREE.Group>(null!)
  useFrame((s) => {
    const t = s.clock.elapsedTime
    ref.current.children.forEach((c, i) => {
      c.position.set(rt.player.x + Math.sin(t * 0.1 + i * 2) * 2, 0.25 + i * 0.12, rt.player.z + Math.cos(t * 0.08 + i) * 2)
      c.rotation.z = t * 0.02 * (i + 1)
    })
  })
  return (
    <group ref={ref}>
      {mats.map((m, i) => (
        <mesh key={i} material={m} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[14, 14]} />
        </mesh>
      ))}
    </group>
  )
}

function EscapeSequence() {
  useEffect(
    () =>
      bus.on('escape', () => {
        const g = useGame.getState()
        if (rt.frozen) return
        bus.emit('escape-start')
        rt.frozen = true
        rt.keys.clear()
        g.setHint(null)
        // leave through whichever door is open: the hall's exit, or the front door after the rescue
        const door = doors.find((d) => d.exit && !d.locked) ?? doorById.exit
        const out = door.id === 'entrance' ? 1 : -1
        const dz = door.center[1]
        g.setDoor(door.id, true)
        audio.creak({ x: 0, y: 1.6, z: dz }, 0.9, 2.6)
        g.setObjective('Run into the moonlight with Richa.')
        setTimeout(() => {
          bus.emit('final-ghost', { x: rt.player.x * 0.5, z: rt.player.z - out * 4.6 })
          rt.action = 'lookback'
          rt.fear = 1
          audio.heartbeat(150, 0.9)
          if (g.settings.jumpScares) audio.sting(0.4)
        }, 900)
        setTimeout(() => {
          rt.action = 'none'
          rt.frozen = false
          rt.runHeld = true
          walkPath([{ x: rt.player.x * 0.5, z: dz - out * 1.2 }, { x: 0, z: dz + out * 1 }, { x: 0, z: dz + out * 8 }])
        }, 2600)
        setTimeout(() => {
          rt.runHeld = false
          useGame.getState().setEscaped(true)
          useGame.getState().setRescue('saved')
          rt.richa.state = 'escaped'
          useGame.getState().setPhase('ending')
          rt.frozen = false
        }, 6200)
      }),
    [],
  )
  return null
}

function AudioDriver() {
  const sound = useGame((s) => s.settings.sound)
  const volume = useGame((s) => s.settings.volume)
  useEffect(() => {
    audio.setEnabled(sound)
  }, [sound])
  useEffect(() => {
    audio.setVolume(volume)
  }, [volume])
  useEffect(() => {
    audio.setAmbience(1)
    return () => {
      audio.setAmbience(0.3)
      audio.heartbeat(0, 0)
      audio.setBreath(0)
      audio.setBuzz(0)
    }
  }, [])
  useFrame(() => {
    const r = useGame.getState().currentRoom
    audio.setBuzz(r === 2 ? 1 : r === 4 ? 0.6 : 0)
  })
  return null
}

function SceneSetup() {
  const { scene, gl } = useThree()
  const brightness = useGame((s) => s.settings.brightness)
  useEffect(() => {
    scene.background = new THREE.Color('#050505')
    scene.fog = new THREE.FogExp2('#060506', 0.075)
  }, [scene])
  useEffect(() => {
    gl.toneMappingExposure = 0.9 * brightness
  }, [brightness, gl])
  return null
}

function Loaded() {
  const setLoaded = useGame((s) => s.setLoaded)
  const frames = useRef(0)
  useFrame(() => {
    frames.current++
    if (frames.current === 3) setLoaded(true)
  })
  return null
}

function Post({ graphics }: { graphics: string }) {
  const reduced = useGame((s) => s.settings.reducedMotion)
  const chase = useGame((s) => s.chase)
  const offset = useMemo(() => new THREE.Vector2(0.0008, 0.0008), [])
  useFrame(() => {
    const k = chase && !reduced ? 0.003 : 0.0008
    offset.set(k, k)
  })
  if (graphics === 'low') return null
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <Bloom intensity={graphics === 'high' ? 0.9 : 0.6} luminanceThreshold={0.55} luminanceSmoothing={0.3} mipmapBlur />
      <ChromaticAberration offset={offset} radialModulation={false} modulationOffset={0} />
      <Noise premultiply blendFunction={BlendFunction.SCREEN} opacity={0.35} />
      <Vignette eskil={false} offset={0.25} darkness={0.85} />
    </EffectComposer>
  )
}

export default function Game() {
  const graphics = useGame((s) => s.settings.graphics)
  const dpr: [number, number] = graphics === 'low' ? [0.6, 1] : graphics === 'medium' ? [0.75, 1.5] : [1, 2]
  return (
    <Canvas
      className="game-canvas"
      shadows={graphics !== 'low' ? { type: THREE.PCFSoftShadowMap } : false}
      dpr={dpr}
      gl={{ antialias: graphics !== 'low', powerPreference: 'high-performance', stencil: false }}
      camera={{ fov: 62, near: 0.05, far: 120, position: [0, 1.6, 3] }}
    >
      <SceneSetup />
      <PerformanceMonitor />
      <AdaptiveDpr pixelated={false} />
      <Mansion />
      <Doors />
      <Rooms />
      <Player />
      <Ghost />
      <Richa />
      <Bats />
      <Dust count={graphics === 'low' ? 120 : graphics === 'medium' ? 300 : 600} />
      {graphics !== 'low' && <FogLayer />}
      <EscapeSequence />
      <AudioDriver />
      <Loaded />
      <Post graphics={graphics} />
    </Canvas>
  )
}

// dev-only handle for automated testing in the browser console
if (import.meta.env.DEV) (window as any).__hr = { rt, useGame, bus, advance }
