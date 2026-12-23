// The grounds outside both doors: wet gravel, dead trees, leaning graves, an iron fence and gate, rain and a clouded moon.
// Hidden (and free) until a door to the outside starts to open.
import * as THREE from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Prop } from './Props'
import { pbr } from './pbr'
import { rt } from './runtime'
import { softDot, worldBox } from './textures'
import { useGame } from '../state/store'

const GATE_Z = -12.5
const rnd = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
const hill = (x: number, z: number) => {
  const off = Math.max(0, Math.min(1, (Math.abs(x) - 1.6) / 2)) * Math.max(0, Math.min(1, (-z - 1) / 2))
  return (Math.sin(x * 0.5) * Math.cos(z * 0.37) * 0.14 + Math.sin(x * 1.7 + z) * 0.05 + 0.08) * off - 0.02
}

const sky = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { t: { value: 0 }, flash: { value: 0 } },
  vertexShader: `varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform float t,flash; varying vec3 p;
    float h(vec2 q){ return fract(sin(dot(q,vec2(41.3,289.1)))*43758.5); }
    float n(vec2 q){ vec2 i=floor(q),f=fract(q); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    float f(vec2 q){ float a=0.,w=.5; for(int i=0;i<5;i++){ a+=w*n(q); q=q*2.03+7.; w*=.5; } return a; }
    void main(){ vec3 d=normalize(p); vec3 m=normalize(vec3(.3,.46,-1.)); float c=dot(d,m);
      vec2 q=d.xz/(abs(d.y)+.22)*1.5+vec2(t*.012,0.); float cl=smoothstep(.36,.68,f(q+f(q*1.7)*.6));
      vec3 col=mix(vec3(.012,.018,.032),vec3(.03,.045,.075),smoothstep(-.1,.7,d.y));
      col+=vec3(.42,.52,.7)*(pow(max(c,0.),26.)*.32+pow(max(c,0.),220.)*.6)*(1.-cl*.72);
      float disc=smoothstep(.99885,.9990,c); col=mix(col,vec3(.95,.98,1.05)*(.72+.4*n(d.xy*46.)),disc*(1.-cl*.55));
      col+=cl*vec3(.02,.028,.042)*(.5+pow(max(c,0.),6.)*2.2)+flash*vec3(.5,.6,.8)*(.3+cl);
      col=mix(vec3(.045,.06,.085),col,smoothstep(-.02,.2,d.y));
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
})
const rain = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 1 }, t: sky.uniforms.t, c: { value: new THREE.Vector3() } },
  vertexShader: `uniform float t; uniform vec3 c; attribute float top; varying float a; void main(){ vec3 p=position; float s=9.+fract(p.x*7.3)*3.;
    p.y=mod(p.y-t*s,8.); p.xz=mod(p.xz-c.xz+8.,16.)-8.+c.xz; p.y+=top*.34; p.x+=top*.03; a=(1.-top*.8)*(1.-step(-50.3,p.z)*step(p.z,2.3));
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
  fragmentShader: `uniform float k; varying float a; void main(){ gl_FragColor=vec4(vec3(.5,.62,.8)*.34*a*k,1.); }`,
})

