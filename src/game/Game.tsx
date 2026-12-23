import * as THREE from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree, advance } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei'
import { EffectComposer, Bloom, Vignette, Noise, ChromaticAberration } from '@react-three/postprocessing'
import { BlendFunction } from 'postprocessing'
import { Mansion } from './Mansion'
import { Doors } from './Doors'
import { Rooms } from './Rooms'
import { Player, walkPath } from './Player'
import { Ghost } from './Ghost'
import { Richa } from './Richa'
import { Bats } from './Bats'
import { LightPool } from './lights'
import { DecorClock, Mist } from './Decor'
import { preloadCast } from './Characters'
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
  const mat = useMemo(() => {
    const m = new THREE.PointsMaterial({ map: softDot(), color: '#d8cfc4', size: 0.035, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })
    // a speck right in front of the lens must not become a big grey disc
    m.onBeforeCompile = (sh) => (sh.vertexShader = sh.vertexShader.replace('#include <logdepthbuf_vertex>', 'gl_PointSize = min( gl_PointSize, scale * 0.018 );\n#include <logdepthbuf_vertex>'))
    return m
  }, [])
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
  const low = useGame((s) => s.settings.graphics === 'low')
  useEffect(() => {
    scene.background = new THREE.Color('#050505')
    scene.fog = new THREE.FogExp2('#060506', 0.075)
  }, [scene])
  useEffect(() => {
    // Low has no post-processing pass, so it uses the same linear response the other levels end up with
    gl.toneMapping = low ? THREE.LinearToneMapping : THREE.ACESFilmicToneMapping
    gl.toneMappingExposure = (low ? 1.05 : 0.9) * brightness
  }, [brightness, gl, low])
  return null
}

// real download progress, shown on the loading screen
const mgr = THREE.DefaultLoadingManager
let got = 0, want = 0
mgr.onStart = (_, l, t) => ((got = l), (want = t), (rt.load = t ? l / t : 0))
mgr.onProgress = (_, l, t) => ((got = l), (want = t), (rt.load = l / t))
const pending = () => got < want
preloadCast()

/** lowers the resolution a little when the machine cannot keep up, and raises it again when it can */
function AdaptiveQuality({ range }: { range: [number, number] }) {
  const setDpr = useThree((s) => s.setDpr)
  const max = Math.min(range[1], window.devicePixelRatio || 1), min = Math.min(range[0], max)
  return <PerformanceMonitor factor={1} step={0.2} bounds={() => [38, 56]} flipflops={4} onChange={({ factor }) => setDpr(+(min + (max - min) * factor).toFixed(2))} />
}

function Loaded() {
  const setLoaded = useGame((s) => s.setLoaded)
  const st = useRef({ idle: 0, t0: performance.now(), done: false })
  useFrame(() => {
    const s = st.current
    if (s.done) return
    // curtain up once every model and texture has arrived and been drawn a few times
    s.idle = pending() ? 0 : s.idle + 1
    if (s.idle < 12 && performance.now() - s.t0 < 45000) return
    s.done = true
    setLoaded(true)
  })
  return null
}

function Post({ graphics }: { graphics: string }) {
  const reduced = useGame((s) => s.settings.reducedMotion)
  const chase = useGame((s) => s.chase)
  const offset = useMemo(() => new THREE.Vector2(0.0008, 0.0008), [])
  useFrame(() => {
    const k = chase && !reduced ? 0.0018 : 0.0008
    offset.set(k, k)
  })
  if (graphics === 'low') return null
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <Bloom intensity={graphics === 'high' ? 0.9 : 0.6} luminanceThreshold={0.55} luminanceSmoothing={0.3} mipmapBlur />
      <ChromaticAberration offset={offset} radialModulation={false} modulationOffset={0} />
      <Noise premultiply blendFunction={BlendFunction.SCREEN} opacity={0.16} />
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
      <AdaptiveQuality range={dpr} />
      <LightPool />
      <Mansion />
      <Doors />
      <Rooms />
      <Player />
      <Ghost />
      <Richa />
      <Bats />
      <Dust count={graphics === 'low' ? 120 : graphics === 'medium' ? 300 : 600} />
      {graphics !== 'low' && <Mist n={graphics === 'high' ? 20 : 12} />}
      <DecorClock />
      <EscapeSequence />
      <AudioDriver />
      <Loaded />
      {import.meta.env.DEV && <DevHandle />}
      <Post graphics={graphics} />
    </Canvas>
  )
}

