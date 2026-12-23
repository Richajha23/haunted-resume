// Shared set dressing: engraved plaques, carved doors, candles, storm windows, moonlight, mirrors, ground mist.
import * as THREE from 'three'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import { pbr } from './pbr'
import { rt } from './runtime'
import { softDot, worldBox } from './textures'
import { VLight } from './lights'
import { useGame } from '../state/store'

type V3 = [number, number, number]

const cache = new Map<string, THREE.Texture>()
/** worn brass with letters cut into it */
export function plaqueTex(code: string, name: string) {
  const key = code + name
  if (cache.has(key)) return cache.get(key)!
  const c = document.createElement('canvas')
  c.width = 768
  c.height = 256
  const x = c.getContext('2d')!
  const g = x.createLinearGradient(0, 0, 768, 256)
  ;[['0', '#4a361a'], ['.35', '#7d6130'], ['.55', '#5d4522'], ['1', '#33240f']].forEach(([o, k]) => g.addColorStop(+o, k))
  x.fillStyle = g
  x.fillRect(0, 0, 768, 256)
  for (let i = 0; i < 900; i++) {
    x.fillStyle = `rgba(${Math.random() < 0.5 ? '10,8,4' : '190,150,80'},${Math.random() * 0.12})`
    x.fillRect(Math.random() * 768, Math.random() * 256, Math.random() * 40, 1.5)
  }
  x.strokeStyle = 'rgba(15,10,4,.85)'
  x.lineWidth = 5
  x.strokeRect(16, 16, 736, 224)
  const cut = (t: string, y: number, font: string) => {
    x.font = font
    x.textAlign = 'center'
    x.fillStyle = 'rgba(235,200,130,.5)'
    x.fillText(t, 384, y + 2.5, 690)
    x.fillStyle = '#120b04'
    x.fillText(t, 384, y, 690)
  }
  cut(code, 104, '700 76px "Cinzel", Georgia, serif')
  cut(name.toUpperCase(), 186, '600 50px "Cinzel", Georgia, serif')
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  cache.set(key, t)
  return t
}

const doorGeo = new Map<string, THREE.BufferGeometry>()
/** six raised panels between stiles and rails, both faces */
export function carvedDoor(w: number, h: number, thick: number) {
  const key = [w, h, thick].join()
  if (doorGeo.has(key)) return doorGeo.get(key)!
  const parts: THREE.BufferGeometry[] = [worldBox(w, h, thick * 0.5, 1.6)]
  const add = (bw: number, bh: number, bd: number, x: number, y: number, z = 0) => parts.push(worldBox(bw, bh, bd, 1.6).translate(x, y, z))
  const st = 0.13
  add(st, h, thick, -w / 2 + st / 2, 0)
  add(st, h, thick, w / 2 - st / 2, 0)
  add(0.1, h, thick, 0, 0)
  const rails = [-h / 2 + 0.13, -h * 0.08, h * 0.17, h / 2 - 0.08]
  const rh = [0.26, 0.13, 0.13, 0.16]
  rails.forEach((y, i) => add(w, rh[i], thick * 0.98, 0, y))
  for (let i = 0; i < 3; i++) {
    const y0 = rails[i] + rh[i] / 2, y1 = rails[i + 1] - rh[i + 1] / 2
    const pw = (w - st * 2 - 0.1) / 2
    for (const sx of [-1, 1]) {
      const cx = sx * (0.05 + pw / 2), cy = (y0 + y1) / 2, ph = y1 - y0
      for (const s of [-1, 1]) {
        add(pw - 0.09, ph - 0.09, 0.016, cx, cy, s * (thick * 0.25 + 0.006))
        add(pw - 0.16, ph - 0.16, 0.014, cx, cy, s * (thick * 0.25 + 0.018))
      }
    }
  }
  const g = mergeGeometries(parts)!
  doorGeo.set(key, g)
  return g
}