function Rain() {
  const geo = useMemo(() => {
    const N = 1400, p = new Float32Array(N * 6), top = new Float32Array(N * 2)
    for (let i = 0; i < N; i++) {
      const x = Math.random() * 16, y = Math.random() * 8, z = Math.random() * 16
      p.set([x, y, z, x, y, z], i * 6)
      top[i * 2 + 1] = 1
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    g.setAttribute('top', new THREE.BufferAttribute(top, 1))
    return g
  }, [])
  return <lineSegments geometry={geo} material={rain} frustumCulled={false} />
}

function Trees() {
  const a = useGLTF('/models/props/dead_tree_0.glb'), b = useGLTF('/models/props/dead_tree_1.glb')
  const meshes = useMemo(() => {
    const spots: [number, number, number, number][][] = [
      [[-5.4, -6, 0.92, 0.4], [8.6, -9.5, 1.1, 2.1], [-11, -14, 1.25, 4], [4.2, -19, 1.2, 1], [-3.6, -24, 1.4, 5.2], [13, -21, 1.5, 0]],
      [[5.3, -5.2, 0.85, 2], [-8.4, -9.8, 1.1, 1.2], [11.6, -15, 1.3, 3.4], [-6.2, -18, 1.2, 0.2], [7.4, -25, 1.5, 2.8], [-14, -22, 1.5, 4.4]],
    ]
    const bark = pbr('concrete_wall_006', { color: '#5d5650', normal: 1.4 })
    return [a, b].map((g, k) => {
      let src: THREE.Mesh | null = null
      g.scene.updateMatrixWorld(true)
      g.scene.traverse((o: any) => o.isMesh && (src = o))
      const m = new THREE.InstancedMesh(src!.geometry, bark, spots[k].length)
      const t = new THREE.Object3D()
      spots[k].forEach(([x, z, s, r], i) => {
        t.position.set(x, hill(x, z) - 0.05, z)
        t.scale.setScalar(s)
        t.rotation.y = r
        t.updateMatrix()
        m.setMatrixAt(i, t.matrix.multiply(src!.matrixWorld))
      })
      m.computeBoundingSphere()
      return m
    })
  }, [a, b])
  return <>{meshes.map((m, i) => <primitive key={i} object={m} />)}</>
}

function useGrounds() {
  return useMemo(() => {
    const r = rnd(77), t = new THREE.Object3D()
    const ground = new THREE.PlaneGeometry(70, 46, 90, 60).rotateX(-Math.PI / 2).translate(0, 0, -23)
    const gp = ground.attributes.position as THREE.BufferAttribute, uv = ground.attributes.uv as THREE.BufferAttribute
    for (let i = 0; i < gp.count; i++) {
      gp.setY(i, hill(gp.getX(i), gp.getZ(i)))
      uv.setXY(i, gp.getX(i) / 2.4, gp.getZ(i) / 2.4)
    }
    ground.computeVertexNormals()
    const N = 1600
    const stones = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#4b4c50', roughness: 0.45 }), N)
    for (let i = 0; i < N; i++) {
      const s = 0.012 + r() * r() * 0.04
      t.position.set((r() + r() - 1) * 1.35, s * 0.25, -0.6 - r() * 22)
      t.rotation.set(r() * 6, r() * 6, r() * 6)
      t.scale.set(s, s * 0.6, s)
      t.updateMatrix()
      stones.setMatrixAt(i, t.matrix)
    }
    const blade = new THREE.BufferGeometry()
    const pos: number[] = []
    for (let k = 0; k < 9; k++) {
      const a = r() * 6.28, l = 0.05 + r() * 0.2, x = (r() - 0.5) * 0.16, z = (r() - 0.5) * 0.16, h = 0.18 + r() * 0.34, w = 0.008
      const dx = Math.cos(a), dz = Math.sin(a)
      pos.push(x - dz * w, 0, z + dx * w, x + dz * w, 0, z - dx * w, x + dx * l, h, z + dz * l)
    }
    blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    blade.computeVertexNormals()
    const G = 1500
    const grass = new THREE.InstancedMesh(blade, new THREE.MeshStandardMaterial({ color: '#4d4a33', roughness: 0.95, side: THREE.DoubleSide }), G)
    for (let i = 0; i < G; i++) {
      const x = (r() < 0.5 ? -1 : 1) * (1.45 + Math.pow(r(), 1.5) * 12), z = -0.7 - r() * 21
      t.position.set(x, hill(x, z) - 0.02, z)
      t.rotation.set(0, r() * 6, 0)
      t.scale.setScalar(0.7 + r() * 0.9)
      t.updateMatrix()
      grass.setMatrixAt(i, t.matrix)
    }
    const bars: THREE.BufferGeometry[] = []
    const bar = new THREE.BoxGeometry(0.022, 1.8, 0.022), spear = new THREE.ConeGeometry(0.035, 0.17, 5)
    for (const s of [-1, 1]) {
      for (let x = 2.35; x < 15; x += 0.2) {
        bars.push(bar.clone().translate(s * x, 0.92, GATE_Z), spear.clone().translate(s * x, 1.9, GATE_Z))
      }
      for (const y of [0.32, 1.55]) bars.push(new THREE.BoxGeometry(12.9, 0.045, 0.03).translate(s * 8.6, y, GATE_Z))
    }
    const fence = mergeGeometries(bars)!
    const graves: THREE.BufferGeometry[] = []
    for (const [x, z, k, a] of [[-3.6, -4.6, 1, 0.1], [-4.9, -7.4, 1.15, -0.12], [3.7, -7.6, 0.95, 0.14], [5.2, -10.2, 1.1, -0.06], [-3.3, -9.6, 0.85, 0.05]]) {
      const sh = new THREE.Shape()
      sh.moveTo(-0.3, 0)
      sh.lineTo(-0.3, 0.72)
      sh.absarc(0, 0.72, 0.3, Math.PI, 0, true)
      sh.lineTo(0.3, 0)
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 14 })
      graves.push(g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, hill(x, z) - 0.05, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(a * 0.8, a * 3, a)), new THREE.Vector3(k, k, k))))
    }
    const pillars: THREE.BufferGeometry[] = []
    for (const x of [-2, 2]) {
      pillars.push(worldBox(0.6, 2.7, 0.6, 1.4).translate(x, 1.35, GATE_Z), worldBox(0.76, 0.14, 0.76, 1.4).translate(x, 2.76, GATE_Z), worldBox(0.72, 0.3, 0.72, 1.4).translate(x, 0.15, GATE_Z), new THREE.SphereGeometry(0.25, 24, 16).translate(x, 3.05, GATE_Z))
    }
    // the outer face of the house around the doorway: weatherboards, corner posts, an eave
    const boards: THREE.BufferGeometry[] = [], trim: THREE.BufferGeometry[] = []
    for (let y = 0.1; y < 5; y += 0.19) {
      for (const [x0, x1] of y < 3.45 ? [[-4.4, -1.22], [1.22, 4.4]] : [[-4.4, 4.4]]) {
        const g = worldBox(x1 - x0, 0.205, 0.03, 1.8)
        g.rotateX(-0.1)
        boards.push(g.translate((x0 + x1) / 2, y, 0.02))
      }
    }
    // the wings of the house, set back on both sides
    for (let y = 0.1; y < 5; y += 0.19) for (const s of [-1, 1]) boards.push(worldBox(5.2, 0.205, 0.03, 1.8).rotateX(-0.1).translate(s * 7, y, 3.86))
    for (const x of [-4.4, 4.4]) trim.push(worldBox(0.22, 5, 0.12).translate(x, 2.5, -0.02))
    for (const x of [-1.24, 1.24]) trim.push(worldBox(0.2, 3.5, 0.14).translate(x, 1.75, -0.03))
    trim.push(worldBox(2.9, 0.24, 0.2).translate(0, 3.56, -0.05), worldBox(3.1, 0.07, 0.3).translate(0, 3.7, -0.08), worldBox(9.4, 0.2, 0.9).translate(0, 5.05, -0.3), worldBox(2.9, 0.1, 0.5).translate(0, 0.0, -0.2))
    return { ground, stones, grass, fence, graves: mergeGeometries(graves)!, pillars: mergeGeometries(pillars)!, boards: mergeGeometries(boards)!, trim: mergeGeometries(trim)! }
  }, [])
}

