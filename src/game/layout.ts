// The mansion floor plan. Every wall, door, room, collider and interactive object lives here,
// so the 3D scene, collision system and mini-map all read from the same data.

export const WALL_T = 0.22
export const CORRIDOR_H = 4.2
export const ROOM_H = 3.6
export const DOOR_W = 1.4
export const DOOR_H = 2.5

export type Box = { minX: number; maxX: number; minZ: number; maxZ: number; y0?: number; y1?: number; kind?: 'wall' | 'lintel' | 'solid' }
export type Rect = { minX: number; maxX: number; minZ: number; maxZ: number }

export type DoorDef = {
  id: string
  room: number
  hinge: [number, number]
  width: number
  height: number
  closed: number
  open: number
  center: [number, number]
  // collider when closed
  box: Box
  locked?: boolean
  exit?: boolean
  checkpoint: [number, number, number]
}

export type Item = {
  id: string
  room: number
  pos: [number, number, number]
  radius: number
  label: string
}

export type RoomDef = { id: number; rect: Rect; h: number; door: string; center: [number, number] }

export const corridor: Rect = { minX: -2, maxX: 2, minZ: -38, maxZ: 2 }
export const roomDefs: RoomDef[] = [
  { id: 1, rect: { minX: -9, maxX: -2, minZ: -10, maxZ: -2 }, h: ROOM_H, door: 'd1', center: [-5.5, -6] },
  { id: 2, rect: { minX: 2, maxX: 9, minZ: -10, maxZ: -2 }, h: ROOM_H, door: 'd2', center: [5.5, -6] },
  { id: 3, rect: { minX: -9, maxX: -2, minZ: -18, maxZ: -10 }, h: ROOM_H, door: 'd3', center: [-5.5, -14] },
  { id: 4, rect: { minX: 2, maxX: 9, minZ: -18, maxZ: -10 }, h: ROOM_H, door: 'd4', center: [5.5, -14] },
  { id: 5, rect: { minX: -9, maxX: -2, minZ: -26, maxZ: -18 }, h: ROOM_H, door: 'd5', center: [-5.5, -22] },
  { id: 6, rect: { minX: 2, maxX: 9, minZ: -26, maxZ: -18 }, h: ROOM_H, door: 'd6', center: [5.5, -22] },
  { id: 7, rect: { minX: -9, maxX: -2, minZ: -34, maxZ: -26 }, h: ROOM_H, door: 'd7', center: [-5.5, -30] },
  { id: 8, rect: { minX: -4, maxX: 4, minZ: -50, maxZ: -38 }, h: CORRIDOR_H, door: 'd8', center: [0, -44] },
]

const OPEN = 1.75
function westDoor(id: string, room: number, z: number): DoorDef {
  return {
    id, room, hinge: [-2, z + DOOR_W / 2], width: DOOR_W, height: DOOR_H,
    closed: Math.PI / 2, open: Math.PI / 2 + OPEN, center: [-2, z],
    box: { minX: -2.15, maxX: -1.85, minZ: z - DOOR_W / 2, maxZ: z + DOOR_W / 2 },
    checkpoint: [0, z, Math.PI / 2],
  }
}
function eastDoor(id: string, room: number, z: number): DoorDef {
  return {
    id, room, hinge: [2, z + DOOR_W / 2], width: DOOR_W, height: DOOR_H,
    closed: Math.PI / 2, open: Math.PI / 2 - OPEN, center: [2, z],
    box: { minX: 1.85, maxX: 2.15, minZ: z - DOOR_W / 2, maxZ: z + DOOR_W / 2 },
    checkpoint: [0, z, -Math.PI / 2],
  }
}

export const doors: DoorDef[] = [
  westDoor('d1', 1, -6),
  eastDoor('d2', 2, -6),
  westDoor('d3', 3, -14),
  eastDoor('d4', 4, -14),
  westDoor('d5', 5, -22),
  eastDoor('d6', 6, -22),
  westDoor('d7', 7, -30),
  {
    id: 'd8', room: 8, hinge: [-0.8, -38], width: 1.6, height: 2.7, closed: 0, open: OPEN, center: [0, -38],
    box: { minX: -0.8, maxX: 0.8, minZ: -38.15, maxZ: -37.85 }, checkpoint: [0, -36, 0],
  },
  {
    id: 'exit', room: 8, hinge: [-1.1, -50], width: 2.2, height: 3.4, closed: 0, open: OPEN, center: [0, -50],
    box: { minX: -1.1, maxX: 1.1, minZ: -50.15, maxZ: -49.85 }, exit: true, checkpoint: [0, -46, 0],
  },
  {
    id: 'entrance', room: 0, hinge: [-1.1, 2], width: 2.2, height: 3.4, closed: 0, open: 0, center: [0, 2],
    box: { minX: -1.1, maxX: 1.1, minZ: 1.85, maxZ: 2.15 }, locked: true, checkpoint: [0, 0.5, 0],
  },
]
export const doorById = Object.fromEntries(doors.map((d) => [d.id, d])) as Record<string, DoorDef>

