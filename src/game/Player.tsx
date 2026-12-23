import * as THREE from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { rt, bus, forwardOf } from './runtime'
import { activeBoxes, resolve, rayDist } from './collision'
import { doors, doorById, items, roomAt, roomDefs, START, DoorDef, Item, CORRIDOR_H, ROOM_H } from './layout'
import { audio } from './audio'
import { Avatar, avatarRefs } from './Avatar'
import { showHint } from './hints'
import { useGame } from '../state/store'
import { rooms } from '../data/resume'

type Target = { kind: 'item'; item: Item } | { kind: 'door'; door: DoorDef } | null
let focus: Target = null

const RADIUS = 0.28
const WALK = 2.0
const RUN = 4.4

function busy() {
  const s = useGame.getState()
  return s.phase !== 'game' || !!s.panel || s.paused || s.mapOpen || s.settingsOpen || !!s.scare || rt.frozen
}

// ---------- interactions (shared by keyboard, click, touch) ----------
export function interact(t: Target = focus) {
  const g = useGame.getState()
  if (!t || busy()) return
  if (t.kind === 'door') {
    const d = t.door
    if (d.locked) {
      if (d.id === 'exit') g.notify('SHE SEALED IT', 'This door will not open now. Run back to the front door with Richa.')
      else g.notify('IT WON’T OPEN', 'The front door is sealed. Somewhere in this house, Richa is trapped. Find her first.')
      audio.creak({ x: d.center[0], y: 1, z: d.center[1] }, 0.3, 0.6)
      return
    }
    if (d.exit) {
      tryEscape()
      return
    }
    const open = !g.doors[d.id]
    g.setDoor(d.id, open)
    if (open) bus.emit('door-opened', d.id)
    rt.action = 'door'
    setTimeout(() => rt.action === 'door' && (rt.action = 'none'), 900)
    audio.creak({ x: d.center[0], y: 1.2, z: d.center[1] }, 0.7, open ? 1.6 : 1.0)
    if (!open) setTimeout(() => audio.slam({ x: d.center[0], y: 1, z: d.center[1] }), 500)
    return
  }
  const it = t.item
  if (it.id === 'richa') {
    const R = rt.richa
    if (R.state === 'grabbed') return bus.emit('pull-richa')
    if (R.state !== 'trapped') return
    const n = g.seals.length
    if (n < 7) {
      g.notify('THE SEAL HOLDS', `Richa is bound by 7 seals. Read a memory in each room (01–07) to break them. ${n} / 7 broken.`)
      audio.whisper({ x: R.pos.x, y: 1.4, z: R.pos.z }, 0.5)
      return
    }
    return bus.emit('free-richa')
  }
  if (it.id === 'escape') {
    if (doorById.exit.locked) {
      g.notify('SHE SEALED IT', 'This door will not open now. Run back to the front door with Richa.')
      return
    }
    tryEscape()
    return
  }
  if (it.id === 'chest') {
    if (!g.doors['chest']) {
      g.setDoor('chest', true)
      audio.creak({ x: it.pos[0], y: 0.6, z: it.pos[2] }, 0.8, 1.8)
      setTimeout(() => useGame.getState().openPanel(7, 'chest'), 1100)
      return
    }
  }
  if (it.id === 'mirror' && Math.random() < 0.7) bus.emit('mirror')
  audio.chime()
  g.openPanel(it.room, it.id)
}

/** leave the mansion, but never without Richa */
let lastNag = 0
let escaping = false
function tryEscape(quiet = false) {
  const g = useGame.getState()
  const R = rt.richa
  if (R.state === 'trapped' || R.state === 'freeing') {
    g.notify('NOT WITHOUT HER', 'Richa is still chained in the final hall. Break the 7 seals and free her.')
    return
  }
  if (R.state === 'grabbed') {
    g.notify('SHE HAS RICHA', 'Go back and pull her free.')
    return
  }
  if (Math.hypot(R.pos.x - rt.player.x, R.pos.z - rt.player.z) > 4.5) {
    if (!quiet || rt.time - lastNag > 6) {
      lastNag = rt.time
      g.notify('WAIT FOR RICHA', 'She is falling behind. Wait here a moment so she can catch up, then go through the door together.')
    }
    return
  }
  escaping = true
  bus.emit('escape')
}

