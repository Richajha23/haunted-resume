// Hints: what the visitor should do next, in plain words, based on where they are and how far the rescue has got.
import { rt } from './runtime'
import { items, roomAt, doorById } from './layout'
import { rooms } from '../data/resume'
import { useGame } from '../state/store'

const ORD = ['', '1st', '2nd', '3rd', '4th']

/** where a room's door is, as seen walking down the corridor from the front door */
function whereIs(room: number) {
  if (room === 8) return 'the big door at the very end of the corridor'
  const nth = ORD[Math.ceil(room / 2)]
  return `the ${nth} door on the ${room % 2 ? 'left' : 'right'} as you walk away from the front door`
}

export function nextHint(): { title: string; text: string } {
  const g = useGame.getState()
  const R = rt.richa
  const here = roomAt(rt.player.x, rt.player.z)

  if (R.state === 'grabbed')
    return { title: 'HINT — SAVE HER', text: 'The ghost is dragging Richa away. Turn around, run to her and press E (or tap her) to pull her free.' }

  if (R.state === 'following' || R.state === 'freeing') {
    const far = Math.hypot(R.pos.x - rt.player.x, R.pos.z - rt.player.z) > 4.5
    return {
      title: 'HINT — GET OUT',
      text:
        (far ? 'Richa is falling behind, so slow down and let her catch up. ' : '') +
        'Run back down the corridor to the front door where you started (it is open now) and walk out through it with Richa close behind you.',
    }
  }

  if (g.seals.length >= 7) {
    if (here === 8) return { title: 'HINT — FREE HER', text: 'Walk up to Richa in the middle of the red circle and press E (or tap her) to break her chains.' }
    return { title: 'HINT — FREE HER', text: `All 7 seals are broken. Go to ${whereIs(8)}, open it and free Richa.` }
  }

  // break the next seal
  if (here >= 1 && here <= 7 && !g.seals.includes(here)) {
    const it = items.find((i) => i.room === here)
    return {
      title: 'HINT — BREAK THIS SEAL',
      text: `Walk up to something glowing in this room${it ? ` (for example: “${it.label}”)` : ''} and press E (or click / tap it). Reading it breaks this room’s seal.`,
    }
  }
  const left = [1, 2, 3, 4, 5, 6, 7].filter((r) => !g.seals.includes(r))
  // the closest room that still holds a seal
  const pz = rt.player.z
  const doorZ = (r: number) => doorById[`d${r}`]?.center[1] ?? 0
  left.sort((a, b) => Math.abs(doorZ(a) - pz) - Math.abs(doorZ(b) - pz))
  const r = left[0]
  const info = rooms.find((x) => x.id === r)!
  const start =
    here === 8
      ? 'Richa can’t be freed yet. '
      : g.seals.length === 0
        ? 'Richa is chained in the final hall behind 7 seals. Each room holds one seal. '
        : `${left.length} seal${left.length === 1 ? '' : 's'} left. `
  return {
    title: 'HINT — NEXT SEAL',
    text: `${start}Try Room ${info.code}, ${info.name}: ${whereIs(r)}. Open the door (E), then read anything glowing inside. Press M for the map.`,
  }
}

export function showHint() {
  const h = nextHint()
  useGame.getState().notify(h.title, h.text)
}