// ---- walls ----
type Opening = { c: number; w: number; h?: number }
const walls: Box[] = []
function wallAlongZ(x: number, z1: number, z2: number, h: number, openings: Opening[] = []) {
  const lo = Math.min(z1, z2), hi = Math.max(z1, z2)
  const ops = [...openings].sort((a, b) => a.c - b.c)
  let cur = lo
  for (const o of ops) {
    const a = o.c - o.w / 2, b = o.c + o.w / 2
    if (a > cur) walls.push({ minX: x - WALL_T / 2, maxX: x + WALL_T / 2, minZ: cur, maxZ: a, y0: 0, y1: h, kind: 'wall' })
    walls.push({ minX: x - WALL_T / 2, maxX: x + WALL_T / 2, minZ: a, maxZ: b, y0: o.h ?? DOOR_H, y1: h, kind: 'lintel' })
    cur = b
  }
  if (cur < hi) walls.push({ minX: x - WALL_T / 2, maxX: x + WALL_T / 2, minZ: cur, maxZ: hi, y0: 0, y1: h, kind: 'wall' })
}
function wallAlongX(z: number, x1: number, x2: number, h: number, openings: Opening[] = []) {
  const lo = Math.min(x1, x2), hi = Math.max(x1, x2)
  const ops = [...openings].sort((a, b) => a.c - b.c)
  let cur = lo
  for (const o of ops) {
    const a = o.c - o.w / 2, b = o.c + o.w / 2
    if (a > cur) walls.push({ minX: cur, maxX: a, minZ: z - WALL_T / 2, maxZ: z + WALL_T / 2, y0: 0, y1: h, kind: 'wall' })
    walls.push({ minX: a, maxX: b, minZ: z - WALL_T / 2, maxZ: z + WALL_T / 2, y0: o.h ?? DOOR_H, y1: h, kind: 'lintel' })
    cur = b
  }
  if (cur < hi) walls.push({ minX: cur, maxX: hi, minZ: z - WALL_T / 2, maxZ: z + WALL_T / 2, y0: 0, y1: h, kind: 'wall' })
}

// corridor
wallAlongZ(-2, 2, -38, CORRIDOR_H, [-6, -14, -22, -30].map((c) => ({ c, w: DOOR_W })))
wallAlongZ(2, 2, -38, CORRIDOR_H, [-6, -14, -22].map((c) => ({ c, w: DOOR_W })))
wallAlongX(2, -2, 2, CORRIDOR_H, [{ c: 0, w: 2.2, h: 3.4 }])
wallAlongX(-38, -4, 4, CORRIDOR_H, [{ c: 0, w: 1.6, h: 2.7 }])
// west rooms
wallAlongZ(-9, -2, -34, ROOM_H)
for (const z of [-2, -10, -18, -26, -34]) wallAlongX(z, -9, -2, ROOM_H)
// east rooms
wallAlongZ(9, -2, -26, ROOM_H)
for (const z of [-2, -10, -18, -26]) wallAlongX(z, 2, 9, ROOM_H)
// final room
wallAlongZ(-4, -38, -50, CORRIDOR_H)
wallAlongZ(4, -38, -50, CORRIDOR_H)
wallAlongX(-50, -4, 4, CORRIDOR_H, [{ c: 0, w: 2.2, h: 3.4 }])

export const wallBoxes = walls

