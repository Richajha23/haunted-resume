import { Box, wallBoxes, propBoxes, doors } from './layout'
import { rt } from './runtime'

const solidWalls = wallBoxes.filter((b) => b.kind === 'wall')

export function activeBoxes(): Box[] {
  const list: Box[] = solidWalls.concat(propBoxes)
  for (const d of doors) {
    const a = rt.doorAngle[d.id] ?? 0 // 0 = closed, 1 = open
    if (a < 0.55) list.push(d.box)
  }
  return list
}

// Push a circle (x,z,r) out of every box. Returns corrected [x,z].
export function resolve(x: number, z: number, r: number, boxes: Box[]): [number, number] {
  for (let iter = 0; iter < 3; iter++) {
    for (const b of boxes) {
      const cx = Math.max(b.minX, Math.min(x, b.maxX))
      const cz = Math.max(b.minZ, Math.min(z, b.maxZ))
      const dx = x - cx
      const dz = z - cz
      const d2 = dx * dx + dz * dz
      if (d2 < r * r) {
        if (d2 > 1e-9) {
          const d = Math.sqrt(d2)
          x += (dx / d) * (r - d)
          z += (dz / d) * (r - d)
        } else {
          // centre inside box: push to nearest side
          const pl = x - b.minX + r, pr = b.maxX - x + r, pb = z - b.minZ + r, pf = b.maxZ - z + r
          const m = Math.min(pl, pr, pb, pf)
          if (m === pl) x = b.minX - r
          else if (m === pr) x = b.maxX + r
          else if (m === pb) z = b.minZ - r
          else z = b.maxZ + r
        }
      }
    }
  }
  return [x, z]
}

// 2D ray vs boxes (slab test). Returns distance to first hit or maxD.
export function rayDist(ox: number, oz: number, dx: number, dz: number, maxD: number, boxes: Box[], pad = 0.18): number {
  let best = maxD
  for (const b of boxes) {
    const minX = b.minX - pad, maxX = b.maxX + pad, minZ = b.minZ - pad, maxZ = b.maxZ + pad
    let tmin = 0, tmax = best
    if (Math.abs(dx) < 1e-9) {
      if (ox < minX || ox > maxX) continue
    } else {
      let t1 = (minX - ox) / dx, t2 = (maxX - ox) / dx
      if (t1 > t2) [t1, t2] = [t2, t1]
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2)
      if (tmin > tmax) continue
    }
    if (Math.abs(dz) < 1e-9) {
      if (oz < minZ || oz > maxZ) continue
    } else {
      let t1 = (minZ - oz) / dz, t2 = (maxZ - oz) / dz
      if (t1 > t2) [t1, t2] = [t2, t1]
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2)
      if (tmin > tmax) continue
    }
    if (tmin > 0.0001 && tmin < best) best = tmin
  }
  return best
}