function Grounds() {
  const g = useGrounds()
  const soil = pbr('concrete_wall_006', { color: '#4a4838', normal: 1.6, roughness: 0.85 })
  const stone = pbr('concrete_wall_006', { color: '#8d8a86', normal: 1.2 })
  const boards = pbr('dark_wooden_planks', { color: '#8c8a90', normal: 0.9 })
  const iron = useMemo(() => new THREE.MeshStandardMaterial({ color: '#1b1c20', roughness: 0.4, metalness: 0.55 }), [])
  const mist = useMemo(() => Array.from({ length: 12 }, (_, i) => ({ x: ((i * 37) % 17) - 8, z: -4 - ((i * 53) % 18), s: 5 + (i % 4) * 1.6 })), [])
  const mistMat = useMemo(() => new THREE.SpriteMaterial({ map: softDot(), color: '#8fa0bb', transparent: true, opacity: 0.075, depthWrite: false, fog: false }), [])
  return (
    <>
      <mesh geometry={g.ground} material={soil} />
      <primitive object={g.stones} />
      <primitive object={g.grass} />
      <mesh geometry={g.fence} material={iron} />
      <mesh geometry={g.graves} material={stone} />
      <mesh geometry={g.pillars} material={stone} />
      <mesh geometry={g.boards} material={boards} />
      <mesh geometry={g.trim} material={boards} />
      {/* the great gate, hanging open */}
      <Prop name="large_iron_gate" pos={[-1.62, 0, GATE_Z + 0.75]} rot={[0, 1.2, 0]} scale={[0.5, 0.9, 0.8]} shadow={false} />
      <Prop name="large_iron_gate" pos={[1.62, 0, GATE_Z + 0.75]} rot={[0, -1.2, 0]} scale={[0.5, 0.9, 0.8]} shadow={false} />
      <Trees />
      {mist.map((m, i) => (
        <sprite key={i} material={mistMat} position={[m.x, 0.7, m.z]} scale={[m.s, 1.9, 1]} />
      ))}
    </>
  )
}

