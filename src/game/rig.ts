// Skeletal animation for the realistic characters.
//
// Every character shares one 52-bone humanoid skeleton. Instead of playing canned clips, the body is posed each frame:
// feet are placed on the floor by distance walked and the legs are solved to reach them (inverse kinematics), so a
// planted foot stays exactly where it landed at any speed. Arms are solved to hand targets the same way.
// All poses are written in character space: +z forward, +x her left, +y up, metres.
import * as THREE from 'three'
import type { Take } from './motion'

type Q = THREE.Quaternion
type V = THREE.Vector3
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const B = 'mixamorig'
const SIDES = ['Left', 'Right'] as const
/**
 * Bone names, put together once. Building them inside the frame loop (side + 'Arm') made thousands of short-lived
 * strings a second, and Safari on iOS 26.2 crashes when such a string is used to look something up.
 */
const PARTS = ['Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase', 'HandIndex1', 'HandPinky1', 'HandMiddle1'] as const
type Part = (typeof PARTS)[number]
const both = <T>(f: (s: 'Left' | 'Right') => T) => ({ Left: f('Left'), Right: f('Right') })
export const N = both((s) => Object.fromEntries(PARTS.map((p) => [p, [s, p].join('')])) as Record<Part, string>)
const FINGER = both((s) => Object.fromEntries(['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].map((f) => [f, [0, 1, 2, 3, 4].map((i) => [s, 'Hand', f, i].join(''))])) as Record<string, string[]>)
export type Side = (typeof SIDES)[number]
const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'] as const

const e1 = new THREE.Euler(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m1 = new THREE.Matrix4()
const a1 = v(), a2 = v(), a3 = v()
const euler = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(e1.set(x, y, z, 'YXZ'))
/** rotation whose x axis is dir and whose y axis leans toward pole */
function basis(dir: V, pole: V, out = new THREE.Quaternion()) {
  a1.copy(dir).normalize()
  a2.copy(pole).addScaledVector(a1, -pole.dot(a1))
  if (a2.lengthSq() < 1e-8) a2.set(a1.y, -a1.x, 0).addScaledVector(a1, 0)
  a2.normalize()
  a3.crossVectors(a1, a2)
  return out.setFromRotationMatrix(m1.makeBasis(a1, a2, a3))
}
const damp = (c: number, t: number, k: number, dt: number) => c + (t - c) * (1 - Math.exp(-k * dt))
const clamp = THREE.MathUtils.clamp
const smooth = (x: number) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t) }

type Bone = { o: THREE.Object3D; parent: string | null; restQ: Q; restP: V; local: V; d: Q; p: V; q: Q }

/** a complete pose request; everything is optional and blended by the caller */
export class Pose {
  hipsY = 0 // metres relative to standing
  hipsZ = 0
  hipsX = 0
  hips = [0, 0, 0] // pitch, yaw, roll
  spine = [0, 0, 0] // spread over three vertebrae
  head = [0, 0, 0] // spread over neck and head
  foot: Record<Side, { p: V; pitch: number; yaw: number }> = { Left: { p: v(), pitch: 0, yaw: 0 }, Right: { p: v(), pitch: 0, yaw: 0 } }
  hand: Record<Side, { p: V; pole: V; w: number }> = { Left: { p: v(), pole: v(), w: 0 }, Right: { p: v(), pole: v(), w: 0 } }
  /** free arm swing used where w = 0: forward swing, outward lift, elbow bend */
  swing: Record<Side, [number, number, number]> = { Left: [0, 0, 0], Right: [0, 0, 0] }
  curl: Record<Side, number> = { Left: 0.35, Right: 0.35 }
  /** how far the thumb folds with the fingers */
  thumb: Record<Side, number> = { Left: 0.28, Right: 0.28 }
  shrug = 0
  /** turns added on top of a motion-captured clip (looking around, aiming): pitch, yaw, roll */
  lookSpine = [0, 0, 0]
  lookHead = [0, 0, 0]
}

export class Rig {
  b: Record<string, Bone> = {}
  order: string[] = []
  root: THREE.Object3D
  base = new THREE.Matrix4()
  baseQ = new THREE.Quaternion()
  hipY: number
  legLen: number
  armLen: number
  ankle: number
  restFoot: Record<Side, V> = { Left: v(), Right: v() }
  armPole: Record<Side, V> = { Left: v(), Right: v() }
  across: Record<Side, V> = { Left: v(), Right: v() }
  fdir: Record<Side, V> = { Left: v(), Right: v() }
  curlAxis: Record<Side, V> = { Left: v(), Right: v() }
  /** centre of the right palm, character space; updated by solve() */
  palm = v()
  constructor(root: THREE.Object3D) {
    this.root = root
    root.updateMatrixWorld(true)
    const inv = root.matrixWorld.clone().invert()
    const hips = root.getObjectByName(B + 'Hips')!
    const visit = (o: THREE.Object3D, parent: string | null) => {
      if (!(o as any).isBone) return
      const m = inv.clone().multiply(o.matrixWorld)
      const p = v(), q = new THREE.Quaternion()
      m.decompose(p, q, v())
      const name = o.name.replace(B, '')
      this.b[name] = { o, parent, restQ: q, restP: p, local: v(), d: new THREE.Quaternion(), p: p.clone(), q: q.clone() }
      this.order.push(name)
      o.children.forEach((c) => visit(c, name))
    }
    visit(hips, null)
    this.base.copy(inv).multiply(hips.parent!.matrixWorld)
    this.base.decompose(v(), this.baseQ, v())
    // offset from the parent joint, in character space
    for (const n of this.order) {
      const b = this.b[n]
      if (b.parent) b.local.subVectors(b.restP, this.b[b.parent].restP)
    }
    const P = (n: string) => this.b[n].restP
    this.hipY = P('Hips').y
    this.legLen = P('LeftUpLeg').distanceTo(P('LeftLeg')) + P('LeftLeg').distanceTo(P('LeftFoot'))
    this.armLen = P('LeftArm').distanceTo(P('LeftForeArm')) + P('LeftForeArm').distanceTo(P('LeftHand'))
    this.ankle = P('LeftFoot').y
    for (const s of SIDES) {
      const sgn = s === 'Left' ? 1 : -1
      this.restFoot[s].set(sgn * 0.095, this.ankle, 0.0)
      const S = P(N[s].Arm), E = P(N[s].ForeArm), H = P(N[s].Hand)
      const line = v().subVectors(H, S).normalize()
      this.armPole[s].subVectors(E, S).addScaledVector(line, -v().subVectors(E, S).dot(line)).normalize()
      const I = P(N[s].HandIndex1), K = P(N[s].HandPinky1), M = P(N[s].HandMiddle1)
      this.across[s].subVectors(I, K).normalize()
      this.fdir[s].subVectors(M, H).normalize()
      // curling moves fingertips toward the palm, which faces the thigh in the rest pose
      const n = v().crossVectors(this.across[s], this.fdir[s])
      const inward = v(-sgn, -0.4, 0)
      this.curlAxis[s].copy(this.across[s])
      if (v().crossVectors(this.across[s], this.fdir[s]).dot(inward) < 0) this.curlAxis[s].negate()
      void n
    }
  }

  private place(n: string, d: Q) {
    const b = this.b[n]
    b.d.copy(d)
    if (b.parent) {
      const P = this.b[b.parent]
      b.p.copy(b.local).applyQuaternion(P.d).add(P.p)
    }
    b.q.copy(d).multiply(b.restQ)
  }

  /** joint position of a child before the child itself is placed */
  private aim(n: string, child: string, target: V, pole: V, restPole: V) {
    const b = this.b[n]
    basis(this.b[child].local, restPole, q1)
    basis(v().subVectors(target, b.p), pole, q2)
    return new THREE.Quaternion().copy(q2).multiply(q1.invert())
  }

  /** two-bone chain a → b → c reaching for target, bending toward pole */
  private chain(a: string, b: string, c: string, target: V, pole: V, restPole: V) {
    const A = this.b[a]
    const l1 = this.b[b].local.length(), l2 = this.b[c].local.length()
    const to = v().subVectors(target, A.p)
    const dist = clamp(to.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.998)
    to.normalize()
    const x = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist)
    const h = Math.sqrt(Math.max(0, l1 * l1 - x * x))
    const side = pole.clone().addScaledVector(to, -pole.dot(to)).normalize()
    const mid = A.p.clone().addScaledVector(to, x).addScaledVector(side, h)
    const end = A.p.clone().addScaledVector(to, dist)
    this.place(a, this.aim(a, b, mid, side, restPole))
    this.place(b, new THREE.Quaternion())
    this.place(b, this.aim(b, c, end, side, restPole))
  }

  solve(p: Pose, grip = 0, gripDir?: V, take?: Take) {
    const { b } = this
    const cw = take ? take.w : 0
    const tw = new THREE.Quaternion()
    // replace a solved joint by the captured one, by weight, with extra turns on top
    const cap = (n: string, w: number, ks = 0, kh = 0) => {
      const c = take?.d[n]
      if (!c || w <= 0.001) return
      const S = p.lookSpine, H = p.lookHead
      const pre = euler(S[0] * ks + H[0] * kh, S[1] * ks + H[1] * kh, S[2] * ks + H[2] * kh)
      this.place(n, tw.copy(b[n].d).slerp(pre.multiply(c), w).clone())
    }
    // body
    const H = b.Hips
    H.p.copy(H.restP).add(a1.set(p.hipsX, p.hipsY, p.hipsZ))
    const capHips = v().copy(H.restP).add(take ? take.hips : a1.set(0, 0, 0))
    const dh = euler(p.hips[0], p.hips[1], p.hips[2])
    H.d.copy(dh)
    // drop the pelvis when a planted foot would otherwise be out of reach
    let drop = 0
    for (const s of SIDES) {
      const hip = b[N[s].UpLeg].local.clone().applyQuaternion(dh).add(H.p)
      const f = p.foot[s].p
      const flat = Math.hypot(f.x - hip.x, f.z - hip.z)
      const reach = this.legLen * 0.992
      if (flat < reach) drop = Math.max(drop, hip.y - f.y - Math.sqrt(reach * reach - flat * flat))
    }
    H.p.y -= Math.min(drop, 0.2)
    H.p.lerp(capHips, cw)
    this.place('Hips', dh)
    cap('Hips', cw)
    dh.copy(H.d)
    const sp = (k: number) => euler(p.spine[0] * k, p.spine[1] * k, p.spine[2] * k)
    let d = dh.clone().multiply(sp(0.3))
    this.place('Spine', d)
    cap('Spine', cw, 0.3)
    d = b.Spine.d.clone()
    this.place('Spine1', (d = d.multiply(sp(0.35 * (1 - cw)))))
    cap('Spine1', cw, 0.65)
    d = b.Spine1.d.clone()
    this.place('Spine2', (d = d.multiply(sp(0.35 * (1 - cw)))))
    cap('Spine2', cw, 1)
    d = b.Spine2.d.clone()
    const chest = d.clone()
    this.place('Neck', (d = d.clone().multiply(euler(p.head[0] * 0.4, p.head[1] * 0.4, p.head[2] * 0.4))))
    cap('Neck', cw, 1, 0.4)
    this.place('Head', d.clone().multiply(euler(p.head[0] * 0.6, p.head[1] * 0.6, p.head[2] * 0.6)))
    cap('Head', cw, 1, 1)

    for (const s of SIDES) {
      const sgn = s === 'Left' ? 1 : -1
      // legs
      this.place(N[s].UpLeg, dh)
      const F = p.foot[s]
      const kneeDir = v(Math.sin(F.yaw) + sgn * 0.08, 0.15, Math.cos(F.yaw)).applyQuaternion(euler(0, p.hips[1] * 0.5, 0))
      this.chain(N[s].UpLeg, N[s].Leg, N[s].Foot, F.p, kneeDir, a2.set(0, 0, 1).clone())
      const fd = euler(F.pitch, F.yaw, 0)
      this.place(N[s].Foot, fd)
      // toes stay flat on the ground while the heel peels off
      this.place(N[s].ToeBase, euler(F.pitch > 0 ? F.pitch * (F.pitch > 1.1 ? 1 : 0.25) : F.pitch, F.yaw, 0))

      cap(N[s].UpLeg, cw)
      cap(N[s].Leg, cw)
      cap(N[s].Foot, cw)
      cap(N[s].ToeBase, cw)

      // arms: a natural swing, blended toward an explicit hand target when there is one
      this.place(N[s].Shoulder, chest.clone().multiply(euler(0, 0, sgn * p.shrug)))
      cap(N[s].Shoulder, cw, 1)
      this.place(N[s].Arm, chest)
      const [fwd, out, bend] = p.swing[s]
      const S = b[N[s].Arm].p
      const up = v(sgn * Math.sin(0.13 + out), -Math.cos(0.13 + out), 0).applyQuaternion(euler(-fwd, 0, 0))
      const lo = v(sgn * Math.sin(0.05 + out * 0.6), -Math.cos(0.05 + out * 0.6), 0).applyQuaternion(euler(-fwd - 0.14 - bend, 0, 0))
      const L1 = b[N[s].ForeArm].local.length(), L2 = b[N[s].Hand].local.length()
      const t = v().addScaledVector(up, L1).addScaledVector(lo, L2).applyQuaternion(chest).add(S)
      const pole = v(sgn * 0.35, -0.15, -1).applyQuaternion(chest)
      const T = p.hand[s]
      if (T.w > 0) {
        t.lerp(T.p, T.w)
        pole.lerp(T.pole, T.w)
      }
      this.chain(N[s].Arm, N[s].ForeArm, N[s].Hand, t, pole, this.armPole[s])
      const aw = cw * (1 - smooth(T.w * 1.05))
      cap(N[s].Arm, aw, 1)
      cap(N[s].ForeArm, aw, 1)
      let hd = b[N[s].ForeArm].d.clone()
      if (s === 'Right' && grip > 0 && gripDir) {
        // fist around the torch: knuckles across the beam, fingers wrapped below
        const f = v().subVectors(b.RightHand.p, b.RightForeArm.p).normalize()
        const g = basis(gripDir, f).multiply(basis(this.across.Right, this.fdir.Right).invert())
        hd.slerp(g, grip * 0.75)
      }
      this.place(N[s].Hand, hd)
      cap(N[s].Hand, aw, 1)
      const curl = s === 'Right' && grip > 0 ? THREE.MathUtils.lerp(p.curl[s], 1.25, grip) : p.curl[s]
      for (const f of FINGERS)
        for (let i = 1; i <= 4; i++) {
          const n = FINGER[s][f][i]
          const j = b[n]
          if (!j) continue
          const k = f === 'Thumb' ? curl * p.thumb[s] : curl * (i === 1 ? 0.8 : 1) * (1 + (f === 'Pinky' ? 0.12 : f === 'Index' ? -0.08 : 0))
          this.place(n, b[j.parent!].d.clone().multiply(q1.setFromAxisAngle(this.curlAxis[s], i === 4 ? 0 : k)))
        }
    }
    const M = b.RightHandMiddle1.p
    this.palm.lerpVectors(b.RightHand.p, M, 0.85)
    const palmN = v().crossVectors(this.curlAxis.Right, this.fdir.Right).applyQuaternion(b.RightHand.d)
    this.palm.addScaledVector(palmN, 0.028)

    // captured clips come from other proportions: never let a sole sink through the floor
    if (cw > 0) {
      let low = 0
      for (const s of SIDES) low = Math.min(low, b[N[s].Foot].p.y - this.ankle, b[N[s].ToeBase].p.y - b[N[s].ToeBase].restP.y)
      if (low < 0) for (const n of this.order) b[n].p.y -= low * cw
      if (low < 0) this.palm.y -= low * cw
    }

    // write local rotations
    for (const n of this.order) {
      const x = b[n]
      const pq = x.parent ? b[x.parent].q : this.baseQ
      x.o.quaternion.copy(pq).invert().multiply(x.q)
    }
    H.o.position.copy(a1.copy(H.p).applyMatrix4(m1.copy(this.base).invert()))
  }
}

/** distance-driven gait. Returns foot targets, pelvis and arm phase for a given local velocity direction. */
export class Gait {
  phase = 0
  w = 0 // 0 standing, 1 walking
  r = 0 // 0 walk, 1 run
  dir = v(0, 0, 1)
  /** metres per full cycle (two steps) */
  static stride(speed: number, r: number, leg = 0.79) {
    return (THREE.MathUtils.lerp(0.95 + Math.min(speed, 2.2) * 0.26, 2.55, r) * leg) / 0.79
  }
  update(p: Pose, rig: Rig, dt: number, vx: number, vz: number, opts: { limp?: number; low?: number } = {}) {
    const speed = Math.hypot(vx, vz)
    this.w = damp(this.w, speed > 0.12 ? clamp(speed / 0.7, 0.35, 1) : 0, 9, dt)
    this.r = damp(this.r, smooth((speed - 2.3) / 1.4), 7, dt)
    if (speed > 0.12) this.dir.lerp(a1.set(vx / speed, 0, vz / speed), 1 - Math.exp(-10 * dt))
    const S = Gait.stride(speed, this.r, rig.legLen)
    this.phase = (this.phase + (speed * dt) / S) % 1
    const { w, r, dir } = this
    const duty = THREE.MathUtils.lerp(0.6, 0.36, r)
    const travel = duty * S
    const limp = opts.limp ?? 0
    for (const s of SIDES) {
      const t = (this.phase + (s === 'Left' ? 0 : 0.5)) % 1
      let along: number, y = 0, pitch = 0
      const front = travel * THREE.MathUtils.lerp(0.46, 0.4, r)
      if (t < duty) {
        const u = t / duty
        along = front - travel * u
        pitch = u < 0.14 ? -0.32 * (1 - u / 0.14) * (1 - r * 0.8) : u > 0.55 ? ((u - 0.55) / 0.45) ** 1.6 * THREE.MathUtils.lerp(0.75, 0.95, r) : 0
        y = Math.max(0, Math.sin(Math.max(0, pitch))) * 0.13
      } else {
        const u = (t - duty) / (1 - duty)
        const e = u - Math.sin(u * Math.PI * 2) / (Math.PI * 2) * 0.85
        along = front - travel + travel * e
        const end = Math.sin(THREE.MathUtils.lerp(0.75, 0.95, r)) * 0.13
        y = end * (1 - smooth(u * 1.6)) + Math.sin(Math.PI * Math.pow(u, 0.8)) * THREE.MathUtils.lerp(0.075, 0.3, r) * (s === 'Left' ? 1 - limp * 0.8 : 1)
        pitch = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.75, 1.15, r), -0.32 * (1 - r * 0.8), smooth(u * 1.15))
      }
      const F = p.foot[s]
      const rest = rig.restFoot[s]
      const back = dir.z < -0.3 ? -1 : 1
      F.p.set(rest.x * (1 - 0.35 * w - 0.2 * r) + dir.x * along * w, rest.y + y * w, rest.z + dir.z * along * w)
      F.pitch = pitch * w * back * (Math.abs(dir.z) > 0.3 ? 1 : 0.2)
      F.yaw = (s === 'Left' ? 1 : -1) * 0.12 * (1 - r * 0.7)
    }
    const c = Math.cos(this.phase * Math.PI * 2), s2 = Math.cos(this.phase * Math.PI * 4)
    const c2 = Math.cos((this.phase - duty * 0.5) * Math.PI * 4)
    p.hipsY += w * THREE.MathUtils.lerp(-0.022 + c2 * 0.016, -0.055 - c2 * 0.035, r)
    p.hipsX += w * Math.cos((this.phase - duty * 0.5) * Math.PI * 2) * 0.022 * (1 - r * 0.5)
    // pelvis turns with the leading leg, chest counter-rotates
    p.hips[1] += -c * w * THREE.MathUtils.lerp(0.1, 0.16, r)
    p.hips[2] += Math.cos((this.phase - duty * 0.5) * Math.PI * 2) * w * 0.04
    p.hips[0] += w * THREE.MathUtils.lerp(0.02, 0.14, r)
    p.spine[1] += c * w * THREE.MathUtils.lerp(0.18, 0.36, r)
    p.spine[0] += w * THREE.MathUtils.lerp(0.03, 0.1, r)
    p.head[1] += -c * w * THREE.MathUtils.lerp(0.08, 0.2, r)
    p.head[0] += -w * THREE.MathUtils.lerp(0.02, 0.16, r) + s2 * w * 0.012
    const amp = THREE.MathUtils.lerp(0.36, 0.75, r) * w
    const bend = THREE.MathUtils.lerp(0.22, 1.35, r) * w
    p.swing.Left = [-c * amp - 0.12 * r * w, 0.03 + 0.08 * r * w, bend - c * 0.2 * w]
    p.swing.Right = [c * amp - 0.12 * r * w, 0.03 + 0.08 * r * w, bend + c * 0.2 * w]
    p.curl.Left = p.curl.Right = 0.35 + 0.5 * r * w
    return speed
  }
}

export { damp, smooth, clamp, euler, v }
