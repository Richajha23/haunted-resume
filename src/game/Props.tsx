// Scanned / sculpted furniture (Poly Haven, CC0), simplified and compressed for the web. See ASSETS.md.
import * as THREE from 'three'
import { Suspense, useMemo } from 'react'
import { useGLTF } from '@react-three/drei'

export type PropName =
  | 'GothicBed_01' | 'GothicCabinet_01' | 'GothicCommode_01' | 'ClassicNightstand_01' | 'Chandelier_01' | 'vintage_grandfather_clock_01'
  | 'ornate_mirror_01' | 'fancy_picture_frame_01' | 'hanging_picture_frame_01' | 'wooden_bookshelf_worn' | 'book_encyclopedia_set_01' | 'treasure_chest'
  | 'large_iron_gate' | 'side_table_01' | 'ArmChair_01' | 'Rockingchair_01' | 'marble_bust_01'
  | 'vintage_telephone_wall_clock' | 'vintage_microscope' | 'SchoolDesk_01' | 'metal_office_desk' | 'Television_01'
  | 'wheelchair_01' | 'wooden_display_shelves_01' | 'WoodenTable_01'

type P = { name: PropName; pos?: [number, number, number]; rot?: [number, number, number]; scale?: number | [number, number, number]; tint?: string; interact?: string; shadow?: boolean }

function Model({ name, pos, rot, scale, tint, interact, shadow = true }: P) {
  const { scene } = useGLTF(`/models/props/${name}.glb`)
  const obj = useMemo(() => {
    const o = scene.clone(true)
    o.traverse((c: any) => {
      if (!c.isMesh) return
      c.castShadow = shadow
      c.receiveShadow = true
      if (tint) {
        c.material = c.material.clone()
        c.material.color.multiply(new THREE.Color(tint))
      }
    })
    return o
  }, [scene])
  return <primitive object={obj} position={pos} rotation={rot} scale={scale} userData={interact ? { interact } : {}} />
}

export function Prop(p: P) {
  return (
    <Suspense fallback={null}>
      <Model {...p} />
    </Suspense>
  )
}