/** Richa as an interaction target; her position moves, so it is updated every frame */
export const richaItem: Item = { id: 'richa', room: 8, pos: [0, 1.2, -44.2], radius: 2.3, label: 'Richa' }

// ---------- click-to-move routing through doors ----------
type WP = { x: number; z: number; door?: string; then?: Target }
function doorSides(d: DoorDef) {
  const [cx, cz] = d.center
  if (d.id === 'd8') return { out: { x: 0, z: -36.6 }, in: { x: 0, z: -39.4 } }
  if (cx < 0) return { out: { x: -0.6, z: cz }, in: { x: -3.2, z: cz } }
  return { out: { x: 0.6, z: cz }, in: { x: 3.2, z: cz } }
}
function route(x: number, z: number, then?: Target): WP[] {
  const from = roomAt(rt.player.x, rt.player.z)
  const to = roomAt(x, z)
  const wps: WP[] = []
  if (from !== to) {
    if (from > 0) {
      const d = doorById[roomDefs.find((r) => r.id === from)!.door]
      const s = doorSides(d)
      wps.push({ ...s.in, door: d.id }, s.out)
    }
    if (to > 0) {
      const d = doorById[roomDefs.find((r) => r.id === to)!.door]
      const s = doorSides(d)
      wps.push({ ...s.out, door: d.id }, s.in)
    }
  }
  wps.push({ x, z, then })
  return wps
}
let queue: WP[] = []
let detours = 0
export function travelTo(x: number, z: number, then?: Target) {
  queue = route(x, z, then)
  detours = 0
}
export function walkPath(pts: { x: number; z: number }[]) {
  queue = pts.map((p) => ({ ...p }))
}
export function clearTravel() {
  queue = []
}

// ---------- keyboard ----------
function useKeyboard() {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const g = useGame.getState()
      if (g.phase !== 'game') return
      if (rt.cine) {
        if (e.key === 'Escape') bus.emit('skip-escape')
        return
      }
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      const k = e.key.toLowerCase()
      if (k === 'escape') {
        if (g.panel) g.closePanel()
        else if (g.mapOpen) g.setMapOpen(false)
        else if (g.settingsOpen) g.setSettingsOpen(false)
        else g.setPaused(!g.paused)
        return
      }
      if (g.panel || g.paused || g.settingsOpen) return
      if (k === 'm') {
        g.setMapOpen(!g.mapOpen)
        return
      }
      if (g.mapOpen) return
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        rt.keys.add(k)
        queue = []
        if (k.startsWith('arrow')) e.preventDefault()
      }
      if (k === 'shift') rt.runHeld = true
      if (k === 'e' || k === 'enter') interact()
      if (k === 'h') showHint()
      if (k === 'v') g.setSetting('firstPerson', !g.settings.firstPerson)
      if (k === 'f') {
        g.toggleFlashlight()
        audio.spark()
      }
    }
    const up = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
      rt.keys.delete(k)
      if (k === 'shift') rt.runHeld = false
    }
    const blur = () => {
      rt.keys.clear()
      rt.runHeld = false
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [])
}

