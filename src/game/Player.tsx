import * as THREE from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { rt, bus, forwardOf } from './runtime'
import { activeBoxes, resolve, rayDist } from './collision'
import { doors, doorById, items, roomAt, roomDefs, START, DoorDef, Item, CORRIDOR_H, ROOM_H } from './layout'
import { Avatar, avatarRefs, useGlbAvailable } from './Avatar'
import { audio } from './audio'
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
      g.notify('IT WON’T OPEN', 'The front door is sealed. The only way out is through the mansion.')
      audio.creak({ x: d.center[0], y: 1, z: d.center[1] }, 0.3, 0.6)
      return
    }
    if (d.exit) {
      bus.emit('escape')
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
  if (it.id === 'escape') {
    bus.emit('escape')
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
export function travelTo(x: number, z: number, then?: Target) {
  queue = route(x, z, then)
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
      if (k === 'f') {
        g.toggleFlashlight()
        audio.spark()
      }
      if (k === 'v') g.setSetting('firstPerson', !g.settings.firstPerson)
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

// ---------- the player ----------
export function Player() {
  const body = useRef<THREE.Group>(null!)
  const spot = useRef<THREE.SpotLight>(null!)
  const spotTarget = useMemo(() => new THREE.Object3D(), [])
  const glb = useGlbAvailable()
  const { camera } = useThree()
  const st = useRef({ stride: 0, lastRoom: -1, introT: 0 })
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
    const g = useGame.getState()
    const fresh = g.discovered.length === 0 && !g.flashlight
    if (fresh) {
      rt.action = 'wake'
      rt.frozen = true
      g.setObjective('Where am I…? Find a light.')
      const t1 = setTimeout(() => {
        rt.action = 'pickup'
        audio.footstep(undefined, 0.3)
      }, 3600)
      const t2 = setTimeout(() => {
        rt.action = 'none'
        rt.frozen = false
        useGame.getState().toggleFlashlight(true)
        audio.spark()
        useGame.getState().setObjective('Discover your story. Survive the mansion. Find the exit.')
        useGame.getState().notify('THE HAUNTED RESUME', 'Eight doors. Eight memories. One way out.')
      }, 4900)
      return () => {
        clearTimeout(t1)
        clearTimeout(t2)
      }
    } else {
      rt.action = 'none'
      rt.frozen = false
      if (!g.flashlight) g.toggleFlashlight(true)
    }
  }, [])

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    rt.time += dt
    const g = useGame.getState()
    const set = g.settings
    const p = rt.player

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
    if (!blocked && (ix || iy)) {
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
        // stuck against something during click-to-move: give up
        queue = []
      }
      const want = Math.atan2(-dirX, -dirZ)
      let diff = want - rt.playerYaw
      diff = Math.atan2(Math.sin(diff), Math.cos(diff))
      rt.playerYaw += diff * Math.min(1, dt * 10)
      st.current.stride += moved
      if (st.current.stride > (running ? 0.95 : 0.7)) {
        st.current.stride = 0
        audio.footstep({ x: p.x, y: 0, z: p.z }, running ? 0.8 : 0.45)
      }
    } else if (len === 0) rt.speed *= 0.8
    rt.moving = rt.speed > 0.2
    rt.running = running

    body.current.position.set(p.x, 0, p.z)
    body.current.rotation.y = rt.playerYaw
    body.current.visible = !set.firstPerson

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
        if (info) g.setObjective(`${info.name} — ${info.section}. Examine the glowing objects.`)
      } else {
        rt.checkpoint = { x: p.x, z: p.z, yaw: rt.playerYaw }
        const left = 8 - useGame.getState().discovered.length
        g.setObjective(left > 0 ? `${left} memor${left === 1 ? 'y' : 'ies'} still hidden. Survive the mansion. Find the exit.` : 'Every memory recovered. Escape through the final door.')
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
    if (best?.kind === 'item') hint = best.item.label
    else if (best?.kind === 'door') {
      const d = best.door
      const info = rooms.find((r) => r.id === d.room)
      if (d.locked) hint = 'Try the front door'
      else if (d.exit) hint = 'Open the exit door — escape'
      else hint = `${g.doors[d.id] ? 'Close' : 'Open'} door ${info?.code} — ${info?.name}`
    }
    g.setHint(blocked ? null : hint)

    // ----- camera -----
    const fp = set.firstPerson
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
      const k2 = allowed / hl
      bx *= k2
      bz *= k2
      camPos.set(eye.x + bx, THREE.MathUtils.clamp(eye.y + by * k2, 0.35, ceiling - 0.2), eye.z + bz)
    }
    if (rt.shake > 0 && !set.reducedMotion) {
      camPos.x += (Math.random() - 0.5) * rt.shake * 0.15
      camPos.y += (Math.random() - 0.5) * rt.shake * 0.15
      rt.shake = Math.max(0, rt.shake - dt * 1.5)
    }
    const smooth = fp ? 1 : Math.min(1, dt * 14)
    camera.position.lerp(camPos, smooth)
    const look = fp ? camPos.clone().add(f) : tmp.hand.set(eye.x + f.x * 6 + Math.cos(rt.camYaw) * 0.42, eye.y + f.y * 6, eye.z + f.z * 6 - Math.sin(rt.camYaw) * 0.42)
    if (!rt.introCam) camera.lookAt(look)
    rt.camPos.copy(camera.position)
    camera.getWorldDirection(rt.camDir)
    audio.setListener(camera.position, rt.camDir)

    // ----- flashlight -----
    const on = g.flashlight
    const hand = avatarRefs.hand
    if (hand && !fp) hand.getWorldPosition(tmp.hand)
    else tmp.hand.set(p.x + Math.cos(rt.camYaw) * 0.25, 1.25, p.z - Math.sin(rt.camYaw) * 0.25)
    spot.current.position.copy(tmp.hand)
    spotTarget.position.set(tmp.hand.x + rt.camDir.x * 8, tmp.hand.y + rt.camDir.y * 8 - 0.4, tmp.hand.z + rt.camDir.z * 8)
    let fl = rt.flashFlicker > 0 ? (Math.random() < 0.5 ? 0.05 : 1) : 1
    rt.flashFlicker = Math.max(0, rt.flashFlicker - dt)
    spot.current.intensity = on ? 38 * fl : 0
  })

  return (
    <>
      <group ref={body}>
        <Avatar glb={glb} />
      </group>
      <primitive object={spotTarget} />
      <spotLight ref={spot} target={spotTarget} color="#fff1d6" intensity={0} angle={0.42} penumbra={0.55} distance={18} decay={1.6} castShadow={shadows} shadow-mapSize={[1024, 1024]} shadow-bias={-0.0005} shadow-camera-near={0.3} />
    </>
  )
}
