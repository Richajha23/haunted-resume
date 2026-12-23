// The sound of the house: recorded clips (Mixkit, see ASSETS.md) placed in 3D around the listener.
//  · Howler carries the long beds and the music, and unlocks audio on the first tap.
//  · Web Audio places every one-shot: HRTF panning, distance, walls that muffle, an echo that fits the room.
//  · Three.js PositionalAudio (Spirits.tsx) carries the voices of ghosts that move; it shares this context.
// Nothing is downloaded or played before the first click. Until the clips arrive, synth.ts fills in.
import { Howl, Howler } from 'howler'
import { SynthEngine, type Vec } from './synth'
import sheet from './sounds.json'

export type Clip = keyof typeof sheet.clips
type Bed = 'amb' | 'rain' | 'voices' | 'chase' | 'peace'
type Opts = { at?: Vec; vol?: number; rate?: number; delay?: number; /** heard from another room */ far?: boolean; /** which take */ take?: number; /** metres at which it is still at full level */ near?: number; echo?: number }
export type Playing = { stop: (fade?: number) => void; move: (p: Vec) => void; ends: number }
const NONE: Playing = { stop() {}, move() {}, ends: 0 }

/** echo of each kind of space: seconds of tail, brightness, level */
const SPACES = { room: [0.7, 3200, 0.22], hall: [1.9, 2600, 0.42], vault: [3.4, 2200, 0.55], open: [0.35, 1800, 0.05] } as const
type Space = keyof typeof SPACES
/** how loud each bed is at full level. The house is quiet: a footstep must be heard over the wind (measured, see ASSETS.md) */
const BED: Record<Bed, number> = { amb: 0.3, rain: 0.28, voices: 0.6, chase: 0.75, peace: 1 }
/** quiet voices that must still carry down the corridor */
const LIFT: Partial<Record<Clip, number>> = { cry: 1.7, whisperF: 1.5, whisperM: 1.5, laugh: 1.2, rock: 1.25 }

class AudioEngine extends SynthEngine {
  private sheetBuf: AudioBuffer | null = null
  private beds: Partial<Record<Bed, Howl>> = {}
  private bedVol: Partial<Record<Bed, number>> = {}
  private duck!: GainNode
  private music!: GainNode
  private spaces = {} as Record<Space, GainNode>
  private lastTake: Record<string, number> = {}
  private pos: Vec = { x: 0, y: 1.6, z: 0 }
  private breathLevel = 0
  private breathT = 0
  private ambLevel = 0
  /** Three.js drives the listener once the ghosts are in the scene */
  external = false
  /** 0 = clear line, 1 = behind walls and closed doors; provided by the game */
  occlusion: (at: Vec) => number = () => 0

  get ready() {
    return !!this.sheetBuf
  }

  protected makeContext() {
    Howler.autoSuspend = false // it would also silence everything that is not a Howl
    // Howler would otherwise close this context and open another on any device that does not run at 44.1 kHz
    ;(Howler as any)._mobileUnloaded = true
    Howler.volume(1)
    return (Howler.ctx as AudioContext) ?? super.makeContext()
  }