// ---------- mouse / touch look + click ----------
function usePointer() {
  const { gl, camera, scene } = useThree()
  useEffect(() => {
    const el = gl.domElement
    let down = false, sx = 0, sy = 0, lx = 0, ly = 0, moved = 0, pid = -1
    const ray = new THREE.Raycaster()
    const onDown = (e: PointerEvent) => {
      if (busy()) return
      // on touch devices the left 45% of the screen belongs to the joystick
      if (e.pointerType === 'touch' && e.clientX < window.innerWidth * 0.45) return
      down = true
      pid = e.pointerId
      sx = lx = e.clientX
      sy = ly = e.clientY
      moved = 0
    }
    const onMove = (e: PointerEvent) => {
      if (document.pointerLockElement === el) {
        const sens = useGame.getState().settings.sensitivity
        rt.camYaw -= e.movementX * 0.0025 * sens
        rt.camPitch = THREE.MathUtils.clamp(rt.camPitch - e.movementY * 0.0025 * sens, -0.9, 0.55)
        return
      }
      if (!down || e.pointerId !== pid) return
      const dx = e.clientX - lx, dy = e.clientY - ly
      lx = e.clientX
      ly = e.clientY
      moved += Math.abs(dx) + Math.abs(dy)
      const sens = useGame.getState().settings.sensitivity
      rt.camYaw -= dx * 0.005 * sens
      rt.camPitch = THREE.MathUtils.clamp(rt.camPitch - dy * 0.004 * sens, -0.9, 0.55)
    }
    const onUp = (e: PointerEvent) => {
      if (!down || e.pointerId !== pid) return
      down = false
      if (moved > 8 || busy()) return
      // click: interact with an object, or walk to the floor point
      const ndc = new THREE.Vector2((e.clientX / el.clientWidth) * 2 - 1, -(e.clientY / el.clientHeight) * 2 + 1)
      ray.setFromCamera(ndc, camera)
      ray.far = 30
      const hits = ray.intersectObjects(scene.children, true)
      for (const h of hits) {
        let o: THREE.Object3D | null = h.object
        let tag: string | undefined
        while (o && !tag) {
          tag = o.userData?.interact
          o = o.parent
        }
        if (tag) {
          const [kind, id] = tag.split(':')
          if (kind === 'item') {
            const it = items.find((i) => i.id === id)!
            const d = Math.hypot(rt.player.x - it.pos[0], rt.player.z - it.pos[2])
            if (d < it.radius) interact({ kind: 'item', item: it })
            else {
              const ang = Math.atan2(rt.player.z - it.pos[2], rt.player.x - it.pos[0])
              const r = Math.min(it.radius * 0.6, 1.0)
              travelTo(it.pos[0] + Math.cos(ang) * r, it.pos[2] + Math.sin(ang) * r, { kind: 'item', item: it })
            }
          } else if (kind === 'door') {
            const d = doorById[id]
            const dist = Math.hypot(rt.player.x - d.center[0], rt.player.z - d.center[1])
            if (dist < 2.5) interact({ kind: "door", door: d })
            else {
              const s = doorSides(d)
              const inside = roomAt(rt.player.x, rt.player.z) === d.room
              const p = inside ? s.in : s.out
              travelTo(p.x, p.z, { kind: 'door', door: d })
            }
          }
          return
        }
        if (h.object.userData?.floor && useGame.getState().settings.clickToMove) {
          travelTo(h.point.x, h.point.z)
          return
        }
        if (h.distance > 0.5) return
      }
    }
    const onDbl = () => {
      if (!busy() && !(window.matchMedia?.('(pointer: coarse)').matches)) el.requestPointerLock?.()
    }
    el.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    el.addEventListener('dblclick', onDbl)
    return () => {
      el.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      el.removeEventListener('dblclick', onDbl)
    }
  }, [gl, camera, scene])
}

// ---------- light caught in the dusty air ----------
const beamGeo = new THREE.CylinderGeometry(1.75, 0.02, 4.6, 40, 1, true).translate(0, 2.3, 0).rotateX(Math.PI / 2)
const beamMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } },
  vertexShader: `varying float z; varying vec3 n, v; void main(){ z=position.z/4.6; vec4 m=modelViewMatrix*vec4(position,1.); v=-m.xyz; n=normalMatrix*normal; gl_Position=projectionMatrix*m; }`,
  fragmentShader: `uniform float k; varying float z; varying vec3 n, v; void main(){ float f=pow(abs(dot(normalize(n),normalize(v))),2.4);
    gl_FragColor=vec4(vec3(1.,.93,.8)*k*f*pow(1.-z,1.8)*smoothstep(.0,.05,z)*smoothstep(.2,1.4,length(v)),1.); }`,
})

