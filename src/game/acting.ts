// What the faces do. Seven sculpted shapes (see ASSETS.md) are mixed into expressions that arrive fast and leave slowly,
// eyes that dart and fix on things, and the small involuntary movements a body makes: a tremor, a spasm.
import { clamp } from './rig'

export type Shape = 'blink' | 'scream' | 'fear' | 'sad' | 'smile' | 'rage' | 'jaw'
export type Look = Partial<Record<Shape, number>>
const SHAPES: Shape[] = ['blink', 'scream', 'fear', 'sad', 'smile', 'rage', 'jaw']
/** how far each shape opens the mouth; together they may not open it further than it goes */
const OPEN: Look = { scream: 1, rage: 0.45, jaw: 0.7, fear: 0.18 }

export class Face {
  private now: Record<Shape, number> = { blink: 0, scream: 0, fear: 0, sad: 0, smile: 0, rage: 0, jaw: 0 }
  private wait = 2
  private lid = 1
  private dart = { x: 0, y: 0, t: 0 }
  gaze = { x: 0, y: 0 }
  constructor(private set: (s: Shape, k: number) => void, private eyes: { x: number; y: number }) {}

  /** the lids: 0 open, 1 shut */
  blink(dt: number, every = 1) {
    if ((this.wait -= dt) < 0) {
      // now and then twice in a row
      this.wait = (Math.random() < 0.18 ? 0.25 : 1.6 + Math.random() * 3.6) * every
      this.lid = 0
    }
    this.lid += dt / 0.17
    return this.lid < 1 ? Math.sin(this.lid * Math.PI) : 0
  }

  /**
   * want: the expression; onset/ease: how fast shapes arrive and leave (1/s);
   * look: where the eyes should rest relative to the head, in radians; nerves 0..1: how restless they are
   */
  update(dt: number, want: Look, o: { onset?: number; ease?: number; look?: [number, number]; nerves?: number } = {}) {
    const onset = o.onset ?? 12, ease = o.ease ?? 3.5
    let open = 0
    for (const s of SHAPES) {
      const w = clamp(want[s] ?? 0, 0, 1.2), c = this.now[s]
      const k = s === 'blink' ? 40 : w > c ? onset : ease
      this.now[s] = c + (w - c) * (1 - Math.exp(-k * dt))
      open += this.now[s] * (OPEN[s] ?? 0)
    }
    const shut = open > 1.05 ? 1.05 / open : 1
    for (const s of SHAPES) this.set(s, this.now[s] * (OPEN[s] ? shut : 1))
    // eyes never glide: they jump, then hold
    const n = o.nerves ?? 0.2
    if ((this.dart.t -= dt) < 0) {
      this.dart.t = (0.35 + Math.random() * 1.8) * (1.15 - n * 0.85)
      this.dart.x = (Math.random() - 0.5) * (0.08 + n * 0.62)
      this.dart.y = (Math.random() - 0.5) * (0.05 + n * 0.22)
    }
    const [lx, ly] = o.look ?? [0, 0], e = 1 - Math.exp(-38 * dt)
    this.gaze.x += (clamp(lx + this.dart.x, -0.5, 0.5) - this.gaze.x) * e
    this.gaze.y += (clamp(ly + this.dart.y, -0.26, 0.26) - this.gaze.y) * e
    this.eyes.x = this.gaze.x
    this.eyes.y = this.gaze.y
  }
}

/** a dead body's nerves: nothing for a while, then a burst of wrong, jerking movement that stops as suddenly */
export class Spasm {
  private wait = 1 + Math.random() * 4
  private left = 0
  private dir = 1
  step(dt: number, t: number, every = 4) {
    if (this.left > 0) this.left -= dt
    else if ((this.wait -= dt) < 0) {
      this.wait = every * (0.3 + Math.random() * 1.6)
      this.left = 0.12 + Math.random() * 0.32
      this.dir = Math.random() < 0.5 ? -1 : 1
    }
    return this.left > 0 ? this.dir * (0.55 + 0.45 * Math.sin(t * 61)) : 0
  }
}