// ---------- candles ----------
const waxGeo = (() => {
  const g = new THREE.LatheGeometry([[0, 0], [0.047, 0], [0.043, 0.012], [0.03, 0.02], [0.028, 0.06], [0.026, 0.13], [0.0245, 0.142], [0.018, 0.138], [0, 0.132]].map(([a, b]) => new THREE.Vector2(a, b)), 18)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i)
    const k = 1 + (y < 0.13 ? 0.16 * Math.max(0, Math.sin(a * 3 + 1)) * (1 - Math.abs(y - 0.05) * 6) + 0.08 * Math.sin(a * 7) : 0)
    p.setX(i, p.getX(i) * k)
    p.setZ(i, p.getZ(i) * k)
  }
  g.computeVertexNormals()
  return g
})()
const waxMat = new THREE.MeshStandardMaterial({ color: '#d9cdb4', roughness: 0.55, emissive: '#7a3a10', emissiveIntensity: 0.22 })
const flameGeo = new THREE.PlaneGeometry(0.075, 0.13).translate(0, 0.05, 0)
const flameMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
  vertexShader: `varying vec2 u; varying float s; void main(){ u=uv; vec4 c=modelMatrix*vec4(0.,0.,0.,1.); s=c.x*7.+c.z*3.;
    vec4 mv=viewMatrix*c; mv.xyz+=vec3(position.x,position.y,0.); gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `uniform float t; varying vec2 u; varying float s; void main(){ float y=u.y; float w=sin(t*9.+s+y*5.)*.05*y+sin(t*23.+s)*.02*y;
    float x=(u.x-.5+w)*2.; float r=mix(.42,.04,smoothstep(.2,.95,y))*smoothstep(.0,.2,y); float f=1.-smoothstep(r*.55,r+.05,abs(x));
    vec3 c=mix(vec3(1.,.42,.08),vec3(1.,.86,.55),f*smoothstep(.1,.45,y)); c=mix(c,vec3(.15,.3,1.),(1.-smoothstep(.12,.3,y))*.6);
    gl_FragColor=vec4(c*f*1.9,f); }`,
})
const haloMat = new THREE.SpriteMaterial({ map: softDot(), color: '#ff8a3a', transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending })
export function Candle({ pos, light = false, scale = 1 }: { pos: V3; light?: boolean; scale?: number }) {
  return (
    <group position={pos}>
      <group scale={scale}>
        <mesh geometry={waxGeo} material={waxMat} />
        <mesh geometry={flameGeo} material={flameMat} position={[0, 0.145, 0]} />
        <sprite material={haloMat} position={[0, 0.2, 0]} scale={0.55} />
      </group>
      {light && <VLight pos={[0, 0.32, 0]} color="#ff9c4a" intensity={2.4} distance={5.5} flicker />}
    </group>
  )
}

// ---------- storm windows ----------
const skyMat = new THREE.ShaderMaterial({
  uniforms: { t: { value: 0 }, flash: { value: 0 } },
  vertexShader: `varying vec2 u; varying vec3 w; void main(){ u=uv; vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }`,
  fragmentShader: `uniform float t,flash; varying vec2 u; varying vec3 w;
    float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); }
    float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    void main(){
      vec3 v=normalize(w-cameraPosition); float a=atan(v.x,v.z), e=v.y;      // the view outside stays put while you walk past
      vec2 s=vec2(a*3.,e*3.);
      float c=n(s*1.5+vec2(t*.03,0.))*.6+n(s*4.+vec2(t*.05,0.))*.4;
      vec3 col=mix(vec3(.018,.026,.048),vec3(.075,.1,.15),c*smoothstep(-.3,.8,e+.3));
      float tree=n(vec2(a*9.,1.))*.3+n(vec2(a*34.,4.))*.12+n(vec2(a*90.,9.))*.05;
      float br=smoothstep(.012,.0,abs(fract(a*6.+n(vec2(e*9.,floor(a*6.)))*.35)-.5)*.16-.004*(1.-e))*step(e,.55);
      col=mix(col,vec3(.004,.006,.01),max(step(e,tree-.12),br*.85));
      col+=flash*vec3(.75,.85,1.)*(1.-.75*step(e,tree-.12))*(.5+c);
      // rain running down the pane
      vec2 g=vec2(u.x*22.,u.y*5.+t*(.25+h(vec2(floor(u.x*22.),2.))*.5)); vec2 id=floor(g); float d=h(id);
      float drop=smoothstep(.2,.0,abs(fract(g.x)-.5+sin(g.y*7.)*.12)-.03)*smoothstep(.0,.9,fract(g.y))*step(.62,d);
      col+=drop*(vec3(.05,.07,.1)+flash*.4);
      // grime in the corners
      vec2 q=abs(u-.5)*2.; col*=1.-.75*smoothstep(.55,1.05,max(q.x,q.y)+n(u*9.)*.25);
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`,
})
const shaftMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  uniforms: { t: skyMat.uniforms.t, flash: skyMat.uniforms.flash },
  vertexShader: `varying vec2 u; varying float d; void main(){ u=uv; vec4 m=modelViewMatrix*vec4(position,1.); d=-m.z; gl_Position=projectionMatrix*m; }`,
  fragmentShader: `uniform float t,flash; varying vec2 u; varying float d; void main(){
    float edge=smoothstep(0.,.25,u.x)*smoothstep(1.,.75,u.x); float along=pow(u.y,1.4);
    float bars=.72+.28*smoothstep(.05,.09,abs(u.x-.5)); float dust=.85+.15*sin(u.x*30.+u.y*9.+t*.4);
    gl_FragColor=vec4(vec3(.42,.55,.8)*edge*along*bars*dust*(.075+flash*.35)*smoothstep(.3,1.8,d),1.); }`,
})
export function StormWindow({ pos, rotY, w = 1.1, h = 1.8, shaft = true }: { pos: V3; rotY: number; w?: number; h?: number; shaft?: boolean }) {
  const wood = pbr('dark_wooden_planks', { color: '#4c3a2e' })
  const frame = useMemo(() => {
    const g: THREE.BufferGeometry[] = []
    const b = (x: number, y: number, bw: number, bh: number, d = 0.05, z = 0.02) => g.push(worldBox(bw, bh, d).translate(x, y, z))
    b(0, 0, 0.045, h)
    b(0, h * 0.14, w, 0.045)
    b(-w / 4, -h * 0.2, 0.025, h * 0.6, 0.03)
    b(w / 4, -h * 0.2, 0.025, h * 0.6, 0.03)
    b(0, -h * 0.17, w, 0.025, 0.03)
    for (const s of [-1, 1]) {
      b((s * (w + 0.1)) / 2, 0, 0.13, h + 0.2, 0.12, 0.04)
      b(0, (s * (h + 0.1)) / 2, w + 0.32, 0.13, 0.13, 0.045)
    }
    b(0, h / 2 + 0.16, w + 0.42, 0.06, 0.2, 0.07)
    b(0, -h / 2 - 0.12, w + 0.4, 0.05, 0.26, 0.1)
    return mergeGeometries(g)!
  }, [w, h])
  const len = 3.4
  return (
    <group position={pos} rotation={[0, rotY, 0]}>
      <mesh material={skyMat}>
        <planeGeometry args={[w, h]} />
      </mesh>
      <mesh geometry={frame} material={wood} />
      {/* a pane broken out, shards still in the putty */}
      {[[0.26, 0.34, 0.5, 0.13], [0.12, 0.27, 2.4, 0.09], [0.4, 0.24, 4.1, 0.1]].map(([x, y, r, s], i) => (
        <mesh key={i} position={[x * w, y * h, 0.012]} rotation={[0, 0, r]}>
          <circleGeometry args={[s, 3]} />
          <meshStandardMaterial color="#8fa3b5" roughness={0.1} metalness={0.4} transparent opacity={0.28} />
        </mesh>
      ))}
      {shaft && (
        <group rotation={[Math.PI / 2 - 0.62, 0, 0]} position={[0, 0.1, 0.05]}>
          {[-0.18, 0.18].map((y) => (
            <mesh key={y} material={shaftMat} position={[0, -len / 2, y * h]} rotation={[y * 0.3, 0, 0]} scale={[1, 1, 1]}>
              <planeGeometry args={[w, len]} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  )
}

// ---------- the mirror: a true reflection, rendered only while someone is near enough to see it ----------
export function MirrorGlass({ w, h, room, interact }: { w: number; h: number; room: number; interact: string }) {
  const low = useGame((s) => s.settings.graphics === 'low')
  const here = useGame((s) => s.currentRoom === room)
  const glass = useMemo(() => {
    const shape = new THREE.Shape()
    shape.absellipse(0, 0, w / 2, h / 2, 0, Math.PI * 2, false, 0)
    const g = new THREE.ShapeGeometry(shape, 48)
    const r = new Reflector(g, { textureWidth: 420, textureHeight: 640, clipBias: 0.003, color: 0x6f7a80, multisample: 0 })
    r.userData.interact = interact
    r.camera.layers.enable(1) // the glass also shows what is not in the room
    return r
  }, [])
  useEffect(() => () => glass.dispose(), [])
  if (!low && here) return <primitive object={glass} />
  return (
    <mesh geometry={glass.geometry} userData={{ interact }}>
      <meshStandardMaterial color="#3a444b" metalness={0.9} roughness={0.18} />
    </mesh>
  )
}

// ---------- ground mist: soft patches that hug the floor instead of flat sheets ----------
export function Mist({ n = 14 }: { n?: number }) {
  const mats = useMemo(() => Array.from({ length: n }, () => new THREE.SpriteMaterial({ map: softDot(), color: '#77808f', transparent: true, opacity: 0, depthWrite: false })), [n])
  const g = useRef<THREE.Group>(null!)
  const seeds = useMemo(() => Array.from({ length: n }, () => [Math.random(), Math.random(), Math.random()]), [n])
  useFrame((s) => {
    const t = s.clock.elapsedTime
    g.current.children.forEach((c, i) => {
      const [a, b, k] = seeds[i]
      const life = (t * (0.02 + k * 0.02) + a) % 1
      // patches live in the world, wrapped around the walker, so they never slide along with the camera
      const cell = 11
      const wx = (a * 97 + t * 0.05 * (k - 0.5) * cell) % cell, wz = (b * 131 + t * 0.03 * (a - 0.5) * cell) % cell
      const x = rt.player.x + ((((wx - rt.player.x) % cell) + cell * 1.5) % cell) - cell / 2
      const z = rt.player.z + ((((wz - rt.player.z) % cell) + cell * 1.5) % cell) - cell / 2
      const r = Math.hypot(x - rt.player.x, z - rt.player.z) / (cell / 2)
      const near = Math.hypot(x - rt.camPos.x, z - rt.camPos.z)
      c.position.set(x, 0.32 + k * 0.12, z)
      c.scale.set(2.4 + k * 1.6, 0.75, 1)
      mats[i].opacity = 0.055 * Math.sin(life * Math.PI) * Math.max(0, 1 - r) * Math.min(1, near / 2)
    })
  })
  return (
    <group ref={g}>
      {mats.map((m, i) => (
        <sprite key={i} material={m} />
      ))}
    </group>
  )
}

/** one clock for every shader above */
export function DecorClock() {
  useFrame((s) => {
    flameMat.uniforms.t.value = skyMat.uniforms.t.value = s.clock.elapsedTime
    skyMat.uniforms.flash.value = rt.lightning
  })
  return null
}

const portraits = new Map<string, THREE.Texture>()
export function paintingTex(id: string) {
  let t = portraits.get(id)
  if (!t) {
    t = new THREE.TextureLoader().load(`/textures/portraits/${id}.webp`)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    portraits.set(id, t)
  }
  return t
}
