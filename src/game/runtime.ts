import * as THREE from 'three'

// Per-frame mutable game data. Kept outside React state so 60fps updates never re-render.
export type AvatarAction = 'none' | 'door' | 'fear' | 'lookback' | 'wake' | 'pickup' | 'listen' | 'chained' | 'grabbed'

export const rt = {
  player: new THREE.Vector3(0, 0, 0.5),
  playerYaw: 0,
  speed: 0,
  /** share of the game's files downloaded so far, 0..1 */
  load: 0,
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
