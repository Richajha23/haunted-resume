// Scanned PBR materials (Poly Haven, CC0). arm = ambient occlusion / roughness / metalness packed in one image.
import * as THREE from 'three'

const loader = new THREE.TextureLoader()
const cache = new Map<string, THREE.Texture>()
function tex(file: string, srgb: boolean) {
  let t = cache.get(file)
  if (!t) {
    t = loader.load(`/textures/pbr/${file}.webp`)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    cache.set(file, t)
  }
  return t
}
function colour(id: Surface) {
  if (id !== 'decrepit_wallpaper') return tex(id + '_diff', true)
  const t = tex('damask_wallpaper_diff', true)
  t.repeat.set(2.5, 2.5) // small, dense motifs like a real Victorian roll
  return t
}
export type Surface = 'decrepit_wallpaper' | 'damaged_plaster' | 'dark_wooden_planks' | 'concrete_wall_006' | 'dirty_tiles'
const mats = new Map<string, THREE.MeshStandardMaterial>()
export function pbr(id: Surface, opts: { color?: string; normal?: number; roughness?: number } = {}) {
  const key = id + JSON.stringify(opts)
  let m = mats.get(key)
  if (!m) {
    const arm = tex(id + '_arm', false)
    m = new THREE.MeshStandardMaterial({
      map: colour(id),
      normalMap: tex(id + '_nor', false),
      roughnessMap: arm,
      color: opts.color ?? '#ffffff',
      roughness: opts.roughness ?? 1,
      metalness: 0,
      normalScale: new THREE.Vector2(opts.normal ?? 1, opts.normal ?? 1),
    })
    mats.set(key, m)
  }
  return m
}
