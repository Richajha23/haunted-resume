// Motion-captured clips (Mixamo), baked to rotations measured from the T-pose, so one file drives every character.
import * as THREE from 'three'
import type { Rig } from './rig'

type Meta = { fps: number; bones: string[]; rest: Record<string, [number, number, number]>; clips: Record<string, { n: number; off: number; drift: [number, number, number]; loop: number }> }
export type Library = Meta & { data: Int16Array }
let lib: Library | null = null
let pending: Promise<Library> | null = null
export function loadMotion() {
  return (pending ||= Promise.all([fetch('/models/motion/motion.json').then((r) => r.json()), fetch('/models/motion/motion.bin').then((r) => r.arrayBuffer())]).then(([m, b]) => (lib = { ...m, data: new Int16Array(b) })))
}
export const hasClip = (n: string) => !!lib?.clips[n]
export const clipLength = (n: string) => (lib ? (lib.clips[n].n - 1) / lib.fps : 1)
/** metres per second the clip itself travels, on a body with the given standing hip height */
export function clipSpeed(n: string, hip: number) {
  const c = lib!.clips[n]
  return (Math.hypot(c.drift[0], c.drift[2]) / clipLength(n)) * (hip / lib!.rest.Hips[1])
}

const A = new THREE.Quaternion(), Bq = new THREE.Quaternion()
const ab = (u: THREE.Vector3, w: THREE.Vector3) => new THREE.Quaternion().setFromUnitVectors(u, w)

/** the arms of these characters rest at an angle, the clips start from a T-pose: rotation that lines the two up */
function alignment(rig: Rig, L: Library) {
  const out: Record<string, THREE.Quaternion> = {}
  const child: Record<string, string> = {}
  for (const s of ['Left', 'Right']) Object.assign(child, { [s + 'Arm']: s + 'ForeArm', [s + 'ForeArm']: s + 'Hand', [s + 'UpLeg']: s + 'Leg', [s + 'Leg']: s + 'Foot' })
  const T = (n: string) => new THREE.Vector3(...L.rest[n])
  for (const n of L.bones) {
    out[n] = new THREE.Quaternion()
    const c = child[n]
    if (c) {
      const mine = rig.b[c].restP.clone().sub(rig.b[n].restP).normalize()
      const theirs = T(c).sub(T(n)).normalize()
      out[n] = ab(mine, theirs)
    }
    if (n.endsWith('Hand')) {
      const fr = (p: (x: string) => THREE.Vector3) => {
        const x = p(n + 'Middle1').sub(p(n)).normalize()
        const y = p(n + 'Index1').sub(p(n + 'Pinky1'))
        y.addScaledVector(x, -y.dot(x)).normalize()
        return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)))
      }
      out[n] = fr(T).multiply(fr((x) => rig.b[x].restP.clone()).invert())
    }
  }
  return out
}

export class Take {
  d: Record<string, THREE.Quaternion> = {}
  /** pelvis offset from standing, in this character's metres */
  hips = new THREE.Vector3()
  w = 0
}

/** crossfades clips; each layer keeps its own time */
export class Mixer {
  take = new Take()
  private layers = new Map<string, { t: number; w: number; goal: number; k: number }>()
  private al: Record<string, THREE.Quaternion> | null = null
  constructor(private rig: Rig) {}
  /** wants: clip → [weight, playback rate, once]. Locomotion clips given the same phase group stay in step. */
  update(dt: number, wants: Record<string, [number, number, boolean?]>, fade = 9, sync: string[] = []) {
    const T = this.take
    if (!lib) return void (T.w = 0)
    this.al ||= alignment(this.rig, lib)
    for (const k in wants) if (lib.clips[k] && !this.layers.has(k)) this.layers.set(k, { t: 0, w: 0, goal: 0, k: 0 })
    let sum = 0
    // clips in a sync group share one normalised phase, so left foot meets left foot while blending
    let phase = -1
    for (const [k, l] of this.layers) {
      const w = wants[k]
      l.goal = w ? w[0] : 0
      const was = l.w
      l.w += (l.goal - l.w) * (1 - Math.exp(-fade * dt))
      if (l.w < 0.004 && l.goal === 0) {
        this.layers.delete(k)
        continue
      }
      const len = clipLength(k)
      if (was === 0 && !sync.includes(k)) l.t = 0
      if (w) l.t += dt * w[1]
      l.t = w?.[2] ? Math.min(l.t, len - 1e-3) : ((l.t % len) + len) % len
      if (sync.includes(k) && l.goal > 0) phase = phase < 0 || l.w > 0.5 ? l.t / len : phase
      sum += l.w
    }
    for (const k of sync) {
      const l = this.layers.get(k)
      if (l && phase >= 0) l.t = phase * clipLength(k) * 0.9999
    }
    T.w = Math.min(1, sum)
    if (sum < 0.004) return
    T.hips.set(0, 0, 0)
    const stride = lib.bones.length * 4 + 3
    const { data } = lib
    let acc = 0
    const unit = this.rig.hipY / 4096
    for (const [k, l] of this.layers) {
      const c = lib.clips[k]
      const f = l.t * lib.fps, i = Math.min(c.n - 2, Math.floor(f)), u = f - i
      const o0 = c.off + i * stride, o1 = o0 + stride
      acc += l.w
      const mix = l.w / acc
      for (let b = 0; b < lib.bones.length; b++) {
        const n = lib.bones[b], j = b * 4
        A.set(data[o0 + j], data[o0 + j + 1], data[o0 + j + 2], data[o0 + j + 3]).normalize()
        Bq.set(data[o1 + j], data[o1 + j + 1], data[o1 + j + 2], data[o1 + j + 3]).normalize()
        A.slerp(Bq, u).multiply(this.al[n])
        const D = (T.d[n] ||= new THREE.Quaternion())
        if (mix >= 0.999) D.copy(A)
        else D.slerp(A, mix)
      }
      const h = stride - 3
      const g = l.t / clipLength(k)
      const hx = (data[o0 + h] * (1 - u) + data[o1 + h] * u) * unit
      const travelX = (c.drift[0] / lib.rest.Hips[1]) * this.rig.hipY * g, travelZ = (c.drift[2] / lib.rest.Hips[1]) * this.rig.hipY * g
      const x0 = data[c.off + h] * unit, z0 = data[c.off + h + 2] * unit
      const y = (data[o0 + h + 1] * (1 - u) + data[o1 + h + 1] * u) * unit - this.rig.hipY
      const z = (data[o0 + h + 2] * (1 - u) + data[o1 + h + 2] * u) * unit
      T.hips.x += (hx - x0 - travelX - T.hips.x) * mix
      T.hips.y += (y - T.hips.y) * mix
      T.hips.z += (z - z0 - travelZ - T.hips.z) * mix
    }
  }
}
