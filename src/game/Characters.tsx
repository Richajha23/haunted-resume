// The realistic cast: the visitor you play, Richa, and the ghost.
// Rigged, skinned models (see ASSETS.md) posed by rig.ts. Each reads the same runtime values the game already used.
import * as THREE from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { N, Gait, Pose, Rig, clamp, damp, smooth, v } from './rig'
import { Mixer, clipSpeed, hasClip, loadMotion } from './motion'
import { rt, type Who } from './runtime'
import { avatarRefs } from './refs'
import { Face, Spasm, type Shape } from './acting'
import { useGame } from '../state/store'

const SIDES = ['Left', 'Right'] as const
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

// ---------- materials ----------
type FX = { sway: THREE.Vector3; time: { value: number }; fade: { value: number } }

const NOISE = /* glsl */ `
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }`

/** loose parts (hair, gown) lag behind the body; the ghost dissolves into ash instead of turning glassy */
function enhance(m: THREE.MeshStandardMaterial, geo: THREE.BufferGeometry, fx: FX, loose: number, flutter: number, dissolve: boolean, soiled = false, strands = false) {
  geo.computeBoundingBox()
  const { min, max } = geo.boundingBox!
  m.onBeforeCompile = (s) => {
    s.uniforms.uSway = { value: fx.sway }
    s.uniforms.uT = fx.time
    s.uniforms.uFade = fx.fade
    s.uniforms.uY = { value: new THREE.Vector2(max.y, min.y) }
    s.vertexShader = `uniform vec3 uSway; uniform float uT; uniform vec2 uY; varying vec3 vRest;\n` + s.vertexShader.replace(
      '#include <skinning_vertex>',
      `#include <skinning_vertex>
      vRest = (position - vec3(0., uY.y, 0.)) / (uY.x - uY.y);
      float lk = clamp((uY.x - position.y) / (uY.x - uY.y), 0., 1.);
      lk = lk * lk * ${loose.toFixed(3)};
      transformed += uSway * lk + vec3(sin(uT * 1.7 + vRest.y * 7. + vRest.x * 9.), 0., cos(uT * 1.3 + vRest.y * 6. + vRest.z * 11.)) * ${flutter.toFixed(4)} * lk;`,
    )
    s.fragmentShader = `uniform float uFade; varying vec3 vRest;\n${dissolve || strands ? NOISE : ''}\n` + s.fragmentShader
    if (dissolve)
      s.fragmentShader = s.fragmentShader
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float ash = n3(vRest * 16.) * .65 + n3(vRest * 47.) * .35;
        if (uFade < .995 && ash > uFade * 1.05) discard;`)
        .replace('#include <opaque_fragment>', `if (uFade < .995) outgoingLight = mix(outgoingLight, vec3(.02,.022,.026), smoothstep(.12, .0, uFade * 1.05 - ash));
        #include <opaque_fragment>`)
    if (strands)
      // single hairs: uneven colour, and a sheen broken up strand by strand instead of one hard highlight
      s.fragmentShader = s.fragmentShader
        .replace('#include <map_fragment>', `#include <map_fragment>
        float hs = n3(vec3(vRest.x * 150., vRest.y * 5., vRest.z * 150.)), hc = n3(vec3(vRest.x * 34., vRest.y * 3., vRest.z * 34.));
        diffuseColor.rgb = diffuseColor.rgb * (.45 + 1.5 * hs * (.5 + hc)) + ${dissolve ? 'vec3(.004, .004, .005)' : 'vec3(.016, .010, .007)'} * hs;`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(.95, .62, hs * hc * 1.6);`)
    if (soiled)
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        // grave dirt climbing from the hem, damp streaks, and old blood down the front
        float low = 1. - vRest.y;
        float streak = n3(vec3(vRest.x * 26., vRest.y * 2.2, vRest.z * 26.));
        float mould = n3(vRest * 9.) * .6 + n3(vRest * 31.) * .4;
        diffuseColor.rgb *= mix(vec3(.62, .58, .5), vec3(.2, .16, .12), smoothstep(.25, .95, low * .85 + (mould - .5) * .7));
        diffuseColor.rgb *= .6 + .55 * streak;
        float bl = smoothstep(.6, .68, n3(vec3(vRest.x * 13. + 3., vRest.y * 6., vRest.z * 13.)) * .62 + streak * .38 + .1 * smoothstep(.35, .9, vRest.y) - .06);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.05, .006, .005) * (.4 + streak), bl * .9);`)
  }
  m.customProgramCacheKey = () => `cast${loose}|${flutter}|${dissolve}|${soiled}|${strands}`
}

/** the hair falls apart over one eye, strand by strand */
function partHair(m: THREE.MeshStandardMaterial, hair: THREE.SkinnedMesh, eyes: THREE.SkinnedMesh) {
  const at = (o: THREE.SkinnedMesh) => o.skeleton.boneInverses[o.skeleton.bones.findIndex((b) => b.name === 'mixamorigHead')]
  const P = eyes.geometry.attributes.position as THREE.BufferAttribute, box = new THREE.Box3().setFromBufferAttribute(P)
  const mid = (box.min.x + box.max.x) / 2, L = new THREE.Box3(), p = v()
  for (let i = 0; i < P.count; i++) if (p.fromBufferAttribute(P, i).x > mid) L.expandByPoint(p)
  // both meshes are stored in their own units: go through the head bone they share
  const to = at(hair).clone().invert().multiply(at(eyes)), c = L.getCenter(v()), r = L.getSize(v()).x / 2
  const rim = v(c.x + r, c.y, c.z).applyMatrix4(to)
  c.applyMatrix4(to)
  const { min, max } = hair.geometry.boundingBox!, H = max.y - min.y
  const eye = v(c.x / H, (c.y - min.y) / H, c.z / H), R = (rim.distanceTo(c) / H) * 2.5, before = m.onBeforeCompile
  m.onBeforeCompile = (s, gl) => {
    before.call(m, s, gl)
    s.uniforms.uEye = { value: new THREE.Vector4(eye.x, eye.y, eye.z, R) }
    s.fragmentShader = 'uniform vec4 uEye;\n' + s.fragmentShader.replace('#include <map_fragment>', `
      { vec2 q = (vRest.xy - uEye.xy) / uEye.w; q.y *= q.y > 0. ? 1.1 : .42;
        float gap = 1. - smoothstep(.2, 1., length(q));
        if (vRest.z > uEye.z && gap > .12 + .6 * n3(vec3(vRest.x * 120., vRest.y * 3., 1.))) discard; }
      #include <map_fragment>`)
  }
  const key = m.customProgramCacheKey.bind(m)
  m.customProgramCacheKey = () => key() + '|part'
}

