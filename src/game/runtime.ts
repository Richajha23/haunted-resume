import * as THREE from 'three'

// Per-frame mutable game data. Kept outside React state so 60fps updates never re-render.
export type AvatarAction = 'none' | 'door' | 'fear' | 'lookback' | 'wake' | 'pickup' | 'listen'

export const rt = {
  player: new THREE.Vector3(0, 0, 0.5),
  playerYaw: 0,
  speed: 0,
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
  ghost: { pos: new THREE.Vector3(0, 0, -60), yaw: 0, opacity: 0, visible: false, state: 'hidden' as string, dist: 99 },
  flashFlicker: 0,
  lightsFlicker: 0,
  lightning: 0,
  shake: 0,
  fear: 0,
  checkpoint: { x: 0, z: 0, yaw: 0 },
  frozen: false,
  time: 0,
  introCam: false,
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