// ---------- the player ----------
export function Player() {
  const body = useRef<THREE.Group>(null!)
  const me = useRef<THREE.Group>(null!)
  const spot = useRef<THREE.SpotLight>(null!)
  const spotTarget = useMemo(() => new THREE.Object3D(), [])
  const lensMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff7e0', emissive: '#fff2c8', emissiveIntensity: 0, side: THREE.DoubleSide }), [])
  const { camera } = useThree()
  const st = useRef({ stride: 0, lastRoom: -1, introT: 0, dist: 3, sway: 0 })
  const beam = useRef<THREE.Mesh>(null!)
  const tmp = useMemo(() => ({ v: new THREE.Vector3(), w: new THREE.Vector3(), hand: new THREE.Vector3() }), [])
  const shadows = useGame((s) => s.settings.graphics !== 'low')
  useKeyboard()
  usePointer()

  useEffect(() => {
    // fresh run: wake up on the floor, then pick up the flashlight
    rt.player.set(START.x, 0, START.z)
    rt.playerYaw = START.yaw
    rt.camYaw = START.yaw
    rt.camPitch = -0.15
    rt.checkpoint = { x: START.x, z: START.z, yaw: START.yaw }
    rt.time = 0
    queue = []
    escaping = false
    const g = useGame.getState()
    const fresh = g.discovered.length === 0 && !g.flashlight
    if (fresh) {
      rt.frozen = true
      rt.camPitch = -0.5
      g.setObjective('Somewhere in this house, a girl is screaming…')
      let t1 = 0, t2 = 0
      const wake = () => {
      t1 = window.setTimeout(() => {
        audio.scream({ x: 0, y: 1.6, z: -44 }, 0.7, true)
        rt.camPitch = -0.05
      }, 1400)
      t2 = window.setTimeout(() => {
        rt.frozen = false
        useGame.getState().toggleFlashlight(true)
        audio.spark()
        useGame.getState().setObjective('Find Richa. Read a memory in each room to break the 7 seals.')
        useGame.getState().notify('FIND RICHA', 'Richa Kumari is trapped in this mansion. Learn who she is, break the 7 seals that hold her, and get her out.')
      }, 4200)
      }
      // the opening moment waits until the mansion has finished loading
      const un = useGame.subscribe((s) => {
        if (!s.loaded || t1) return
        un()
        wake()
      })
      return () => {
        un()
        clearTimeout(t1)
        clearTimeout(t2)
      }
    } else {
      rt.action = 'none'
      rt.frozen = false
      if (!g.flashlight) g.toggleFlashlight(true)
    }
  }, [])

  /** Escape.tsx has the camera: she only has to be where it puts her, with her torch pointed at the way out */
  function film(on: boolean) {
    const p = rt.player, lit = on && rt.action === 'none'
    me.current.visible = true
    me.current.position.set(p.x, 0, p.z)
    me.current.rotation.y = rt.playerYaw
    body.current.visible = false
    if (avatarRefs.hand) avatarRefs.hand.getWorldPosition(tmp.hand)
    spot.current.position.copy(tmp.hand)
    spotTarget.position.set(tmp.hand.x * 0.6, 0.9, tmp.hand.z + 8)
    spot.current.intensity = lit ? 30 : 0
    beam.current.visible = false
    lensMat.emissiveIntensity = lit ? 1.2 : 0
  }

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    rt.time += dt
    const g = useGame.getState()
    const set = g.settings
    const p = rt.player
    if (rt.cine) return void film(g.flashlight)

    if (rt.teleport) {
      p.set(rt.teleport.x, 0, rt.teleport.z)
      rt.playerYaw = rt.camYaw = rt.teleport.yaw
      rt.teleport = null
      queue = []
    }

    // ----- input -----
    let ix = 0, iy = 0
    const k = rt.keys
    if (k.has('w') || k.has('arrowup')) iy += 1
    if (k.has('s') || k.has('arrowdown')) iy -= 1
    if (k.has('a') || k.has('arrowleft')) ix -= 1
    if (k.has('d') || k.has('arrowright')) ix += 1
    if (rt.joy.active) {
      ix += rt.joy.x
      iy += rt.joy.y
      if (Math.abs(rt.joy.x) + Math.abs(rt.joy.y) > 0.1) queue = []
    }
    let dirX = 0, dirZ = 0, mag = 0
    const blocked = busy()
    rt.hold = Math.max(0, rt.hold - dt)
    if (rt.hold > 0) {
      // too frightened to move for a moment
    } else if (!blocked && (ix || iy)) {
      const f = forwardOf(rt.camYaw)
      const rx = Math.cos(rt.camYaw), rz = -Math.sin(rt.camYaw)
      dirX = f.x * iy + rx * ix
      dirZ = f.z * iy + rz * ix
      mag = Math.min(1, Math.hypot(ix, iy))
    } else if (!blocked && queue.length) {
      const wp = queue[0]
      if (wp.door && !g.doors[wp.door]) {
        const d = doorById[wp.door]
        if (Math.hypot(p.x - wp.x, p.z - wp.z) < 0.6 && !d.locked) interact({ kind: 'door', door: d })
      }
      const dx = wp.x - p.x, dz = wp.z - p.z
      const dist = Math.hypot(dx, dz)
      const doorWaiting = wp.door && (rt.doorAngle[wp.door] ?? 0) < 0.6 && dist < 0.6
      if (dist < 0.25 || doorWaiting) {
        if (!doorWaiting) {
          queue.shift()
          if (wp.then) interact(wp.then)
        }
      } else {
        dirX = dx / dist
        dirZ = dz / dist
        mag = Math.min(1, dist * 2)
      }
    }
    const len = Math.hypot(dirX, dirZ)
    if (len > 0) {
      dirX /= len
      dirZ /= len
    }
    const chasing = g.chase
    const running = (rt.runHeld || (chasing && queue.length > 0)) && mag > 0
    const targetSpeed = mag * (running ? RUN : WALK)
    rt.speed += (targetSpeed - rt.speed) * Math.min(1, dt * 8)
    if (rt.speed > 0.05 && len > 0) {
      const nx = p.x + dirX * rt.speed * dt, nz = p.z + dirZ * rt.speed * dt
      const [cx, cz] = resolve(nx, nz, RADIUS, activeBoxes())
      const moved = Math.hypot(cx - p.x, cz - p.z)
      p.x = cx
      p.z = cz
      if (queue.length && moved < rt.speed * dt * 0.2) {
        // something is in the way: step around it on the freer side, and only give up after a few tries
        const wp = queue[0], boxes = activeBoxes()
        let best = 0, side: WP | null = null
        if (detours++ < 6)
          for (const s of [1, -1])
            for (const far of [0.7, 1.2]) {
              const sx = p.x - dirZ * s * far, sz = p.z + dirX * s * far
              const [fx, fz] = resolve(sx, sz, RADIUS, boxes)
              if (Math.hypot(fx - sx, fz - sz) > 0.05 || rayDist(p.x, p.z, -dirZ * s, dirX * s, far, boxes, 0.2) < far) continue
              const d = Math.hypot(wp.x - sx, wp.z - sz) || 1
              const open = rayDist(sx, sz, (wp.x - sx) / d, (wp.z - sz) / d, d, boxes, 0.2) - (d - Math.hypot(wp.x - p.x, wp.z - p.z)) * 0.5
              if (open > best) {
                best = open
                side = { x: sx, z: sz }
              }
            }
        if (side) queue.unshift(side)
        else queue = []
      }
      const want = Math.atan2(-dirX, -dirZ)
      let diff = want - rt.playerYaw
      diff = Math.atan2(Math.sin(diff), Math.cos(diff))
      rt.playerYaw += diff * Math.min(1, dt * 10)
      st.current.stride += moved
      if (st.current.stride > rt.stride) {
        st.current.stride = 0
        audio.footstep({ x: p.x, y: 0, z: p.z }, running ? 0.8 : 0.45)
      }
    } else if (len === 0) rt.speed *= 0.8
    rt.moving = rt.speed > 0.2
    rt.running = running

    me.current.position.set(p.x, 0, p.z)
    me.current.rotation.y = rt.playerYaw

    // ----- walking out of the open front door with Richa wins the game -----
    const front = doorById.entrance
    if (!escaping && front.exit && !front.locked && !rt.frozen && p.z > front.center[1] - 1.0 && Math.abs(p.x - front.center[0]) < 2.4) tryEscape(true)

    // ----- room tracking -----
    const room = roomAt(p.x, p.z)
    g.setCurrentRoom(room)
    if (room !== st.current.lastRoom) {
      st.current.lastRoom = room
      if (room > 0) {
        g.discover(room)
        const d = doorById[roomDefs.find((r) => r.id === room)!.door]
        const s = doorSides(d)
        rt.checkpoint = { x: s.in.x, z: s.in.z, yaw: rt.playerYaw }
        const info = rooms.find((r) => r.id === room)
        if (room === 8) {
          if (rt.richa.state === 'trapped') g.setObjective(g.seals.length < 7 ? `Richa is chained here. ${7 - g.seals.length} seal${7 - g.seals.length === 1 ? '' : 's'} still hold her.` : 'All 7 seals are broken. Free Richa.')
        } else if (info && rt.richa.state !== 'following' && rt.richa.state !== 'grabbed') {
          g.setObjective(g.seals.includes(room) ? `${info.name} — ${info.section}. This seal is already broken.` : `${info.name} — ${info.section}. Read a glowing memory to break a seal.`)
        }
      } else {
        rt.checkpoint = { x: p.x, z: p.z, yaw: rt.playerYaw }
        const n = useGame.getState().seals.length
        const R = rt.richa.state
        if (R === 'following' || R === 'grabbed') g.setObjective('Escape through the front door with Richa. Keep her close.')
        else g.setObjective(n < 7 ? `${7 - n} seal${7 - n === 1 ? '' : 's'} still hold Richa. Search the rooms.` : 'All 7 seals are broken. Go to the final hall and free Richa.')
      }
    }

    // ----- what can we interact with? -----
    let best: Target = null
    let bestD = 99
    for (const it of items) {
      if (it.room !== room && !(it.room === 8 && room === 8)) continue
      const d = Math.hypot(p.x - it.pos[0], p.z - it.pos[2])
      if (d < it.radius && d < bestD) {
        bestD = d
        best = { kind: 'item', item: it }
      }
    }
    {
      const R = rt.richa
      richaItem.pos[0] = R.pos.x
      richaItem.pos[2] = R.pos.z
      const dR = Math.hypot(p.x - R.pos.x, p.z - R.pos.z)
      const reachable = R.state === 'grabbed' || (R.state === 'trapped' && room === 8)
      if (reachable && dR < richaItem.radius) {
        best = { kind: 'item', item: richaItem }
        bestD = dR
      }
    }
    if (!best) {
      for (const d of doors) {
        const dd = Math.hypot(p.x - d.center[0], p.z - d.center[1])
        if (dd < 2.4 && dd < bestD) {
          bestD = dd
          best = { kind: 'door', door: d }
        }
      }
    }
    focus = best
    let hint: string | null = null
    if (best?.kind === 'item') {
      hint = best.item.label
      if (best.item.id === 'richa') {
        const R = rt.richa.state
        hint = R === 'grabbed' ? 'Pull Richa free' : g.seals.length < 7 ? `Richa is bound — ${7 - g.seals.length} seal${7 - g.seals.length === 1 ? '' : 's'} left` : 'Break her chains — free Richa'
      }
    } else if (best?.kind === 'door') {
      const d = best.door
      const info = rooms.find((r) => r.id === d.room)
      if (d.locked) hint = d.id === 'exit' ? 'The door is sealed — run for the front door' : 'Try the front door'
      else if (d.exit) hint = d.id === 'entrance' ? 'Open the front door — escape with Richa' : 'Open the exit door'
      else hint = `${g.doors[d.id] ? 'Close' : 'Open'} door ${info?.code} — ${info?.name}`
    }
    g.setHint(blocked ? null : hint)

    // ----- camera -----
    const fp = set.firstPerson
    me.current.visible = !fp && !rt.ghost.scare
    body.current.visible = fp
    const pitch = rt.camPitch
    const f = tmp.v.set(-Math.sin(rt.camYaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(rt.camYaw) * Math.cos(pitch))
    const eye = tmp.w.set(p.x, fp ? 1.58 : 1.55, p.z)
    const ceiling = room === 0 || room === 8 ? CORRIDOR_H : ROOM_H
    const camPos = new THREE.Vector3()
    if (fp) {
      const bob = set.reducedMotion ? 0 : Math.sin(rt.time * (running ? 13 : 8)) * 0.03 * Math.min(1, rt.speed / 2)
      camPos.set(p.x + f.x * 0.15, 1.58 + bob, p.z + f.z * 0.15)
    } else {
      const aspect = (camera as THREE.PerspectiveCamera).aspect || 1.5
      const dist = aspect < 0.8 ? 3.7 : aspect < 1.2 ? 3.2 : 2.9
      const rx = Math.cos(rt.camYaw), rz = -Math.sin(rt.camYaw)
      const shoulder = 0.42
      // horizontal: back along camera forward + to the right shoulder
      let bx = -f.x * dist + rx * shoulder
      let bz = -f.z * dist + rz * shoulder
      const by = -f.y * dist + 0.15
      const hl = Math.hypot(bx, bz)
      const boxes = activeBoxes()
      const allowed = Math.max(0.25, rayDist(eye.x, eye.z, bx / hl, bz / hl, hl, boxes, 0.2) - 0.05)
      // pull in at once when a wall is behind, ease back out when it clears
      const cs = st.current
      cs.dist = allowed < cs.dist ? allowed : cs.dist + (allowed - cs.dist) * (1 - Math.exp(-dt * 3.5))
      const k2 = cs.dist / hl
      bx *= k2
      bz *= k2
      camPos.set(eye.x + bx, THREE.MathUtils.clamp(eye.y + by * k2, 0.35, ceiling - 0.2), eye.z + bz)
      if (!set.reducedMotion) {
        // weight in the steps, carried by the camera
        cs.sway += dt * (running ? 11.5 : 7)
        const w = Math.min(1, rt.speed / 2) * (running ? 0.022 : 0.01)
        camPos.y += Math.sin(cs.sway) * w
        camPos.x += Math.cos(cs.sway * 0.5) * w * rx
        camPos.z += Math.cos(cs.sway * 0.5) * w * rz
      }
    }
    if (rt.shake > 0 && !set.reducedMotion) {
      camPos.x += (Math.random() - 0.5) * rt.shake * 0.15
      camPos.y += (Math.random() - 0.5) * rt.shake * 0.15
      rt.shake = Math.max(0, rt.shake - dt * 1.5)
    }
    const smooth = fp ? 1 : 1 - Math.exp(-dt * 14)
    const pc = camera as THREE.PerspectiveCamera
    const fov = 62 + (set.reducedMotion ? 0 : (running ? 7 : 0) + (chasing ? 3 : 0))
    if (Math.abs(pc.fov - fov) > 0.02) {
      pc.fov += (fov - pc.fov) * (1 - Math.exp(-dt * 4))
      pc.updateProjectionMatrix()
    }
    camera.position.lerp(camPos, smooth)
    const look = fp ? camPos.clone().add(f) : tmp.hand.set(eye.x + f.x * 6 + Math.cos(rt.camYaw) * 0.42, eye.y + f.y * 6, eye.z + f.z * 6 - Math.sin(rt.camYaw) * 0.42)
    if (!rt.introCam) camera.lookAt(look)
    rt.camPos.copy(camera.position)
    camera.getWorldDirection(rt.camDir)
    audio.setListener(camera.position, rt.camDir)

    // ----- flashlight -----
    const on = g.flashlight
    // beam starts just in front of the hand-held torch so it does not light the torch itself
    const handObj = avatarRefs.hand
    if (!fp && handObj) handObj.getWorldPosition(tmp.hand)
    else tmp.hand.set(p.x + Math.cos(rt.camYaw) * 0.22 + rt.camDir.x * 0.75, 1.32 + rt.camDir.y * 0.75, p.z - Math.sin(rt.camYaw) * 0.22 + rt.camDir.z * 0.75)
    spot.current.position.copy(tmp.hand)
    spotTarget.position.set(tmp.hand.x + rt.camDir.x * 8, tmp.hand.y + rt.camDir.y * 8 - 0.4, tmp.hand.z + rt.camDir.z * 8)
    let fl = rt.flashFlicker > 0 ? (Math.random() < 0.5 ? 0.05 : 1) : 1
    rt.flashFlicker = Math.max(0, rt.flashFlicker - dt)
    spot.current.intensity = on ? 38 * fl : 0
    beam.current.visible = on && shadows
    beam.current.position.copy(tmp.hand)
    beam.current.lookAt(spotTarget.position)
    beamMat.uniforms.k.value = 0.085 * fl

    // the flashlight held in front of the camera, bottom right
    const torch = body.current
    torch.position.copy(camera.position)
    torch.quaternion.copy(camera.quaternion)
    const sway = set.reducedMotion ? 0 : Math.sin(rt.time * (running ? 13 : 8) * 0.5) * 0.012 * Math.min(1, rt.speed / 2)
    torch.translateX(0.24 + sway)
    torch.translateY(-0.24 + Math.abs(sway))
    torch.translateZ(-0.5)
    lensMat.emissiveIntensity = on ? 1.2 * fl : 0
  })

  return (
    <>
      <group ref={me}>
        <Avatar glb={false} who="visitor" />
      </group>
      <group ref={body}>
        <group rotation={[-Math.PI / 2 + 0.08, 0, 0.05]}>
          <mesh>
            <cylinderGeometry args={[0.028, 0.024, 0.26, 14]} />
            <meshStandardMaterial color="#26272b" roughness={0.4} metalness={0.7} />
          </mesh>
          <mesh position={[0, 0.15, 0]}>
            <cylinderGeometry args={[0.042, 0.03, 0.06, 16]} />
            <meshStandardMaterial color="#3a3b40" roughness={0.35} metalness={0.8} />
          </mesh>
          <mesh position={[0, 0.182, 0]} rotation={[-Math.PI / 2, 0, 0]} material={lensMat}>
            <circleGeometry args={[0.036, 16]} />
          </mesh>

        </group>
      </group>
      <primitive object={spotTarget} />
      <mesh ref={beam} geometry={beamGeo} material={beamMat} frustumCulled={false} renderOrder={5} />
      <spotLight ref={spot} target={spotTarget} color="#fff1d6" intensity={0} angle={0.42} penumbra={0.55} distance={18} decay={1.6} castShadow={shadows} shadow-mapSize={[1024, 1024]} shadow-bias={-0.0005} shadow-camera-near={0.3} />
    </>
  )
}