// Furniture / props that block movement (kept in sync with the decor components)
export const propBoxes: Box[] = [
  // corridor staircase (east side, rising north)
  { minX: 0.85, maxX: 2, minZ: -36.5, maxZ: -27, kind: 'solid' },
  // corridor side table & chair
  { minX: -1.95, maxX: -1.3, minZ: -10.4, maxZ: -9.6, kind: 'solid' },
  // hall: grandfather clock, commode, wheelchair, rocking chair
  { minX: -1.95, maxX: -1.15, minZ: -16.8, maxZ: -15.8, kind: 'solid' },
  { minX: 1.28, maxX: 1.95, minZ: -10.6, maxZ: -9.4, kind: 'solid' },
  { minX: -1.75, maxX: -0.8, minZ: -26.05, maxZ: -25.15, kind: 'solid' },
  { minX: 0.92, maxX: 1.75, minZ: -18.8, maxZ: -18.0, kind: 'solid' },
  // room 1: bed, nightstand, dresser
  { minX: -8.9, maxX: -6.6, minZ: -5.2, maxZ: -2.9, kind: 'solid' },
  { minX: -8.9, maxX: -8.2, minZ: -6.2, maxZ: -5.5, kind: 'solid' },
  { minX: -4.5, maxX: -2.6, minZ: -2.6, maxZ: -2.1, kind: 'solid' },
  // room 1: cabinet, rocking chair
  { minX: -4.0, maxX: -2.4, minZ: -9.9, maxZ: -8.85, kind: 'solid' },
  { minX: -8.35, maxX: -7.45, minZ: -9.1, maxZ: -8.1, kind: 'solid' },
  // room 2: holo table
  { minX: 4.8, maxX: 6.4, minZ: -6.8, maxZ: -5.2, kind: 'solid' },
  // room 2: desks along both walls, machines, television, wheelchair
  { minX: 2.75, maxX: 8.45, minZ: -9.9, maxZ: -8.95, kind: 'solid' },
  { minX: 2.95, maxX: 8.45, minZ: -3.05, maxZ: -2.1, kind: 'solid' },
  { minX: 8.28, maxX: 8.9, minZ: -8.28, maxZ: -6.92, kind: 'solid' },
  { minX: 8.28, maxX: 8.9, minZ: -5.08, maxZ: -3.72, kind: 'solid' },
  { minX: 2.6, maxX: 3.4, minZ: -8.05, maxZ: -7.15, kind: 'solid' },
  // room 3: armchair
  { minX: -3.3, maxX: -2.4, minZ: -17.55, maxZ: -16.7, kind: 'solid' },
  // room 4: desks, server rack, televisions, school desk
  { minX: 3.45, maxX: 7.55, minZ: -17.9, maxZ: -16.95, kind: 'solid' },
  { minX: 7.95, maxX: 8.9, minZ: -14.95, maxZ: -13.05, kind: 'solid' },
  { minX: 2.15, maxX: 3.0, minZ: -11.0, maxZ: -10.2, kind: 'solid' },
  { minX: 6.0, maxX: 7.35, minZ: -10.9, maxZ: -10.3, kind: 'solid' },
  { minX: 7.75, maxX: 8.5, minZ: -11.4, maxZ: -10.6, kind: 'solid' },
  // room 5: cabinets, commode, clock
  { minX: -8.9, maxX: -8.2, minZ: -25.3, maxZ: -18.7, kind: 'solid' },
  { minX: -2.95, maxX: -2.1, minZ: -25.9, maxZ: -24.85, kind: 'solid' },
  { minX: -2.8, maxX: -2.1, minZ: -18.9, maxZ: -18.1, kind: 'solid' },
  // room 3: bench
  { minX: -6.4, maxX: -4.6, minZ: -14.4, maxZ: -13.6, kind: 'solid' },
  // room 5: centre pedestal
  { minX: -5.9, maxX: -5.1, minZ: -22.4, maxZ: -21.6, kind: 'solid' },
  // room 6: shelves & reading table
  { minX: 8.33, maxX: 9, minZ: -25.8, maxZ: -18.2, kind: 'solid' },
  { minX: 2.2, maxX: 8.4, minZ: -25.9, maxZ: -25.33, kind: 'solid' },
  { minX: 2.2, maxX: 8.4, minZ: -18.67, maxZ: -18.1, kind: 'solid' },
  // room 7: chest & shelves
  { minX: -7.95, maxX: -7.1, minZ: -30.6, maxZ: -29.4, kind: 'solid' },
  { minX: -7.7, maxX: -3.3, minZ: -26.75, maxZ: -26.1, kind: 'solid' },
  { minX: -7.7, maxX: -3.3, minZ: -33.9, maxZ: -33.25, kind: 'solid' },
  { minX: -8.95, maxX: -8.5, minZ: -28.15, maxZ: -27.05, kind: 'solid' },
  { minX: -3.5, maxX: -2.7, minZ: -33.0, maxZ: -32.2, kind: 'solid' },
]

