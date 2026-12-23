import * as THREE from 'three'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree, advance } from '@react-three/fiber'
import { PerformanceMonitor, useGLTF } from '@react-three/drei'
import { EffectComposer, Bloom, Vignette, Noise, ChromaticAberration } from '@react-three/postprocessing'
import { BlendFunction } from 'postprocessing'
import { Mansion } from './Mansion'
import { Doors } from './Doors'
import { Rooms } from './Rooms'
import { Player } from './Player'
import { Ghost } from './Ghost'
import { Richa } from './Richa'
import { Spirits, haunt, spiritMind } from './Spirits'
import { Escape } from './Escape'
import { Bats } from './Bats'
import { LightPool } from './lights'
import { DecorClock, Mist } from './Decor'
import { preloadCast } from './Characters'
import { roomAt, roomDefs } from './layout'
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
  const loaded = useGame((s) => s.loaded)
  useEffect(() => {
    // walls and closed doors muffle whatever is on the other side
    const shut = (r: number) => (r === 0 ? 0 : 1 - Math.min(1, (rt.doorAngle[roomDefs.find((d) => d.id === r)!.door] ?? 0) * 1.3))
    audio.occlusion = (at) => {
      const a = roomAt(at.x, at.z), b = roomAt(rt.camPos.x, rt.camPos.z)
      if (a === b) return (at.y ?? 0) > 4 ? 0.75 : 0
      return Math.min(1, 0.25 + 0.75 * Math.max(shut(a), shut(b)))
    }
    return () => void (audio.occlusion = () => 0)
  }, [])
  useEffect(() => {
    // the music and the murmuring are fetched only once the game itself is up
    if (!loaded) return
    const id = setTimeout(() => {
      audio.prepare('chase', 'peace')
      audio.bed('voices', 0.18, 8)
    }, 4000)
    return () => clearTimeout(id)
  }, [loaded])
  const space = useRef('')
  useFrame(() => {
    const r = useGame.getState().currentRoom
    audio.setBuzz(r === 2 ? 1 : r === 4 ? 0.6 : 0)
    const z = rt.camPos.z, s = z > 2.2 || z < -50.2 ? 'open' : r === 8 ? 'vault' : r === 0 ? 'hall' : 'room'
    if (s !== space.current) audio.setSpace((space.current = s) as any)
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
// the furniture follows while the opening plays, so there is little left to wait for at the door
const FURNITURE = ['ArmChair_01', 'Chandelier_01', 'ClassicNightstand_01', 'GothicBed_01', 'GothicCabinet_01', 'GothicCommode_01', 'Rockingchair_01', 'SchoolDesk_01', 'Television_01', 'WoodenTable_01', 'book_encyclopedia_set_01', 'dead_tree_0', 'dead_tree_1', 'fancy_picture_frame_01', 'hanging_picture_frame_01', 'large_iron_gate', 'marble_bust_01', 'metal_office_desk', 'ornate_mirror_01', 'side_table_01', 'treasure_chest', 'vintage_grandfather_clock_01', 'vintage_microscope', 'vintage_telephone_wall_clock', 'wheelchair_01', 'wooden_bookshelf_worn', 'wooden_display_shelves_01']
FURNITURE.forEach((n) => useGLTF.preload(`/models/props/${n}.glb`))

/** lowers the resolution a little when the machine cannot keep up, and raises it again when it can */
function AdaptiveQuality({ range }: { range: [number, number] }) {
  const setDpr = useThree((s) => s.setDpr)
  const max = Math.min(range[1], window.devicePixelRatio || 1), min = Math.min(range[0], max)
  return <PerformanceMonitor factor={1} step={0.2} bounds={() => [38, 56]} flipflops={4} onChange={({ factor }) => setDpr(+(min + (max - min) * factor).toFixed(2))} />
}

/**
 * Draws one of everything, hidden or not, into a tiny picture nobody sees. That builds what compiling alone does
 * not reach: shadow shapes, the mirror's reflection, things behind closed doors.
 */
async function rehearse(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, target: THREE.WebGLRenderTarget | null, go: () => boolean) {
  const kinds = new Map<string, THREE.Object3D>()
  scene.traverse((o: any) => {
    if (!o.material || o.isLight) return
    const m = Array.isArray(o.material) ? o.material.map((x: any) => x.uuid).join() : o.material.uuid
    const k = [m, o.isSkinnedMesh, o.isInstancedMesh, o.castShadow, !!o.geometry?.morphAttributes?.position].join()
    if (!kinds.has(k)) kinds.set(k, o)
  })
  const list = [...kinds.values()], layers = camera.layers.mask
  for (let i = 0; i < list.length && go(); i += 8) {
    const undo: (() => void)[] = []
    for (const o of list.slice(i, i + 8)) {
      const culled = o.frustumCulled
      o.frustumCulled = false
      undo.push(() => (o.frustumCulled = culled))
      for (let q: THREE.Object3D | null = o; q; q = q.parent) {
        if (q.visible) continue
        const at = q
        // the number of lights must stay what it will be in play
        at.traverse((l: any) => {
          if (l.isLight && l.visible) {
            l.visible = false
            undo.push(() => (l.visible = true))
          }
        })
        at.visible = true
        undo.push(() => (at.visible = false))
      }
    }
    camera.layers.enable(1)
    gl.setRenderTarget(target)
    try {
      gl.render(scene, camera)
    } finally {
      gl.setRenderTarget(null)
      camera.layers.mask = layers
      undo.reverse().forEach((f) => f())
    }
    await new Promise((r) => setTimeout(r, 0))
  }
}

/**
 * What happens behind the loading screen, once every file is in:
 *   1. all shaders are compiled side by side by the driver, instead of one after another while frames are being drawn
 *   2. textures go to the graphics card a few at a time
 *   3. frames are drawn until they come steadily
 * and only then does the curtain rise.
 */
function Curtain({ roll }: { roll: () => void }) {
  const get = useThree((s) => s.get)
  const setLoaded = useGame((s) => s.setLoaded)
  const steady = useRef({ on: false, n: 0, t0: 0, done: false })
  useEffect(() => {
    let live = true
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
    const t0 = performance.now()
    ;(async () => {
      const { gl, scene, camera } = get()
      if (!import.meta.env.DEV) gl.debug.checkShaderErrors = false // asking for errors makes the browser wait for each shader
      try {
        // files that ask for more files: quiet for a moment means finished
        for (let q = 0; q < 4 && performance.now() - t0 < 45000; q = pending() ? 0 : q + 1) await wait(50)
        if (!live) return
        // the same kind of target the scene is really drawn to, or every shader would be built twice
        const like = useGame.getState().settings.graphics === 'low' ? null : new THREE.WebGLRenderTarget(64, 64, { type: THREE.HalfFloatType })
        gl.setRenderTarget(like)
        const building = [...(gl.compile(scene, camera) as unknown as Set<THREE.Material>)]
        gl.setRenderTarget(null)
        // Chrome builds them side by side. Safari builds each one when it is first used, on the page's own thread:
        // use them one by one and let the page breathe in between, so the loading screen never freezes
        const until = performance.now() + 30000
        for (let i = 0; i < building.length && live && performance.now() < until; ) {
          const t = performance.now(), program = (gl.properties.get(building[i]) as any).currentProgram
          const ready = !program || program.isReady()
          if (ready) {
            program?.getUniforms() // finishes the build
            i++
          }
          rt.prepared = i / building.length
          if (!ready) await wait(10)
          else if (performance.now() - t > 12) await new Promise((r) => setTimeout(r, 24))
        }
        const seen = new Set<THREE.Texture>()
        scene.traverse((o: any) => {
          for (const m of o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [])
            for (const v of Object.values(m)) if ((v as any)?.isTexture && !(v as any).isRenderTargetTexture && (v as THREE.Texture).image) seen.add(v as THREE.Texture)
        })
        let slice = performance.now()
        for (const t of seen) {
          if (!live) return
          gl.initTexture(t)
          if (performance.now() - slice > 14) {
            await wait(0)
            slice = performance.now()
          }
        }
        await rehearse(gl, scene, camera, like, () => live)
        like?.dispose()
      } catch {
        /* whatever could not be prepared is simply prepared when it is first drawn */
      }
      if (!live) return
      steady.current.on = true
      steady.current.t0 = performance.now()
      roll()
    })()
    return () => {
      live = false
    }
  }, [])
  useFrame((_, dt) => {
    const s = steady.current
    if (!s.on || s.done) return
    s.n = dt < 0.034 ? s.n + 1 : 0
    // a slow machine never gets steady: after a moment, open anyway
    if (s.n < 14 && performance.now() - s.t0 < 2500) return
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
  const loaded = useGame((s) => s.loaded)
  const [rolling, setRolling] = useState(false)
  const dpr: [number, number] = graphics === 'low' ? [0.6, 1] : graphics === 'medium' ? [0.75, 1.5] : [1, 2]
  return (
    <Canvas
      frameloop={rolling ? 'always' : 'never'} // not one frame before Curtain has prepared everything
      className="game-canvas"
      shadows={graphics !== 'low' ? { type: THREE.PCFSoftShadowMap } : false}
      dpr={dpr}
      gl={{ antialias: graphics !== 'low', powerPreference: 'high-performance', stencil: false }}
      camera={{ fov: 62, near: 0.05, far: 120, position: [0, 1.6, 3] }}
    >
      <SceneSetup />
      {loaded && <AdaptiveQuality range={dpr} />}
      <LightPool />
      <Mansion />
      <Doors />
      <Rooms />
      <Player />
      <Ghost />
      <Spirits />
      <Richa />
      <Bats />
      <Dust count={graphics === 'low' ? 120 : graphics === 'medium' ? 300 : 600} />
      {graphics !== 'low' && <Mist n={graphics === 'high' ? 20 : 12} />}
      <DecorClock />
      <Escape />
      <AudioDriver />
      <Curtain roll={() => setRolling(true)} />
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
    ;(window as any).__hr = { haunt, spiritMind, rt, useGame, bus, advance, bench, snap, step, live, sheet, gl, scene, camera }
  }, [])
  return null
}