/** both eyeballs turn in their sockets; the lids and the head stay where they are */
function turnEyes(m: THREE.MeshStandardMaterial, geo: THREE.BufferGeometry, gaze: THREE.Vector2) {
  const P = geo.attributes.position, box = new THREE.Box3().setFromBufferAttribute(P as THREE.BufferAttribute)
  const mid = (box.min.x + box.max.x) / 2, L = new THREE.Box3(), R = new THREE.Box3(), p = v()
  for (let i = 0; i < P.count; i++) (p.fromBufferAttribute(P as THREE.BufferAttribute, i).x > mid ? L : R).expandByPoint(p)
  const l = L.getCenter(v()), r = R.getCenter(v()), before = m.onBeforeCompile
  m.onBeforeCompile = (s, gl) => {
    before?.call(m, s, gl)
    s.uniforms.uGaze = { value: gaze }
    s.uniforms.uEyeL = { value: l }
    s.uniforms.uEyeR = { value: r }
    s.vertexShader = 'uniform vec2 uGaze; uniform vec3 uEyeL, uEyeR;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 ec = position.x > ${mid.toFixed(6)} ? uEyeL : uEyeR; vec3 q = transformed - ec;
        float cy = cos(uGaze.x), sy = sin(uGaze.x), cx = cos(uGaze.y), sx = sin(uGaze.y);
        q = vec3(q.x, cx * q.y + sx * q.z, cx * q.z - sx * q.y);
        transformed = ec + vec3(cy * q.x + sy * q.z, q.y, cy * q.z - sy * q.x); }`)
  }
  const key = m.customProgramCacheKey.bind(m)
  m.customProgramCacheKey = () => key() + '|eyes' + mid.toFixed(6)
}

export type Cast = 'player' | 'richa' | 'ghost' | Who
export function useCharacter(url: string, kind: Cast) {
  const { scene } = useGLTF(url)
  return useMemo(() => {
    const model = cloneSkinned(scene) as THREE.Object3D
    const fx: FX = { sway: v(), time: { value: 0 }, fade: { value: 1 } }
    const faces: THREE.Mesh[] = []
    const lit: THREE.MeshStandardMaterial[] = []
    const gaze = new THREE.Vector2()
    const g = kind === 'ghost'
    const spirit = kind === 'girl' || kind === 'shadow' || kind === 'widow'
    model.traverse((o: any) => {
      if (!o.isMesh) return
      o.frustumCulled = false
      const name: string = o.material.name
      const is = (k: string) => name.includes('_' + k + '_')
      const m = (o.material = o.material.clone()) as THREE.MeshStandardMaterial
      o.castShadow = !is('Eyebrows') && !is('Eyelashes') && !is('Eyes') && !is('Teeth')
      o.receiveShadow = !is('Eyes')
      m.metalness = 0
      let loose = 0, flutter = 0
      if (is('Hair')) {
        m.transparent = false
        m.alphaTest = 0.38
        m.side = THREE.DoubleSide
        m.roughness = g ? 0.72 : spirit ? 0.6 : 0.42
        if (g) {
          m.color.set('#4a4a50')
          // it hangs from her head alone, so it falls straight down even when she is on all fours
          o.geometry = o.geometry.clone()
          const head = o.skeleton.bones.findIndex((b: THREE.Bone) => b.name === 'mixamorigHead')
          const n = o.geometry.attributes.position.count
          const idx = new Uint16Array(n * 4), w = new Float32Array(n * 4)
          for (let i = 0; i < n; i++) {
            idx[i * 4] = head
            w[i * 4] = 1
          }
          o.geometry.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4))
          o.geometry.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4))
        }
        loose = g ? 1 : kind === 'player' ? 0.8 : kind === 'widow' ? 0 : 0.6
        flutter = g ? 0.035 : kind === 'girl' ? 0.012 : kind === 'widow' ? 0 : 0.006
      } else if (is('Eyebrows') || is('Eyelashes')) {
        m.transparent = true
        m.depthWrite = false
        if (g) m.alphaTest = 0.3
      } else if (is('Eyes')) {
        m.transparent = false
        m.alphaTest = 0.4
        m.roughness = 0.06
      } else if (is('Teeth') && g) m.color.set('#6a5a4c')
      else if (name.includes('kimono')) {
        m.side = THREE.DoubleSide
        loose = 0.55
        flutter = 0.045
      }
      else if (spirit && (name.includes('coat') || name.includes('gown') || name.includes('dress') || is('Lace'))) {
        // coat tails, the widow's skirts, the child's hem: all of it hangs and trails
        m.side = THREE.DoubleSide
        if (is('Lace')) {
          m.transparent = false
          m.alphaTest = 0.45
        }
        if (!/collar|cuff|hat/.test(o.name)) {
          loose = kind === 'shadow' ? 0.7 : kind === 'girl' ? 0.3 : 0.4
          flutter = kind === 'shadow' ? 0.03 : 0.012
        }
      }
      if (spirit && m.map) {
        m.emissiveMap = m.map
        m.emissive.set(kind === 'widow' ? '#9aa6a0' : '#8fa6b4')
        // the girl glows faintly; the man in black is only ever a silhouette
        m.emissiveIntensity = kind === 'shadow' ? 0.012 : is('Eyes') ? (kind === 'widow' ? 0.5 : 0) : is('Body') ? 0.07 : 0.045
        m.userData.glow = m.emissiveIntensity
        lit.push(m)
      }
      if (g && m.map) {
        // a trace of cold light of her own, so she reads against a black corridor
        m.emissiveMap = m.map
        m.emissive.set('#8fa6b4')
        m.emissiveIntensity = is('Hair') ? 0.02 : is('Eyes') ? 0.55 : 0.07
        m.userData.glow = m.emissiveIntensity
        lit.push(m)
      }
      if (loose || g || spirit) enhance(m, o.geometry, fx, loose, flutter, g || spirit, name.includes('kimono'), is('Hair') && kind !== 'widow')
      if (kind === 'shadow' && is('Body')) {
        // nothing of his neck shows between the collar and the head
        const before = m.onBeforeCompile
        m.onBeforeCompile = (q, gl) => {
          before.call(m, q, gl)
          q.fragmentShader = q.fragmentShader.replace('#include <map_fragment>', 'if (vRest.y > .9) discard;\n#include <map_fragment>')
        }
        m.customProgramCacheKey = () => 'cast-shadow-body'
      }
      if (is('Eyes')) turnEyes(m, o.geometry, gaze)
      if (o.morphTargetDictionary && Object.keys(o.morphTargetDictionary).length) faces.push(o)
    })
    if (g) {
      const mesh = (k: string) => {
        let f: any
        model.traverse((o: any) => o.isMesh && o.material.name.includes('_' + k + '_') && (f = o))
        return f as THREE.SkinnedMesh | undefined
      }
      const hair = mesh('Hair'), eyes = mesh('Eyes')
      if (hair && eyes) partHair(hair.material as THREE.MeshStandardMaterial, hair, eyes)
    }
    const rig = new Rig(model)
    const shape = (key: Shape, k: number) => {
      for (const f of faces) {
        const i = f.morphTargetDictionary![key]
        if (i !== undefined) f.morphTargetInfluences![i] = k
      }
    }
    loadMotion()
    return { model, rig, fx, face: new Face(shape, gaze), lit, mixer: new Mixer(rig) }
  }, [scene])
}

/** velocity in character space, measured from how far the body really moved (so walking into a wall does not moonwalk) */
export class Motion {
  last = v(1e9)
  pos = v()
  q = new THREE.Quaternion()
  vel = v()
  sway = v()
  swayV = v()
  prev = v()
  update(o: THREE.Object3D, dt: number, gain = 1) {
    o.getWorldPosition(this.pos)
    o.getWorldQuaternion(this.q).invert()
    const d = v().subVectors(this.pos, this.last)
    if (d.length() > 0.6 || dt <= 0) d.set(0, 0, 0)
    this.last.copy(this.pos)
    d.divideScalar(Math.max(dt, 1e-3)).applyQuaternion(this.q)
    this.vel.lerp(d, 1 - Math.exp(-14 * dt))
    // spring for hair and cloth: pushed by drag and by changes of speed
    const acc = v().subVectors(this.vel, this.prev).divideScalar(Math.max(dt, 1e-3))
    this.prev.copy(this.vel)
    const target = v().addScaledVector(this.vel, -0.045 * gain).addScaledVector(acc, -0.004 * gain).clampLength(0, 0.4)
    this.swayV.addScaledVector(v().subVectors(target, this.sway), 60 * dt).multiplyScalar(Math.exp(-7 * dt))
    this.sway.addScaledVector(this.swayV, dt).clampLength(0, 0.45)
    this.sway.y = Math.abs(this.sway.y)
  }
}

/** upright kneel; k = 0 standing, 1 on both knees */
export function kneel(p: Pose, rig: Rig, k: number, oneKnee = 0) {
  const thigh = rig.b.LeftLeg.local.length()
  p.hipsY = THREE.MathUtils.lerp(p.hipsY, thigh + 0.075 - rig.b.LeftUpLeg.restP.y, k)
  for (const s of SIDES) {
    const F = p.foot[s]
    const up = s === 'Left' ? oneKnee : 0
    const sg = s === 'Left' ? 1 : -1
    F.p.lerp(v(sg * 0.13, THREE.MathUtils.lerp(0.1, rig.ankle, up), THREE.MathUtils.lerp(-rig.b.LeftFoot.local.length() * 0.97, 0.32, up)), k)
    F.pitch = THREE.MathUtils.lerp(F.pitch, THREE.MathUtils.lerp(1.35, 0, up), k)
  }
}
export function reach(p: Pose, s: 'Left' | 'Right', x: number, y: number, z: number, w: number, pole = v(s === 'Left' ? 0.7 : -0.7, -0.6, -0.5)) {
  p.hand[s].p.set(x, y, z)
  p.hand[s].pole.copy(pole)
  p.hand[s].w = w
}

/** the point is where the palms meet; the wrist stops short of it */
function clasp(h: THREE.Vector3, shoulder: number) {
  const d = v(h.x - shoulder, h.y - 1.36, h.z).normalize()
  h.addScaledVector(d, -0.07)
  // each hand closes round the other: they overlap rather than touch side by side
  h.x -= Math.sign(shoulder) * -0.022
}

/** arms around each other, heads side by side; `side` keeps their heads on opposite shoulders */
export function embrace(p: Pose, at: number, t: number, side: 1 | -1) {
  const k = smooth(at / 0.75), sob = Math.sin(t * 6.5 + side) * 0.012 * (1 - smooth((at - 1.5) / 2))
  p.spine[0] += (0.1 + sob) * k
  p.head[0] += 0.12 * k
  p.head[1] += -side * 0.28 * k
  p.head[2] += side * 0.26 * k
  p.shrug += (0.1 + sob * 3) * k
  // one arm over the shoulder, the other round the ribs
  reach(p, 'Left', -0.04, side > 0 ? 1.34 : 1.14, 0.47, k, v(1, -0.25, 0.1))
  reach(p, 'Right', 0.04, side > 0 ? 1.12 : 1.32, 0.47, k, v(-1, -0.25, 0.1))
  p.curl.Left = p.curl.Right = 0.25
}

/** breathing, weight shift, small restlessness */
export function idle(p: Pose, t: number, calm: number, fear: number) {
  const br = Math.sin(t * THREE.MathUtils.lerp(1.5, 3.4, fear))
  p.spine[0] += br * 0.012 + 0.03
  p.shrug += br * 0.02 + fear * 0.09
  p.hipsY += (br * 0.002 - 0.012) * calm
  p.hipsX += Math.sin(t * 0.37) * 0.022 * calm
  p.hips[2] += Math.sin(t * 0.37) * 0.025 * calm
  p.spine[2] -= Math.sin(t * 0.37) * 0.03 * calm
  for (const s of SIDES) {
    p.swing[s][0] += 0.05 + Math.sin(t * 0.9 + (s === 'Left' ? 0 : 2)) * 0.015
    p.swing[s][2] += 0.12
  }
}

export class Clock {
  a = 'none'
  t = 0
  step(a: string, dt: number) {
    if (a !== this.a) {
      this.a = a
      this.t = 0
    }
    return (this.t += dt)
  }
}

/** glide between action poses without snapping */
export function easePose(cur: Pose, next: Pose, dt: number, k = 14) {
  const e = 1 - Math.exp(-k * dt)
  const L = (a: number, b: number) => a + (b - a) * e
  cur.hipsY = L(cur.hipsY, next.hipsY)
  cur.hipsX = L(cur.hipsX, next.hipsX)
  cur.hipsZ = L(cur.hipsZ, next.hipsZ)
  cur.shrug = L(cur.shrug, next.shrug)
  for (let i = 0; i < 3; i++) {
    cur.hips[i] = L(cur.hips[i], next.hips[i])
    cur.spine[i] = L(cur.spine[i], next.spine[i])
    cur.head[i] = L(cur.head[i], next.head[i])
  }
  for (const s of SIDES) {
    // planted feet follow exactly, otherwise smoothing itself would make them slide
    cur.foot[s].p.lerp(next.foot[s].p, 1 - Math.exp(-38 * dt))
    cur.foot[s].pitch = L(cur.foot[s].pitch, next.foot[s].pitch)
    cur.foot[s].yaw = L(cur.foot[s].yaw, next.foot[s].yaw)
    if (cur.hand[s].w < 0.02) cur.hand[s].p.copy(next.hand[s].p)
    else if (next.hand[s].w > 0) cur.hand[s].p.lerp(next.hand[s].p, e)
    if (next.hand[s].w > 0) cur.hand[s].pole.copy(next.hand[s].pole)
    cur.hand[s].w = L(cur.hand[s].w, next.hand[s].w)
    for (let i = 0; i < 3; i++) cur.swing[s][i] = L(cur.swing[s][i], next.swing[s][i])
    cur.curl[s] = L(cur.curl[s], next.curl[s])
    cur.thumb[s] = L(cur.thumb[s], next.thumb[s])
  }
}

const tmpHand = v()
const Z = new THREE.Vector3(0, 0, 1)

/** idle / walk / run from motion capture, played at exactly the speed the body covers ground */
export function locomotion(mixer: Mixer, rig: Rig, dt: number, speed: number, k: number, idleClip = 's_idle') {
  const W = 'f_walking', R = 'f_running'
  if (!hasClip(W)) return
  const vw = clipSpeed(W, rig.hipY), vr = clipSpeed(R, rig.hipY)
  const move = clamp((speed - 0.1) / 0.6, 0, 1), run = smooth((speed - vw * 1.35) / (vr * 0.95 - vw * 1.35))
  // while two gaits are mixed, the stride is the mix of both strides, so both advance at one shared pace
  const cad = 1 / (((1 - run) * vw * 0.967 + run * vr * 0.7) / Math.max(speed, 0.001))
  const step = ((1 - run) * vw * 0.967 + run * vr * 0.7) / 2
  mixer.update(dt, {
    [idleClip]: [(1 - move) * k, 1],
    ...(move > 0 ? { [W]: [move * (1 - run) * k, cad * 0.967], [R]: [move * run * k, cad * 0.7] } : {}),
  }, 11, [W, R])
  return step
}

// ---------- the visitor ----------
/** a black aluminium torch: turned body, ribbed grip, flared head; beam along +z, grip at the origin */
function torchModel() {
  const prof: [number, number][] = [[0, -0.105], [0.0135, -0.105], [0.0155, -0.1], [0.0155, -0.088], [0.0142, -0.086]]
  for (let i = 0; i < 9; i++) prof.push([0.0142, -0.082 + i * 0.013], [0.0153, -0.08 + i * 0.013], [0.0153, -0.074 + i * 0.013], [0.0142, -0.072 + i * 0.013])
  prof.push([0.0148, 0.046], [0.0155, 0.056], [0.024, 0.078], [0.0255, 0.082], [0.0255, 0.092], [0.0242, 0.094], [0.0255, 0.096], [0.0255, 0.113], [0.0225, 0.115], [0.0205, 0.108])
  const geo = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 28)
  geo.rotateX(Math.PI / 2)
  const metal = new THREE.MeshStandardMaterial({ color: '#1b1c1f', metalness: 0.75, roughness: 0.38, side: THREE.DoubleSide })
  const g = new THREE.Group()
  const m = new THREE.Mesh(geo, metal)
  m.castShadow = false // it carries the light; its own shadow would swallow the beam
  const button = new THREE.Mesh(new THREE.CapsuleGeometry(0.0045, 0.008, 4, 10), new THREE.MeshStandardMaterial({ color: '#5a1210', roughness: 0.6 }))
  button.rotation.x = Math.PI / 2
  button.position.set(0, 0.0165, 0.052)
  g.add(m, button)
  return g
}

export const PLAYER_GLB = '/models/player.glb'
export function PlayerCharacter() {
  const { model, rig, fx, face, mixer } = useCharacter(PLAYER_GLB, 'player')
  const root = useRef<THREE.Group>(null!)
  const torch = useRef<THREE.Group>(null!)
  const muzzle = useRef<THREE.Object3D>(null!)
  const lens = useMemo(() => new THREE.MeshBasicMaterial({ color: '#fff3cf', toneMapped: false }), [])
  const body = useMemo(torchModel, [])
  const S = useRef({ motion: new Motion(), gait: new Gait(), clock: new Clock(), pose: new Pose(), look: 0, lookTo: 0, lookT: 0, grip: 0, yaw: 0, pitch: 0, link: 0 }).current
  useEffect(() => {
    avatarRefs.hand = muzzle.current
    return () => {
      avatarRefs.hand = null
    }
  }, [])
  useFrame((st, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05), t = st.clock.elapsedTime
    const p = new Pose()
    const a = rt.action
    const flash = useGame.getState().flashlight && a !== 'relief' && a !== 'calm'
    const at = S.clock.step(a, dt)
    S.motion.update(root.current, dt)
    const speed = S.gait.update(p, rig, dt, S.motion.vel.x, S.motion.vel.z)
    rt.stride = Gait.stride(speed, S.gait.r, rig.legLen) / 2
    const still = 1 - S.gait.w
    idle(p, t, still, rt.fear)

    // where she looks: with the camera, plus small nervous glances when standing
    const rel = wrap(rt.camYaw - rt.playerYaw)
    const facing = Math.abs(rel) < 2.1 ? 1 : 0
    S.yaw = damp(S.yaw, clamp(rel, -1.25, 1.25) * facing, 9, dt)
    S.pitch = damp(S.pitch, clamp(rt.camPitch + 0.12, -0.7, 0.6), 9, dt)
    if ((S.lookT -= dt) < 0) {
      S.lookT = 1.6 + Math.random() * 3
      S.lookTo = (Math.random() - 0.5) * 0.8
    }
    S.look = damp(S.look, S.lookTo * still, 2.5, dt)
    p.spine[1] += S.yaw * 0.4
    p.head[1] += S.yaw * 0.4 + S.look
    p.head[0] += -S.pitch * 0.45
    const run = S.gait.r

    // running from her: deeper lean and a glance over the shoulder
    if (a === 'none' && run > 0.5 && rt.fear > 0.45) {
      p.spine[0] += 0.08
      const gl = smooth((Math.sin(t * 1.4) - 0.7) * 5)
      p.head[1] += 0.9 * gl
      p.spine[1] += 0.3 * gl
    }

    p.lookSpine = [S.pitch * -0.12 + (rt.fear > 0.45 ? 0.05 * run : 0), S.yaw * 0.4, 0]
    p.lookHead = [-S.pitch * 0.45, S.yaw * 0.4 + S.look, 0]
    let grip = flash ? 1 : 0
    if (flash) {
      const bob = Math.sin(S.gait.phase * Math.PI * 4) * 0.018 * S.gait.w
      const yaw = S.yaw
      reach(p, 'Right', -0.2 + Math.sin(yaw) * 0.2, 0.985 + S.pitch * 0.28 + bob + run * 0.06, 0.3 + Math.cos(yaw) * 0.04 - run * 0.04, 0.96, v(-0.55, -0.7, -0.8))
      p.hand.Right.p.y += Math.sin(t * 1.3) * 0.004
    }

    if (a === 'door') {
      const k = Math.sin(clamp(at / 0.9, 0, 1) * Math.PI)
      reach(p, 'Left', 0.1, 1.05, 0.5, k, v(0.8, -0.7, -0.2))
      p.spine[0] += 0.1 * k
      p.spine[1] -= 0.25 * k
      p.curl.Left = 0.2 + 0.6 * k
    } else if (a === 'fear') {
      const k = smooth(at / 0.25), sh = Math.sin(t * 31) * 0.006
      reach(p, 'Left', 0.1 + sh, 1.42, 0.27, k, v(0.9, -0.7, 0))
      if (!flash) reach(p, 'Right', -0.1 - sh, 1.4, 0.27, k, v(-0.9, -0.7, 0))
      p.hipsY -= 0.12 * k
      p.hipsZ -= 0.06 * k
      p.spine[0] += -0.12 * k
      p.head[0] += 0.18 * k
      p.shrug += 0.2 * k
      p.curl.Left = 0.25
    } else if (a === 'cower') {
      // bats: she drops into a crouch and folds both arms over her head
      const k = smooth(at / 0.22), sh = Math.sin(t * 27) * 0.008, flinch = Math.max(0, Math.sin(at * 7.5)) ** 6 * 0.05
      p.hipsY -= (0.4 + flinch) * k
      p.hipsZ -= 0.1 * k
      p.foot.Left.p.z += 0.16 * k
      p.foot.Right.p.z -= 0.12 * k
      p.foot.Right.pitch += 0.5 * k
      p.hips[0] += 0.3 * k
      p.spine[0] += 0.62 * k
      p.spine[1] += Math.sin(t * 2.3) * 0.08 * k
      p.head[0] += (0.35 + flinch * 3) * k
      p.shrug += 0.32 * k
      reach(p, 'Left', 0.07 + sh, 0.99 - flinch, 0.2, k, v(1, -0.1, 0.7))
      reach(p, 'Right', -0.07 - sh, 1.02 - flinch, 0.23, k, v(-1, -0.1, 0.7))
      p.curl.Left = p.curl.Right = 0.3
    } else if (a === 'startle') {
      // a jolt backwards, one hand flying to her chest, then she holds her breath
      const k = smooth(at / 0.12), ease = 1 - 0.45 * smooth((at - 0.35) / 0.8), sh = Math.sin(t * 34) * 0.004
      p.hipsZ -= 0.1 * k * ease
      p.hipsY -= 0.07 * k * ease
      p.spine[0] -= 0.16 * k * ease
      p.head[0] += 0.12 * k
      p.shrug += 0.3 * k * ease
      p.foot.Right.p.z -= 0.18 * k * ease
      reach(p, 'Left', 0.03 + sh, 1.24, 0.17, 0.95 * k, v(0.9, -0.7, 0))
      p.curl.Left = 0.3
    } else if (a === 'relief') {
      // hands on her knees, catching her breath; then she straightens up
      const k = smooth(at / 0.7) * (1 - smooth((at - 3.4) / 1.3)), br = Math.sin(at * 4.2) * 0.03
      p.hipsY -= 0.1 * k
      p.hipsZ -= 0.12 * k
      p.hips[0] += 0.35 * k
      p.spine[0] += (0.5 + br) * k
      p.head[0] -= 0.2 * k
      p.shrug += br * 2 * k
      if (rt.link.k < 0.5) reach(p, 'Left', 0.16, 0.56, 0.2, k, v(0.9, 0.1, -0.7))
      reach(p, 'Right', -0.16, 0.56, 0.2, k, v(-0.9, 0.1, -0.7))
      p.head[1] += (rt.link.k < 0.5 ? 0.55 * smooth((at - 3.8) / 1) : 0.6 * smooth((at - 1.6) / 0.8))
    } else if (a === 'hug') {
      embrace(p, at, t, 1)
    } else if (a === 'lookback') {
      const k = smooth(at / 0.35)
      p.spine[1] += 0.65 * k
      p.head[1] += 0.95 * k
      p.hips[1] += 0.2 * k
    } else if (a === 'listen') {
      const k = smooth(at / 0.35), sw = Math.sin(at * 2.2)
      p.hipsY -= 0.07 * k
      p.spine[0] += 0.12 * k
      p.spine[1] += sw * 0.3 * k
      p.head[1] += sw * 0.6 * k
      reach(p, 'Left', 0.15, 1.13, 0.27, 0.8 * k)
      p.hand.Right.p.x += sw * 0.09 * k
    } else if (a === 'wake') {
      const k = 1 - smooth((at - 0.4) / 2.4)
      kneel(p, rig, k, smooth((at - 0.5) / 0.9))
      p.spine[0] += 0.45 * k
      p.head[0] += 0.35 * k
      if (!flash) reach(p, 'Right', -0.24, 0.45, 0.32, k)
      if (at > 2.4) p.head[1] += Math.sin(at * 1.4) * 0.5
    } else if (a === 'pickup') {
      const k = Math.sin(clamp(at / 1.2, 0, 1) * Math.PI)
      p.hipsY -= 0.34 * k
      p.spine[0] += 0.75 * k
      reach(p, 'Left', 0.12, 0.35, 0.42, k)
    }
    if (flash && a !== 'cower') p.hand.Right.p.y += p.hipsY * 0.9
    // hand in hand with Richa: both arms are solved to the same point between them
    S.link = damp(S.link, a === 'none' || a === 'lookback' || (rt.cine && a !== 'hug') ? rt.link.k : 0, 9, dt)
    if (S.link > 0.02) {
      const h = root.current.worldToLocal(tmpHand.copy(rt.link.at))
      clasp(h, 0.17)
      reach(p, 'Left', h.x, h.y, h.z, S.link, v(0.7, -0.5, -0.8))
      p.curl.Left = 0.95
      p.thumb.Left = 1.15
      p.spine[1] += 0.06 * S.link
    }
    easePose(S.pose, p, dt)
    S.grip = damp(S.grip, grip, 10, dt)
    // torch aims where the beam goes
    const dir = v(Math.sin(S.yaw) * Math.cos(S.pitch), Math.sin(S.pitch) - 0.06, Math.cos(S.yaw) * Math.cos(S.pitch)).normalize()
    const free = a === 'none' || a === 'door' || a === 'lookback' || (a === 'listen' && S.gait.w > 0.5)
    if (a === 'lookback') p.lookHead[1] += 0.9 * smooth(at / 0.35)
    if (a === 'lookback') p.lookSpine[1] += 0.6 * smooth(at / 0.35)
    for (let i = 0; i < 3; i++) {
      S.pose.lookHead[i] = damp(S.pose.lookHead[i], p.lookHead[i], 10, dt)
      S.pose.lookSpine[i] = damp(S.pose.lookSpine[i], p.lookSpine[i], 10, dt)
    }
    rt.stride = locomotion(mixer, rig, dt, speed, free ? 1 : 0) ?? rt.stride
    rig.solve(S.pose, S.grip, dir, mixer.take)
    torch.current.visible = S.grip > 0.5
    torch.current.position.copy(rig.palm)
    torch.current.quaternion.setFromUnitVectors(Z, dir)
    fx.sway.copy(S.motion.sway)
    fx.time.value = t
    // ----- her face -----
    const F = clamp(Math.max(rt.fear, rt.dread * 0.7) * 1.15, 0, 1), M = rt.mood
    const shock = a === 'fear' || a === 'cower' ? 1 : a === 'startle' ? 0.9 : a === 'lookback' ? 0.35 : 0
    const pant = clamp(run * (0.35 + F * 0.65) + M.pant, 0, 1) * (0.5 + 0.5 * Math.sin(t * (run > 0.5 ? 8.5 : 5.2)))
    const calm = Math.max(M.smile, 0)
    face.update(dt, {
      blink: Math.max(face.blink(dt, 1 - F * 0.4) * (1 - shock), a === 'cower' ? 1 : 0, M.shut),
      fear: Math.max(F * (0.9 + 0.1 * Math.sin(t * 19)), shock) * (1 - calm),
      scream: Math.max(shock * (a === 'startle' ? 0.3 : 0.6), M.scream),
      sad: Math.max(F * 0.3, M.tears) * (1 - shock),
      smile: calm,
      jaw: pant * 0.55 * (1 - shock),
    }, { onset: shock ? 24 : 7, ease: 2.6, nerves: clamp(F * 0.9 + (a === 'lookback' ? 0.2 : 0), 0.12, 1) * (1 - calm), look: rt.cine ? [M.look, 0] : [S.look * 0.5, 0] })
  })
  return (
    <group ref={root} rotation={[0, Math.PI, 0]}>
      <primitive object={model} />
      <group ref={torch}>
        <primitive object={body} />
        <mesh material={lens} position={[0, 0, 0.109]}>
          <circleGeometry args={[0.0205, 24]} />
        </mesh>
        <object3D ref={muzzle} position={[0, 0, 0.15]} />
      </group>
    </group>
  )
}

// ---------- Richa ----------
export const RICHA_GLB = '/models/richa_base.glb'
export const richaWrists = { Left: v(), Right: v() }
export function RichaCharacter() {
  const { model, rig, fx, face, mixer } = useCharacter(RICHA_GLB, 'richa')
  const root = useRef<THREE.Group>(null!)
  const S = useRef({ motion: new Motion(), gait: new Gait(), clock: new Clock(), pose: new Pose(), yaw: 0, link: 0 }).current
  useFrame((st, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05), t = st.clock.elapsedTime
    const R = rt.richa, a = R.action
    const p = new Pose()
    const at = S.clock.step(a, dt)
    S.motion.update(root.current, dt)
    const speed = S.gait.update(p, rig, dt, S.motion.vel.x, S.motion.vel.z, { limp: 0.5 })
    idle(p, t, 1 - S.gait.w, R.fear)
    // she keeps her eyes on whoever came for her
    const dx = rt.player.x - R.pos.x, dz = rt.player.z - R.pos.z, d = Math.hypot(dx, dz)
    const rel = d < 9 ? wrap(Math.atan2(dx, dz) - R.yaw) : 0
    S.yaw = damp(S.yaw, Math.abs(rel) < 2 ? clamp(rel, -1, 1) : 0, 4, dt)
    p.head[1] += S.yaw * 0.7
    let scream = 0
    if (a === 'chained') {
      const tug = Math.max(0, Math.sin(t * 0.9)) ** 6
      const sob = Math.sin(t * 5.3) * 0.012 * (1 - tug)
      kneel(p, rig, 1)
      p.spine[0] += 0.1 + tug * 0.14 + sob
      p.spine[1] += Math.sin(t * 1.3) * 0.07 + Math.sin(t * 17) * 0.03 * tug
      p.head[0] += (d < 6 ? 0.02 : 0.32) - tug * 0.2 + sob * 2
      for (const s of SIDES) {
        const sg = s === 'Left' ? 1 : -1
        reach(p, s, sg * (0.4 - tug * 0.05) + Math.sin(t * 19 + sg) * 0.008 * tug, 1.21 - tug * 0.07, 0.04 + tug * 0.08, 1, v(sg * 0.8, -0.9, -0.3))
        p.curl[s] = 0.55 + tug * 0.7
      }
      p.shrug += 0.22
      scream = tug * 0.45
    } else if (a === 'wake') {
      const k = 1 - smooth((at - 0.5) / 2)
      kneel(p, rig, k, smooth((at - 0.4) / 0.9))
      p.spine[0] += 0.5 * k
      reach(p, 'Left', 0.16, 0.62, 0.3, k)
      reach(p, 'Right', -0.2, 0.35, 0.28, k)
    } else if (a === 'grabbed') {
      const sh = Math.sin(t * 19) * 0.02
      p.hips[0] -= 0.2
      p.spine[0] -= 0.22
      p.hipsY -= 0.12
      p.hipsZ -= 0.12
      p.foot.Left.p.z += 0.2 + Math.sin(t * 6) * 0.05
      p.foot.Right.p.z += 0.08 + Math.cos(t * 6) * 0.05
      reach(p, 'Left', 0.16 + sh, 1.28, 0.42, 1, v(0.9, -0.6, 0))
      reach(p, 'Right', -0.15 - sh, 1.22, 0.42, 1, v(-0.9, -0.6, 0))
      p.curl.Left = p.curl.Right = 0.12
      p.head[1] += Math.sin(t * 7) * 0.18
      scream = 0.75 + Math.sin(t * 9) * 0.2
    } else if (a === 'relief') {
      // bent over a little, one hand on her heart, then she turns to the one who came for her
      const k = smooth(at / 0.6) * (1 - 0.6 * smooth((at - 3.2) / 1.4)), br = Math.sin(at * 4.6 + 1) * 0.03
      p.spine[0] += (0.36 + br) * k
      p.head[0] += 0.1 * k - 0.1 * smooth((at - 3.2) / 1)
      p.hipsY -= 0.05 * k
      p.shrug += br * 2
      reach(p, 'Left', 0.0, 1.2 - 0.06 * k, 0.17, 0.95, v(0.9, -0.7, 0))
      p.curl.Left = 0.25
      if (rt.link.k > 0.5) p.head[1] -= 0.6 * smooth((at - 1.9) / 0.8)
    } else if (a === 'hug') {
      embrace(p, at, t, -1)
    } else if (a === 'fear' || (S.gait.w < 0.3 && R.fear > 0.8 && S.link < 0.4)) {
      reach(p, 'Left', 0.06, 1.12, 0.2, 0.9)
      reach(p, 'Right', -0.06, 1.17, 0.19, 0.9)
      p.spine[0] += 0.1
      p.shrug += 0.15
      p.curl.Left = p.curl.Right = 1
    }
    S.link = damp(S.link, a === 'none' || (rt.cine && a !== 'hug') ? rt.link.k : 0, 9, dt)
    if (S.link > 0.02) {
      const h = root.current.worldToLocal(tmpHand.copy(rt.link.at))
      clasp(h, -0.17)
      reach(p, 'Right', h.x, h.y, h.z, S.link, v(-0.7, -0.5, -0.8))
      p.curl.Right = 0.95
      p.thumb.Right = 1.15
    }
    easePose(S.pose, p, dt)
    S.pose.lookHead = [0.02, S.yaw * 0.7, 0]
    locomotion(mixer, rig, dt, speed, a === 'none' ? 1 : 0, 'f_idle')
    rig.solve(S.pose, 0, undefined, mixer.take)
    for (const s of SIDES) root.current.localToWorld(richaWrists[s].copy(rig.b[N[s].Hand].p))
    fx.sway.copy(S.motion.sway)
    fx.time.value = t
    // ----- her face -----
    const F = clamp(R.fear, 0, 1), M = rt.mood, crying = a === 'chained' ? 0.75 : 0, run = clamp((speed - 1.8) / 1.6, 0, 1)
    scream = Math.max(scream, M.scream * 0.8)
    const calm = M.smile, breath = 0.5 + 0.5 * Math.sin(t * (run > 0.5 ? 8.9 : 4.8) + 1.4)
    face.update(dt, {
      blink: Math.max(face.blink(dt, a === 'chained' ? 0.7 : 1) * (1 - scream), M.shut),
      fear: F * (a === 'chained' && d > 6 ? 0.4 : 1) * (0.9 + 0.1 * Math.sin(t * 21)) * (1 - calm),
      sad: Math.max(crying, F * 0.35, M.tears * 1.1) * (1 - scream * 0.6),
      scream,
      smile: calm,
      jaw: Math.max(clamp(run * (0.35 + F * 0.6) + M.pant, 0, 1) * breath * 0.55, crying * 0.16 * (0.5 + 0.5 * Math.sin(t * 5.3))),
    }, { onset: scream > 0.4 ? 18 : 7, ease: 2.6, nerves: clamp(F * 0.8, 0.1, 1) * (1 - calm), look: rt.cine ? [-M.look, 0] : [(Math.abs(rel) < 2 ? clamp(rel, -1.3, 1.3) : 0) * 0.3, 0.02] })
  })
  return (
    <group ref={root} rotation={[0, Math.PI, 0]}>
      <primitive object={model} />
    </group>
  )
}

// ---------- the ghost ----------
export const GHOST_MODEL = '/models/ghost.glb'
export function GhostCharacter({ groupRef }: { groupRef: React.MutableRefObject<THREE.Group> }) {
  const { model, rig, fx, face, lit, mixer } = useCharacter(GHOST_MODEL, 'ghost')
  const root = useRef<THREE.Group>(null!)
  const S = useRef({ motion: new Motion(), gait: new Gait(), clock: new Clock(), pose: new Pose(), tilt: 0.3, tiltTo: 0.3, hold: 1, jerk: 0, crawl: false, spasm: new Spasm(), mask: 'smile' as Shape, seen: 0, yaw: 0, pitch: 0, hover: 0, glow: 0 }).current
  useFrame((st, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05), t = st.clock.elapsedTime
    const gh = rt.ghost
    fx.fade.value = gh.opacity
    model.visible = gh.opacity > 0.02
    const was = S.clock.a
    const at = S.clock.step(gh.scare ? 'scare' : gh.state, dt)
    if (S.clock.a !== was) {
      // no telling which face she will be wearing
      S.mask = (['smile', 'rage', 'sad', 'jaw'] as Shape[])[Math.floor(Math.random() * 4)]
      S.seen = 0
    }
    if (S.clock.a !== was) S.crawl = gh.state === 'stalking' ? Math.random() < 0.6 : gh.state === 'chasing' ? Math.random() < 0.35 : false
    if (!model.visible) {
      S.motion.last.set(1e9, 0, 0)
      return
    }
    const p = new Pose()
    S.motion.update(root.current, dt, 1.4)
    const state = S.clock.a
    const chase = state === 'chasing', fly = state === 'flying'
    const grounded = chase || state === 'stalking' || state === 'holding'
    S.gait.update(p, rig, dt, grounded ? S.motion.vel.x : 0, grounded ? S.motion.vel.z : 0, { limp: 1 })

    // her head: long motionless holds, then a snap to a new wrong angle
    if ((S.hold -= dt) < 0) {
      S.hold = chase ? 0.15 + Math.random() * 0.5 : 1.4 + Math.random() * 3.2
      S.tiltTo = (Math.random() < 0.5 ? -1 : 1) * (0.2 + Math.random() * 0.55)
      S.jerk = 1
    }
    S.jerk = Math.max(0, S.jerk - dt * 3)
    S.tilt = damp(S.tilt, S.tiltTo, 22, dt)
    // and it always follows you
    const dx = rt.camPos.x - S.motion.pos.x, dz = rt.camPos.z - S.motion.pos.z
    const here = v(0, 0, 1).applyQuaternion(S.motion.q.clone().invert())
    const rel = wrap(Math.atan2(dx, dz) - Math.atan2(here.x, here.z))
    S.yaw = damp(S.yaw, clamp(rel, -1.35, 1.35), 5, dt)
    p.head[1] += S.yaw * 0.8
    p.spine[1] += S.yaw * 0.2
    p.head[2] += S.tilt
    p.head[0] += 0.24
    p.shrug += 0.05
    p.spine[0] += 0.1 + Math.sin(t * 0.9) * 0.02
    p.spine[2] += S.tilt * 0.12 + S.jerk * Math.sin(t * 47) * 0.05
    for (const s of SIDES) {
      p.swing[s][0] += 0.06
      p.swing[s][1] += 0.05
      p.curl[s] = 0.5 + Math.sin(t * 1.1 + (s === 'Left' ? 0 : 1.7)) * 0.2
    }
    const jolt = S.spasm.step(dt, t, chase ? 1.4 : 3.6)
    if (jolt && !fly) {
      p.head[2] += jolt * 0.55
      p.head[1] += jolt * 0.3
      p.spine[1] += jolt * 0.2
      p.swing.Left[0] += jolt * 0.35
      p.swing.Right[2] += Math.abs(jolt) * 0.3
      p.shrug += Math.abs(jolt) * 0.25
    }
    let scream = 0, hover = 0
    const dangle = (k: number, back: number) => {
      for (const s of SIDES) {
        const sg = s === 'Left' ? 1 : -1
        p.foot[s].p.lerp(v(sg * 0.055, rig.ankle + 0.07 + (sg > 0 ? 0.05 : 0), back + sg * 0.04), k)
        p.foot[s].pitch = THREE.MathUtils.lerp(p.foot[s].pitch, 1.05, k)
      }
    }

    if (state === 'scare') {
      // face to face with the camera, both hands coming for you
      const k = smooth(at / 0.18)
      dangle(1, -0.1)
      p.head[0] = -0.02 + Math.sin(t * 41) * 0.03
      p.head[1] = Math.sin(t * 37) * 0.05
      p.head[2] = S.tilt * 0.5 + Math.sin(t * 53) * 0.05
      p.spine[0] = 0.12 * k
      reach(p, 'Left', 0.3, 1.52, 0.46 * k, 1, v(1, -0.5, 0))
      reach(p, 'Right', -0.3, 1.56, 0.44 * k, 1, v(-1, -0.5, 0))
      p.curl.Left = p.curl.Right = 0.5 + Math.sin(t * 33) * 0.12
      scream = 1
    } else if (fly) {
      dangle(1, -0.42)
      hover = 0
      const near = smooth((4.5 - gh.dist) / 2.5)
      for (const s of SIDES) {
        const sg = s === 'Left' ? 1 : -1
        reach(p, s, sg * THREE.MathUtils.lerp(0.42, 0.2, near), THREE.MathUtils.lerp(1.02, 1.6, near) + Math.sin(t * 2.1 + sg) * 0.06, THREE.MathUtils.lerp(-0.28, 0.55, near), 0.95, v(sg, -0.4, -0.3))
      }
      p.head[0] -= 0.55
      scream = near
    } else if (S.crawl && grounded) {
      // on all fours, joints bent the wrong way, in bursts
      const ph = S.gait.phase * Math.PI * 2
      p.hipsY = -0.46 + Math.sin(ph * 2) * 0.02
      p.hipsZ = -0.25
      p.hips = [1.12, Math.sin(ph) * 0.12, Math.sin(ph) * 0.12]
      p.spine = [0.28, -Math.sin(ph) * 0.2, S.tilt * 0.25]
      p.head = [-1.25, S.yaw * 0.8, S.tilt * 1.3]
      for (const s of SIDES) {
        const sg = s === 'Left' ? 1 : -1
        const c = Math.cos(ph + (sg > 0 ? 0 : Math.PI)), lift = Math.max(0, Math.sin(ph + (sg > 0 ? 0 : Math.PI)))
        reach(p, s, sg * 0.27, 0.07 + lift * 0.14, 0.5 + c * 0.2, 1, v(sg * 1.2, 0.9, -0.5))
        p.curl[s] = 0.15
        p.foot[s].p.set(sg * 0.3, rig.ankle + 0.05 + Math.max(0, -Math.sin(ph + (sg > 0 ? 0 : Math.PI))) * 0.1, -0.5 - c * 0.16)
        p.foot[s].pitch = 0.9
        p.foot[s].yaw = sg * 0.7
      }
      scream = chase ? 0.8 : 0
    } else if (chase) {
      const sh = Math.sin(t * 23) * 0.02
      p.spine[0] += 0.24
      p.head[0] -= 0.3
      reach(p, 'Left', 0.2 + sh, 1.5 + Math.sin(t * 7) * 0.05, 0.52, 0.95, v(0.9, -0.5, 0))
      reach(p, 'Right', -0.24 - sh, 1.4 + Math.cos(t * 6) * 0.05, 0.48, 0.95, v(-0.9, -0.5, 0))
      p.curl.Left = p.curl.Right = 0.45
      scream = 0.75 + Math.sin(t * 13) * 0.25
    } else if (state === 'holding') {
      const sh = Math.sin(t * 15) * 0.015
      reach(p, 'Left', 0.2 + sh, 1.36, 0.46, 1, v(0.9, -0.5, 0))
      reach(p, 'Right', -0.2 + sh, 1.3, 0.46, 1, v(-0.9, -0.5, 0))
      p.curl.Left = p.curl.Right = 0.9
      p.head[0] += 0.12
      p.spine[0] += 0.14
      scream = 0.4 + Math.sin(t * 3) * 0.4
    } else {
      // standing silently, toes not quite touching the floor
      dangle(1, 0)
      hover = 0.07 + Math.sin(t * 1.2) * 0.02
      if (state === 'appearing') {
        const k = smooth(at / 1.6)
        reach(p, 'Right', -0.22, 1.32, 0.5, k * 0.95, v(-0.8, -0.6, 0))
        p.curl.Right = 0.3
        scream = smooth((3.2 - gh.dist) / 1.5)
      }
    }
    // captured movement for everything she does on the ground: a lurching walk, a broken run, a crawl
    const wants: Record<string, [number, number, boolean?]> = {}
    if ((chase || state === 'stalking') && hasClip('z_zombie_run')) {
      const sp = Math.hypot(S.motion.vel.x, S.motion.vel.z)
      const clip = S.crawl ? 'z_running_crawl' : sp > 1.6 ? 'z_zombie_run' : 'z_zombie_walk'
      wants[clip] = [1, sp < 0.12 ? 0.04 : clamp(sp / clipSpeed(clip, rig.hipY), 0.25, 2.4)]
    }
    mixer.update(dt, wants, 8)
    p.lookHead = [S.crawl ? -0.35 : 0, S.yaw * 0.55, S.tilt * 0.7]
    p.lookSpine = [0, S.yaw * 0.12, S.jerk * Math.sin(t * 47) * 0.05]
    easePose(S.pose, p, dt, gh.scare ? 40 : S.crawl ? 24 : 11)
    S.hover = damp(S.hover, hover, 3, dt)
    root.current.position.y = S.hover
    S.pose.lookHead = p.lookHead
    S.pose.lookSpine = p.lookSpine
    rig.solve(S.pose, 0, undefined, mixer.take)
    fx.sway.copy(S.motion.sway)
    if (fly) fx.sway.z -= 0.16
    fx.time.value = t * (chase || fly ? 3.2 : 1)
    // ----- her face: still for a long moment, and then, slowly, not -----
    S.seen += dt
    const wake = smooth((S.seen - 1.1) / 2.6), rage = gh.scare ? 0.5 : chase || state === 'holding' ? 0.85 : 0
    face.update(dt, {
      scream, rage,
      [S.mask]: Math.max(S.mask === 'rage' ? rage : 0, scream > 0.3 || rage ? 0 : wake * (S.mask === 'jaw' ? 0.75 : 1)),
      fear: jolt ? 0.5 : 0,
    }, { onset: scream > 0.5 ? 20 : 4, ease: 5, nerves: jolt ? 0.9 : 0, look: [clamp(rel, -1.3, 1.3) * 0.25, 0.1] })
    S.glow = damp(S.glow, gh.scare ? 1 : 0, 20, dt)
    for (const m of lit) m.emissiveIntensity = m.userData.glow * (1 + S.glow * 5)
  })
  return (
    <group ref={groupRef}>
      <group ref={root} rotation={[0, Math.PI, 0]}>
        <primitive object={model} />
      </group>
    </group>
  )
}

export function preloadCast() {
  for (const u of [PLAYER_GLB, GHOST_MODEL, RICHA_GLB, '/models/girl.glb', '/models/shadow.glb', '/models/widow.glb']) useGLTF.preload(u)
}