// ---- interactive objects ----
export const items: Item[] = [
  { id: 'diary', room: 1, pos: [-8.55, 0.72, -5.85], radius: 1.7, label: 'Read the diary' },
  { id: 'mirror', room: 1, pos: [-5.5, 1.4, -9.75], radius: 1.8, label: 'Look into the mirror' },

  { id: 'lang', room: 2, pos: [3.7, 1.1, -9.5], radius: 1.3, label: 'Activate terminal — Languages' },
  { id: 'mobile', room: 2, pos: [5.6, 1.1, -9.5], radius: 1.3, label: 'Activate terminal — Mobile' },
  { id: 'backend', room: 2, pos: [7.5, 1.1, -9.5], radius: 1.3, label: 'Activate terminal — Backend' },
  { id: 'db', room: 2, pos: [8.5, 1.1, -7.6], radius: 1.3, label: 'Activate machine — Databases' },
  { id: 'cloud', room: 2, pos: [8.5, 1.1, -4.4], radius: 1.3, label: 'Activate machine — Cloud & Firebase' },
  { id: 'tools', room: 2, pos: [7.5, 1.1, -2.5], radius: 1.3, label: 'Activate terminal — Developer Tools' },
  { id: 'deploy', room: 2, pos: [5.6, 1.1, -2.5], radius: 1.3, label: 'Activate terminal — Deployment' },
  { id: 'cs', room: 2, pos: [3.9, 1.1, -2.5], radius: 1.3, label: 'Activate terminal — CS Fundamentals' },
  { id: 'ai', room: 2, pos: [5.6, 1.1, -6], radius: 1.7, label: 'Touch the hologram — AI & LLM Automations' },

  { id: 'techpro', room: 3, pos: [-8.8, 1.7, -12.2], radius: 1.9, label: 'Examine the portrait — Tech Pro Solutions' },
  { id: 'influence', room: 3, pos: [-8.8, 1.7, -15.8], radius: 1.9, label: 'Examine the portrait — Influence Nexus' },
  { id: 'corizo', room: 3, pos: [-5.5, 1.7, -17.8], radius: 1.9, label: 'Examine the portrait — Corizo' },
  { id: 'salesforce', room: 3, pos: [-5.5, 1.7, -10.2], radius: 1.9, label: 'Examine the portrait — Salesforce' },

  { id: 'rayzokart', room: 4, pos: [4.4, 1.1, -17.4], radius: 1.5, label: 'Boot terminal — RAYZOKART' },
  { id: 'voting', room: 4, pos: [6.6, 1.1, -17.4], radius: 1.5, label: 'Boot terminal — Online Voting System' },
  { id: 'calculator', room: 4, pos: [8.5, 1.1, -14], radius: 1.5, label: 'Boot terminal — Simple Calculator' },

  { id: 'sih', room: 5, pos: [-8.5, 1.2, -19.6], radius: 1.4, label: 'Open cabinet — Smart India Hackathon' },
  { id: 'hackathons', room: 5, pos: [-8.5, 1.2, -22], radius: 1.4, label: 'Open cabinet — Hackathons' },
  { id: 'scintillations', room: 5, pos: [-8.5, 1.2, -24.4], radius: 1.4, label: 'Open cabinet — Scintillations' },
  { id: 'fresher', room: 5, pos: [-5.5, 1.2, -25.4], radius: 1.4, label: 'Read certificate — Miss Fresher' },
  { id: 'dance', room: 5, pos: [-5.5, 1.2, -18.6], radius: 1.4, label: 'Read certificate — Cultural & Dance' },

  { id: 'btech', room: 6, pos: [5.6, 1.05, -21.2], radius: 1.4, label: 'Open the glowing book — B.Tech' },
  { id: 'xii', room: 6, pos: [4.1, 1.05, -23.4], radius: 1.4, label: 'Open book — Class XII' },
  { id: 'x', room: 6, pos: [7.1, 1.05, -23.4], radius: 1.4, label: 'Open book — Class X' },

  { id: 'chest', room: 7, pos: [-7.5, 0.6, -30], radius: 1.9, label: 'Open the cursed chest' },

  { id: 'escape', room: 8, pos: [0, 1.4, -49.4], radius: 2.2, label: 'Open the exit door' },
]

export function roomAt(x: number, z: number): number {
  for (const r of roomDefs) {
    const { minX, maxX, minZ, maxZ } = r.rect
    if (x > minX + 0.05 && x < maxX - 0.05 && z > minZ + 0.05 && z < maxZ - 0.05) return r.id
  }
  return 0
}

export function inCorridor(x: number, z: number) {
  return x > corridor.minX && x < corridor.maxX && z > corridor.minZ && z < corridor.maxZ
}

export const START = { x: 0, z: 0.3, yaw: 0 }