  start() {
    const first = !this.started
    super.start()
    if (!first || !this.ctx) return
    const ctx = this.ctx
    // beds and music pass through a duck, so the house can fall silent just before a scare
    this.duck = ctx.createGain()
    this.duck.connect(this.master)
    this.ambBus.disconnect()
    this.ambBus.connect(this.duck)
    this.music = ctx.createGain()
    this.music.connect(this.duck)
    const mg = (Howler as any).masterGain as GainNode | undefined
    if (mg) {
      mg.disconnect()
      mg.connect(this.music)
    }
    for (const k in SPACES) {
      const [len, bright, level] = SPACES[k as Space]
      const g = (this.spaces[k as Space] = ctx.createGain())
      g.gain.value = 0
      const c = ctx.createConvolver(), n = Math.floor(ctx.sampleRate * len), ir = ctx.createBuffer(2, n, ctx.sampleRate)
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch)
        let lp = 0
        for (let i = 0; i < n; i++) {
          // darker as it decays, with a few early slaps off the walls
          const f = Math.min(1, (bright / ctx.sampleRate) * 6.28 * (1 - 0.7 * (i / n)))
          lp += ((Math.random() * 2 - 1) - lp) * f
          d[i] = lp * Math.pow(1 - i / n, 2.8) * (i < ctx.sampleRate * 0.012 ? 0 : 1)
        }
        for (let e = 0; e < 5; e++) d[Math.floor(ctx.sampleRate * (0.013 + e * 0.011 * (1 + len / 2) + ch * 0.003))] += 0.5 / (e + 1)
      }
      c.buffer = ir
      const out = ctx.createGain()
      out.gain.value = level
      g.connect(c).connect(out).connect(this.master)
    }
    this.setSpace('hall')
    fetch('/audio/sfx.m4a')
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
      .then((b) => ctx.decodeAudioData(b))
      .then((b) => (this.sheetBuf = b))
      .catch(() => {})
    this.bed('amb', 0.75)
    this.bed('rain', 0.5)
    setInterval(() => this.breathe(), 120)
    // silence while the tab is in the background
    document.addEventListener('visibilitychange', () => (document.hidden ? ctx.suspend() : ctx.resume()))
  }

  // ---------- beds and music ----------
  private howl(b: Bed) {
    if (this.beds[b]) return this.beds[b]!
    const l = (sheet.loops as Record<string, number[]>)[b]
    const h = new Howl({
      src: [`/audio/${b}.m4a`],
      volume: 0,
      sprite: l ? { loop: [l[0] * 1000, l[1] * 1000, true] } : undefined,
      onplay: () => (b === 'amb' && this.ctx && this.synthAmb.gain.setTargetAtTime(0, this.ctx.currentTime, 1.5), undefined),
    })
    return (this.beds[b] = h)
  }
  /** fades a bed to a level, starting or stopping it as needed */
  bed(b: Bed, vol: number, fade = 2.5) {
    if (!this.started || !this.ctx) return
    if (vol <= 0 && !this.beds[b]) return
    const h = this.howl(b)
    const looped = b in sheet.loops
    if (vol > 0 && !h.playing()) h.play(looped ? 'loop' : undefined)
    this.bedVol[b] = vol
    const goal = BED[b] * (b === 'chase' || b === 'peace' ? vol : vol * Math.min(1, this.ambLevel || 0.55))
    h.fade(h.volume() as number, goal, fade * 1000)
    if (vol <= 0) setTimeout(() => !this.bedVol[b] && h.stop(), fade * 1000 + 100)
  }
  /** fetch a track ahead of the moment it is needed */
  prepare(...list: Bed[]) {
    if (this.started) list.forEach((b) => this.howl(b))
  }
  setAmbience(v: number) {
    super.setAmbience(v)
    this.ambLevel = v
    for (const b of ['amb', 'rain', 'voices'] as Bed[]) if (this.bedVol[b]) this.bed(b, this.bedVol[b]!, 1.5)
  }
  /** the house holds its breath: ambience, music and heartbeat drop away, then creep back */
  silence(sec = 1.6, back = 3) {
    if (!this.ctx || !this.duck) return
    const g = this.duck.gain, t = this.ctx.currentTime
    g.cancelScheduledValues(t)
    g.setValueAtTime(g.value, t)
    g.linearRampToValueAtTime(0.02, t + 0.35)
    g.setValueAtTime(0.02, t + sec)
    g.linearRampToValueAtTime(1, t + sec + back)
    this.hush = performance.now() + sec * 1000
  }
  private hush = 0

  // ---------- space ----------
  setSpace(s: Space) {
    if (!this.ctx) return
    for (const k in this.spaces) this.spaces[k as Space].gain.setTargetAtTime(k === s ? 1 : 0, this.ctx.currentTime, 0.35)
  }
  setListener(pos: Vec, fwd: Vec) {
    this.pos = { x: pos.x, y: pos.y, z: pos.z }
    if (!this.external) super.setListener(pos, fwd)
  }

  /** lets a sound that is not one of ours ring in the same space */
  echo(node: AudioNode, level: number) {
    if (!this.ctx) return
    const g = this.ctx.createGain()
    g.gain.value = level
    node.connect(g)
    for (const k in this.spaces) g.connect(this.spaces[k as Space])
  }

  // ---------- one-shots ----------
  private pick(name: Clip, take?: number) {
    const list = sheet.clips[name] as number[][]
    let i = take ?? Math.floor(Math.random() * list.length)
    // never the same take twice in a row
    if (take === undefined && list.length > 1 && i === this.lastTake[name]) i = (i + 1) % list.length
    this.lastTake[name] = i
    return list[i % list.length]
  }
  /** a clip as its own buffer, for Three.js PositionalAudio */
  clip(name: Clip, take?: number): AudioBuffer | null {
    const S = this.sheetBuf
    if (!S || !this.ctx) return null
    const [o, d] = this.pick(name, take)
    const a = Math.floor(o * S.sampleRate), n = Math.floor(d * S.sampleRate)
    const b = this.ctx.createBuffer(1, n, S.sampleRate)
    b.copyToChannel(S.getChannelData(0).subarray(a, a + n), 0)
    return b
  }
  play(name: Clip, o: Opts = {}): Playing {
    const ctx = this.ctx, S = this.sheetBuf
    if (!ctx || !S || ctx.state !== 'running') return NONE
    const [off, dur] = this.pick(name, o.take)
    const rate = (o.rate ?? 1) * (0.96 + Math.random() * 0.08)
    const t = ctx.currentTime + (o.delay ?? 0)
    const src = ctx.createBufferSource()
    src.buffer = S
    src.playbackRate.value = rate
    const g = ctx.createGain()
    const vol = (o.vol ?? 1) * (LIFT[name] ?? 1)
    g.gain.value = vol
    src.connect(g)
    let tail: AudioNode = g
    const wall = o.far ? 1 : o.at ? this.occlusion(o.at) : 0
    if (wall > 0.02) {
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 5200 * Math.pow(0.11, wall)
      lp.Q.value = 0.4
      g.gain.value = vol * (1 - 0.35 * wall)
      tail = tail.connect(lp)
    }
    let pan: PannerNode | null = null
    if (o.at) {
      pan = ctx.createPanner()
      pan.panningModel = 'HRTF'
      pan.distanceModel = 'inverse'
      pan.refDistance = o.near ?? 2
      pan.rolloffFactor = 1.25
      pan.maxDistance = 60
      this.place(pan, o.at)
      tail.connect(pan).connect(this.sfx)
    } else tail.connect(this.sfx)
    // the echo falls off more slowly than the sound itself, which is what makes distance audible
    const send = ctx.createGain()
    const d = o.at ? Math.hypot(o.at.x - this.pos.x, o.at.z - this.pos.z) : 0
    send.gain.value = (o.echo ?? 0.8) * (o.at ? 1 / (1 + d * 0.09) : 0.5)
    tail.connect(send)
    for (const k in this.spaces) send.connect(this.spaces[k as Space])
    src.start(t, off, dur)
    src.onended = () => {
      g.disconnect()
      tail.disconnect()
      send.disconnect()
      pan?.disconnect()
    }
    return {
      ends: t + dur / rate,
      stop: (f = 0.15) => {
        g.gain.setTargetAtTime(0, ctx.currentTime, f / 3)
        try { src.stop(ctx.currentTime + f * 1.5) } catch { /* already over */ }
      },
      move: (p) => pan && this.place(pan, p),
    }
  }
  private place(p: PannerNode, at: Vec) {
    if (p.positionX) {
      p.positionX.value = at.x
      p.positionY.value = at.y
      p.positionZ.value = at.z
    } else p.setPosition(at.x, at.y, at.z)
  }

  // ---------- the cues the game asks for ----------
  protected thump(v: number) {
    if (!this.ready) return super.thump(v)
    if (performance.now() < this.hush) return
    this.play('heart', { vol: Math.min(1, v * 1.05), echo: 0, take: v < this.heartVol * 0.9 ? 1 : 0 })
  }
  setBreath(v: number) {
    if (!this.ready) return super.setBreath(v)
    super.setBreath(0)
    this.breathLevel = v
  }
  private breathe() {
    if (!this.ready || !this.ctx || this.breathLevel < 0.06 || performance.now() < this.breathT) return
    const k = Math.min(1, this.breathLevel)
    this.play('breathF', { vol: 0.25 + k * 0.6, rate: 0.95 + k * 0.3, echo: 0.1 })
    this.breathT = performance.now() + 2500 - k * 1150
  }
  gasp(vol = 0.7) {
    this.play('gasp', { vol, echo: 0.25 })
  }
  yelp(vol = 0.7) {
    this.play('yelp', { vol, echo: 0.4 })
  }
  footstep(at?: Vec, heavy = 0.5, ghost = false) {
    if (!this.ready) return super.footstep(at, heavy, ghost)
    this.play(ghost ? 'stepGhost' : 'step', { at, vol: ghost ? heavy * 1.3 : heavy * 0.75, rate: ghost ? 0.9 : 1, echo: ghost ? 1 : 0.5 })
    if (Math.random() < (ghost ? 0.2 : 0.09)) this.play('creak', { at, vol: 0.35, delay: 0.05 })
  }
  creak(at?: Vec, vol = 0.5, dur = 1.4) {
    if (!this.ready) return super.creak(at, vol, dur)
    this.play(dur >= 1 ? 'doorCreak' : 'creak', { at, vol: vol * 1.2, rate: dur > 2 ? 0.86 : 1 })
  }
  slam(at?: Vec, big = false) {
    if (!this.ready) return super.slam(at)
    this.play(big ? 'slamBig' : 'slam', { at, vol: 1, near: 3, echo: 1.2 })
  }
  thunder(vol = 0.8) {
    if (!this.ready) return super.thunder(vol)
    // it comes from outside, somewhere over the roof
    const a = Math.random() * 6.28
    this.play(vol > 0.62 ? 'thunder' : 'thunderFar', { at: { x: this.pos.x + Math.cos(a) * 9, y: 12, z: this.pos.z + Math.sin(a) * 9 }, vol: vol * 1.5, near: 10, echo: 0.5 })
  }
  whisper(at?: Vec, vol = 0.4, who: 'F' | 'M' = Math.random() < 0.6 ? 'F' : 'M') {
    if (!this.ready) return super.whisper(at, vol)
    this.play(who === 'F' ? 'whisperF' : 'whisperM', { at, vol: vol * 1.5, near: 1.4 })
  }
  sting(vol = 0.7) {
    if (!this.ready) return super.sting(vol)
    this.play('sting', { vol: Math.min(1, vol * 1.5), echo: 0.6 })
  }
  screech(vol = 0.7) {
    if (!this.ready) return super.screech(vol)
    this.play('sting', { vol: Math.min(1, vol * 1.2), echo: 0.6 })
    this.play('roar', { vol: Math.min(1, vol * 0.9), delay: 0.04, echo: 0.8 })
  }
  whoosh(at?: Vec, vol = 0.5, dur = 1.4) {
    if (!this.ready) return super.whoosh(at, vol, dur)
    this.play('whoosh', { at, vol: vol * 1.4 })
  }
  bats(at?: Vec, vol = 0.35) {
    if (!this.ready) return super.bats(at, vol)
    this.play('wings', { at, vol: vol * 1.7 })
    for (let i = 0; i < 4; i++) this.play('squeak', { at, vol: vol * (0.3 + Math.random() * 0.5), delay: Math.random() * 1.2, rate: 0.9 + Math.random() * 0.4 })
  }
  scrape(at?: Vec) {
    if (!this.ready) return super.scrape(at)
    this.play('drag', { at, vol: 0.85 })
  }
  spark(at?: Vec) {
    if (!this.ready) return super.spark(at)
    this.play('spark', { at, vol: 0.7, echo: 0.2 })
  }
  scream(at?: Vec, vol = 0.8, far = false) {
    if (!this.ready) return super.scream(at, vol, far)
    this.play('scream', { at, vol: vol * 1.1, far, near: far ? 7 : 3, echo: far ? 2.2 : 1 })
  }
  wail(at?: Vec, vol = 0.5) {
    if (!this.ready) return super.wail(at, vol)
    this.play('moan', { at, vol: vol * 1.4, near: 3, echo: 1.3 })
  }
  chime() {
    if (!this.ready) return super.chime()
    this.play('chime', { vol: 0.6 })
  }
}

export const audio = new AudioEngine()
if (import.meta.env.DEV) (window as any).__audio = audio
