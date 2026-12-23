import * as THREE from 'three'

// Per-frame mutable game data. Kept outside React state so 60fps updates never re-render.
export type AvatarAction = 'none' | 'door' | 'fear' | 'lookback' | 'wake' | 'pickup' | 'listen' | 'chained' | 'grabbed' | 'cower' | 'startle' | 'relief' | 'calm' | 'hug'

export type Who = 'girl' | 'shadow' | 'widow'
export type Spirit = { pos: THREE.Vector3; yaw: number; op: number; goal: number; mode: string; t: number; dur: number; seen: number; dist: number; stand: number; moving: number; arm: number; data: any }
const spirit = (): Spirit => ({ pos: new THREE.Vector3(0, 0, -60), yaw: 0, op: 0, goal: 0, mode: 'off', t: 0, dur: 0, seen: 0, dist: 99, stand: 1, moving: 0, arm: 0, data: {} })

export const rt = {
  player: new THREE.Vector3(0, 0, 0.5),
  playerYaw: 0,
  speed: 0,
  /** share of the game's files downloaded so far, 0..1 */
  load: 0,
  /** share of the shaders built so far, 0..1 (slow in Safari, quick elsewhere) */
  prepared: 0,
  /** metres per step, from the walk cycle, so footsteps sound when feet land */
  stride: 0.7,
  moving: false,
  running: false,
  camYaw: 0,
  camPitch: -0.12,
  camPos: new THREE.Vector3(),
  camDir: new THREE.Vector3(0, 0, -1),
  keys: new Set<string>(),
  joy: { x: 0, y: 0, active: false },
  runHeld: false,
  moveTarget: null as THREE.Vector3 | null,
  doorAngle: {} as Record<string, number>,
  teleport: null as null | { x: number; z: number; yaw: number },
  action: 'none' as AvatarAction,
  actionT: 0,
  ghost: { pos: new THREE.Vector3(0, 0, -60), yaw: 0, opacity: 0, visible: false, state: 'hidden' as string, dist: 99, /** she is in the camera's face */ scare: false },
  flashFlicker: 0,
  lightsFlicker: 0,
  lightning: 0,
  shake: 0,
  fear: 0,
  checkpoint: { x: 0, z: 0, yaw: 0 },
  frozen: false,
  time: 0,
  introCam: false,
  /** seconds she is too frightened to move */
  hold: 0,
  /** seconds every lamp in the house stays dark */
  blackout: 0,
  /** doors thrown shut by something unseen swing much faster */
  slam: {} as Record<string, boolean>,
  /** rocking chairs: current angle, and how hard they are rocking by themselves */
  rock: { hall: { a: 0, amp: 0 }, bedroom: { a: 0, amp: 0 } },
  /** how frightening the nearest of the three other ghosts is right now, 0..1 */
  dread: 0,
  /** the filmed escape is running: it moves the runners, the ghosts and the camera */
  cine: false,
  /** what the filmed escape asks of both faces: out of breath, screaming, in tears, smiling, eyes shut, looking at each other */
  mood: { pant: 0, scream: 0, tears: 0, smile: 0, shut: 0, look: 0 },
  /** hand in hand: 0 = apart, 1 = holding; the point where their hands meet, in the world */
  link: { k: 0, at: new THREE.Vector3() },
  spirits: { girl: spirit(), shadow: spirit(), widow: spirit() },
  /** Richa, the trapped girl the visitor rescues. Her 3D model reads these values, not the player's. */
  richa: {
    pos: new THREE.Vector3(0, 0, -44.2),
    yaw: 0,
    speed: 0,
    action: 'chained' as AvatarAction,
    fear: 0.6,
    state: 'trapped' as 'trapped' | 'freeing' | 'following' | 'grabbed' | 'escaped',
  },
}

type Handler = (data?: any) => void
const handlers: Record<string, Handler[]> = {}
export const bus = {
  on(type: string, h: Handler) {
    ;(handlers[type] ||= []).push(h)
    return () => {
      handlers[type] = (handlers[type] || []).filter((x) => x !== h)
    }
  },
  emit(type: string, data?: any) {
    ;(handlers[type] || []).forEach((h) => h(data))
  },
}

export function forwardOf(yaw: number) {
  return new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw))
}

/** a short scripted reaction of the visitor; it never interrupts a stronger one */
const RANK: Partial<Record<AvatarAction, number>> = { listen: 1, lookback: 2, startle: 3, fear: 4, cower: 5, wake: 9 }
export function react(action: AvatarAction, ms: number) {
  if (rt.frozen || rt.cine || (RANK[rt.action] ?? 0) > (RANK[action] ?? 0)) return
  rt.action = action
  const id = ++rt.actionT
  setTimeout(() => rt.actionT === id && rt.action === action && (rt.action = 'none'), ms)
}