const indoorFog = new THREE.Color('#060506'), nightFog = new THREE.Color('#141d2b')
export function Garden() {
  const root = useRef<THREE.Group>(null!)
  const side = useRef<THREE.Group>(null!)
  const { scene } = useThree()
  const moon = useMemo(() => new THREE.SpotLight('#a8c0e6', 0, 60, 1.05, 0.9, 1), [])
  const night = useRef<THREE.Group>(null!)
  useFrame((s) => {
    sky.uniforms.t.value = s.clock.elapsedTime
    sky.uniforms.flash.value = rt.lightning
    if (!useGame.getState().loaded) return // drawn behind the loading screen, so the door never hitches
    const front = (rt.doorAngle['entrance'] ?? 0) > 0.01, back = (rt.doorAngle['exit'] ?? 0) > 0.01
    const z = rt.player.z
    const on = front || back || z > 2.1 || z < -50.1
    root.current.visible = on
    const f = scene.fog as THREE.FogExp2 | null
    if (on) {
      const south = z > -20 && (front || z > 0)
      side.current.position.z = south ? 2.13 : -50.13
      side.current.rotation.y = south ? Math.PI : 0
      night.current.position.copy(side.current.position)
      night.current.rotation.copy(side.current.rotation)
    }
    const out = on ? THREE.MathUtils.smoothstep(z > -20 ? z - 0.6 : -z - 48.6, 0, 3) : 0
    if (f) {
      f.color.lerpColors(indoorFog, nightFog, out)
      f.density = 0.075 - 0.037 * out
    }
    // once they are safe the rain thins out and the moon comes through
    const safe = rt.cine ? 1 - rt.fear : 0
    rain.uniforms.k.value = 1 - safe * 0.85
    moon.intensity = on ? (rt.cine ? 48 + safe * 26 : 26) + rt.lightning * 90 : 0
    rain.uniforms.c.value.set(rt.player.x, 0, z)
  })
  const low = useGame((s) => s.settings.graphics === 'low')
  return (
    <>
      {/* the moon stays in the scene, dark, when the garden is hidden: a light that comes and goes makes the
          browser rebuild every shader in the house */}
      <group ref={night} position={[0, 0, -50.13]}>
        <primitive object={moon} position={[7, 13, -17]} />
        <primitive object={moon.target} position={[-0.5, 0, -5]} />
      </group>
      <group ref={root}>
      <group ref={side} position={[0, 0, -50.13]}>
        <Grounds />
        <mesh material={sky} frustumCulled={false} renderOrder={-1}>
          <sphereGeometry args={[55, 32, 20]} />
        </mesh>
      </group>
      {!low && <Rain />}
      </group>
    </>
  )
}
useGLTF.preload('/models/props/dead_tree_0.glb')
useGLTF.preload('/models/props/dead_tree_1.glb')