// dev-only handles for automated testing in the browser console
function DevHandle() {
  const { gl, scene, camera, get } = useThree()
  useEffect(() => {
    /** real cost of a frame (CPU + GPU, forced to finish), independent of the display refresh or a covered window */
    const bench = (frames = 40) => {
      const c = gl.getContext()
      const px = new Uint8Array(4)
      const times: number[] = []
      let t = performance.now()
      gl.info.autoReset = false
      gl.info.reset()
      for (let i = 0; i < frames; i++) {
        advance(t / 1000 + i / 60)
        c.readPixels(0, 0, 1, 1, c.RGBA, c.UNSIGNED_BYTE, px)
        const n = performance.now()
        times.push(n - t)
        t = n
      }
      const calls = gl.info.render.calls / frames, tris = gl.info.render.triangles / frames
      gl.info.autoReset = true
      times.sort((a, b) => a - b)
      const med = times[Math.floor(frames / 2)]
      return { ms: +med.toFixed(1), p95: +times[Math.floor(frames * 0.95)].toFixed(1), fps: Math.round(1000 / med), calls: Math.round(calls), tris: Math.round(tris), textures: gl.info.memory.textures, programs: gl.info.programs?.length, size: [gl.domElement.width, gl.domElement.height] }
    }
    /** one frame from any viewpoint; extra: a neutral studio light for judging models */
    const snap = (pos: number[], look: number[], extra = 0, fov = 45) => {
      const c = new THREE.PerspectiveCamera(fov, 3 / 4, 0.05, 60)
      c.position.set(pos[0], pos[1], pos[2])
      c.lookAt(look[0], look[1], look[2])
      c.updateMatrixWorld()
      const hemi = new THREE.HemisphereLight('#ffffff', '#8a8078', extra)
      if (extra) scene.add(hemi)
      const size = gl.getSize(new THREE.Vector2()), pr = gl.getPixelRatio()
      gl.setPixelRatio(1)
      gl.setSize(360, 480, false)
      gl.setRenderTarget(null)
      gl.render(scene, c)
      const url = gl.domElement.toDataURL('image/jpeg', 0.85)
      gl.setPixelRatio(pr)
      gl.setSize(size.x, size.y, false)
      scene.remove(hemi)
      return url
    }
    // fixed 60 Hz clock, whatever the real frame rate
    const step = (n: number, each?: (i: number) => void) => {
      const st = get()
      st.setFrameloop('never')
      let t = st.clock.elapsedTime
      for (let i = 0; i < n; i++) {
        each?.(i)
        advance((t += 1 / 60))
      }
    }
    const live = () => get().setFrameloop('always')
    const sheet = (urls: string[], cols = 6) => {
      document.getElementById('hr-sheet')?.remove()
      const d = document.createElement('div')
      d.id = 'hr-sheet'
      d.style.cssText = `position:fixed;inset:0;z-index:9999;background:#111;display:grid;grid-template-columns:repeat(${cols},1fr);gap:2px;align-content:start`
      d.innerHTML = urls.map((u) => `<img src="${u}" style="width:100%">`).join('')
      document.body.append(d)
    }
    ;(window as any).__hr = { rt, useGame, bus, advance, bench, snap, step, live, sheet, gl, scene, camera }
  }, [])
  return null
}
