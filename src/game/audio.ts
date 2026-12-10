// Procedural horror sound engine built on the Web Audio API.
// Every sound is synthesised at runtime, so there are no audio files and no licensing issues.
// To use recorded sounds instead, put files in /public/audio and play them with an <audio> element
// or an AudioBufferSourceNode routed into `engine.master`.

type Vec = { x: number; y: number; z: number }

class AudioEngine {
  ctx: AudioContext | null = null
  master!: GainNode
  sfx!: GainNode
  ambBus!: GainNode
  noiseBuf!: AudioBuffer
  started = false
  enabled = true
  volume = 0.7
  private windGain!: GainNode
  private droneGain!: GainNode
  private buzzGain!: GainNode
  private heartTimer = 0
  heartRate = 0 // beats per minute, 0 = off
  heartVol = 0
  private breathGain!: GainNode
  private breathOsc: AudioBufferSourceNode | null = null
  /** big-room echo for screams and wails */
  verb!: ConvolverNode
  /** real recorded screams, loaded from /public/audio if the files exist */
  screamClips: AudioBuffer[] = []

  start() {
    if (this.started) {
      this.ctx?.resume()
      return
    }
    const AC = window.AudioContext || (window as any).webkitAudioContext
    if (!AC) return
    const ctx = new AC()
    this.ctx = ctx
    this.started = true
    this.master = ctx.createGain()
    this.master.gain.value = this.enabled ? this.volume : 0
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -14
    this.master.connect(comp).connect(ctx.destination)
    this.sfx = ctx.createGain()
    this.sfx.connect(this.master)
    this.ambBus = ctx.createGain()
    this.ambBus.gain.value = 0
    this.ambBus.connect(this.master)

    const len = ctx.sampleRate * 3
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = this.noiseBuf.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1

    // generated impulse response: about 3 s of decaying noise, like a large stone hall
    const irLen = Math.floor(ctx.sampleRate * 3)
    const ir = ctx.createBuffer(2, irLen, ctx.sampleRate)
    for (let c = 0; c < 2; c++) {
      const ch = ir.getChannelData(c)
      for (let i = 0; i < irLen; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, 2.6)
    }
    this.verb = ctx.createConvolver()
    this.verb.buffer = ir
    const wet = ctx.createGain()
    wet.gain.value = 0.55
    this.verb.connect(wet).connect(this.master)

    this.loadScreams()
    this.buildWind()
    this.buildDrone()
    this.buildBuzz()
    this.buildBreath()
    this.heartLoop()
  }

  setEnabled(v: boolean) {
    this.enabled = v
    if (this.ctx) this.master.gain.setTargetAtTime(v ? this.volume : 0, this.ctx.currentTime, 0.1)
  }
  setVolume(v: number) {
    this.volume = v
    if (this.ctx && this.enabled) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.1)
  }
  /** 0 = silence, 1 = full mansion ambience */
  setAmbience(v: number) {
    if (this.ctx) this.ambBus.gain.setTargetAtTime(v, this.ctx.currentTime, 0.8)
  }
  setBuzz(v: number) {
    if (this.ctx) this.buzzGain.gain.setTargetAtTime(v * 0.05, this.ctx.currentTime, 0.3)
  }
  setBreath(v: number) {
    if (this.ctx) this.breathGain.gain.setTargetAtTime(v * 0.5, this.ctx.currentTime, 0.4)
  }
  setListener(pos: Vec, fwd: Vec) {
    if (!this.ctx) return
    const l = this.ctx.listener as any
    const t = this.ctx.currentTime
    if (l.positionX) {
      l.positionX.setTargetAtTime(pos.x, t, 0.05)
      l.positionY.setTargetAtTime(pos.y, t, 0.05)
      l.positionZ.setTargetAtTime(pos.z, t, 0.05)
      l.forwardX.setTargetAtTime(fwd.x, t, 0.05)
      l.forwardY.setTargetAtTime(fwd.y, t, 0.05)
      l.forwardZ.setTargetAtTime(fwd.z, t, 0.05)
      l.upX.value = 0
      l.upY.value = 1
      l.upZ.value = 0
    } else if (l.setPosition) {
      l.setPosition(pos.x, pos.y, pos.z)
      l.setOrientation(fwd.x, fwd.y, fwd.z, 0, 1, 0)
    }
  }

  private noise(loop = true) {
    const s = this.ctx!.createBufferSource()
    s.buffer = this.noiseBuf
    s.loop = loop
    if (loop) s.loopStart = Math.random()
    return s
  }

  private out(at?: Vec): AudioNode {
    if (!at) return this.sfx
    const p = this.ctx!.createPanner()
    p.panningModel = 'HRTF'
    p.distanceModel = 'inverse'
    p.refDistance = 2
    p.rolloffFactor = 1.2
    ;(p as any).positionX ? ((p as any).positionX.value = at.x, (p as any).positionY.value = at.y, (p as any).positionZ.value = at.z) : p.setPosition(at.x, at.y, at.z)
    p.connect(this.sfx)
    return p
  }

  private buildWind() {
    const ctx = this.ctx!
    const n = this.noise()
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 420
    bp.Q.value = 0.8
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 0.07
    const lfoG = ctx.createGain()
    lfoG.gain.value = 260
    lfo.connect(lfoG).connect(bp.frequency)
    this.windGain = ctx.createGain()
    this.windGain.gain.value = 0.22
    const lfo2 = ctx.createOscillator()
    lfo2.frequency.value = 0.13
    const lfo2G = ctx.createGain()
    lfo2G.gain.value = 0.1
    lfo2.connect(lfo2G).connect(this.windGain.gain)
    n.connect(bp).connect(this.windGain).connect(this.ambBus)
    n.start()
    lfo.start()
    lfo2.start()
  }

  private buildDrone() {
    const ctx = this.ctx!
    this.droneGain = ctx.createGain()
    this.droneGain.gain.value = 0.09
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 220
    for (const f of [43.6, 46.2, 65.4, 92.5]) {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = f
      o.detune.value = (Math.random() - 0.5) * 14
      o.connect(lp)
      o.start()
    }
    lp.connect(this.droneGain).connect(this.ambBus)
  }

  private buildBuzz() {
    const ctx = this.ctx!
    this.buzzGain = ctx.createGain()
    this.buzzGain.gain.value = 0
    const o = ctx.createOscillator()
    o.type = 'square'
    o.frequency.value = 100
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 900
    o.connect(lp).connect(this.buzzGain).connect(this.sfx)
    o.start()
  }

  private buildBreath() {
    const ctx = this.ctx!
    this.breathGain = ctx.createGain()
    this.breathGain.gain.value = 0
    const n = this.noise()
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 900
    bp.Q.value = 1.5
    const env = ctx.createGain()
    env.gain.value = 0
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 1.1
    const lg = ctx.createGain()
    lg.gain.value = 0.5
    lfo.connect(lg).connect(env.gain)
    n.connect(bp).connect(env).connect(this.breathGain).connect(this.sfx)
    n.start()
    lfo.start()
    this.breathOsc = n
  }

  private heartLoop() {
    const tick = () => {
      if (this.ctx && this.heartRate > 0 && this.heartVol > 0.01) {
        this.thump(this.heartVol)
        setTimeout(() => this.thump(this.heartVol * 0.7), 170)
      }
      const interval = this.heartRate > 0 ? 60000 / this.heartRate : 600
      this.heartTimer = window.setTimeout(tick, interval)
    }
    tick()
  }

  private thump(v: number) {
    const ctx = this.ctx!
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    o.frequency.setValueAtTime(70, t)
    o.frequency.exponentialRampToValueAtTime(38, t + 0.15)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(v * 0.9, t + 0.012)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22)
    o.connect(g).connect(this.sfx)
    o.start(t)
    o.stop(t + 0.25)
  }

  heartbeat(rate: number, vol: number) {
    this.heartRate = rate
    this.heartVol = vol
  }

  footstep(at?: Vec, heavy = 0.5, ghost = false) {
    if (!this.ctx) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const n = this.noise(false)
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = ghost ? 320 : 520 + Math.random() * 200
    bp.Q.value = 1.2
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.35 * heavy, t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12)
    n.connect(bp).connect(g).connect(this.out(at))
    n.start(t, Math.random() * 2, 0.2)
    // low knock of the floorboard
    const o = ctx.createOscillator()
    o.frequency.value = ghost ? 70 : 95 + Math.random() * 20
    const og = ctx.createGain()
    og.gain.setValueAtTime(0.25 * heavy, t)
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.09)
    o.connect(og).connect(this.out(at))
    o.start(t)
    o.stop(t + 0.1)
    if (Math.random() < 0.12) this.creak(at, 0.25, 0.35)
  }

  creak(at?: Vec, vol = 0.5, dur = 1.4) {
    if (!this.ctx) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    o.type = 'sawtooth'
    const f0 = 90 + Math.random() * 60
    o.frequency.setValueAtTime(f0, t)
    o.frequency.linearRampToValueAtTime(f0 * (1.4 + Math.random()), t + dur * 0.6)
    o.frequency.linearRampToValueAtTime(f0 * 0.9, t + dur)
    // stick-slip modulation makes it sound like an old hinge
    const am = ctx.createOscillator()
    am.type = 'square'
    am.frequency.value = 18 + Math.random() * 14
    const amg = ctx.createGain()
    amg.gain.value = 0.5
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(vol * 0.35, t + 0.08)
    g.gain.setValueAtTime(vol * 0.35, t + dur * 0.8)
    g.gain.linearRampToValueAtTime(0, t + dur)
    am.connect(amg).connect(g.gain)
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 1100
    bp.Q.value = 3
    o.connect(bp).connect(g).connect(this.out(at))
    o.start(t)
    am.start(t)
    o.stop(t + dur + 0.05)
    am.stop(t + dur + 0.05)
  }

  slam(at?: Vec) {
    if (!this.ctx) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const n = this.noise(false)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 700
    const g = ctx.createGain()
    g.gain.setValueAtTime(1, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.6)
    n.connect(lp).connect(g).connect(this.out(at))
    n.start(t, 0, 0.7)
    const o = ctx.createOscillator()
    o.frequency.setValueAtTime(80, t)
    o.frequency.exponentialRampToValueAtTime(40, t + 0.3)
    const og = ctx.createGain()
    og.gain.setValueAtTime(0.8, t)
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.4)
    o.connect(og).connect(this.out(at))
    o.start(t)
    o.stop(t + 0.45)
  }

  thunder(vol = 0.8) {
    if (!this.ctx) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const n = this.noise(false)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(900, t)
    lp.frequency.exponentialRampToValueAtTime(90, t + 3)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(vol, t + 0.05)
    g.gain.exponentialRampToValueAtTime(vol * 0.4, t + 0.6)
    g.gain.exponentialRampToValueAtTime(0.001, t + 3.5)
    n.connect(lp).connect(g).connect(this.sfx)
    n.start(t, 0, 3.6)
  }

  whisper(at?: Vec, vol = 0.4) {
    if (!this.ctx) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const dur = 1.6 + Math.random() * 1.6
    const n = this.noise(false)
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 6
    // formant sweeps imitate unvoiced syllables
    for (let i = 0; i < 8; i++) {
      bp.frequency.setValueAtTime(1200 + Math.random() * 2400, t + (i * dur) / 8)
    }
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    for (let i = 0; i < 8; i++) {
      g.gain.linearRampToValueAtTime(vol * (0.3 + Math.random() * 0.7), t + (i + 0.5) * (dur / 8))
      g.gain.linearRampToValueAtTime(vol * 0.05, t + (i + 1) * (dur / 8))
    }
    g.gain.linearRampToValueAtTime(0, t + dur)
    n.connect(bp).connect(g).connect(this.out(at))
    n.start(t, Math.random(), dur + 0.1)
  }

  sting(vol = 0.7) {
    if (!this.ctx) return
    const ctx = this.ctx
    const t = ctx.currentTime
    for (const f of [311, 330, 466, 494, 659]) {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.setValueAtTime(f, t)
      o.frequency.linearRampToValueAtTime(f * 0.94, t + 1.5)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(vol * 0.12, t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.6)
      o.connect(g).connect(this.sfx)
      o.start(t)
      o.stop(t + 1.7)
    }
    this.slam()
  }

  /** air rushing past: the ghost flying by */
  whoosh(at?: Vec, vol = 0.5, dur = 1.4) {
    if (!this.ctx) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const n = this.noise(false)
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 1.4
    bp.frequency.setValueAtTime(250, t)
    bp.frequency.exponentialRampToValueAtTime(1600, t + dur * 0.55)
    bp.frequency.exponentialRampToValueAtTime(300, t + dur)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(vol, t + dur * 0.5)
    g.gain.linearRampToValueAtTime(0, t + dur)
    n.connect(bp).connect(g).connect(this.out(at))
    n.start(t, Math.random(), dur + 0.1)
  }

  /** bat squeaks and wing flutter */
  bats(at?: Vec, vol = 0.35) {
    if (!this.ctx) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const out = this.out(at)
    for (let i = 0; i < 5; i++) {
      const st = t + Math.random() * 0.9
      const o = ctx.createOscillator()
      o.type = 'sine'
      o.frequency.setValueAtTime(5200 + Math.random() * 2500, st)
      o.frequency.exponentialRampToValueAtTime(3000 + Math.random() * 900, st + 0.07)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0, st)
      g.gain.linearRampToValueAtTime(vol * 0.25, st + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.08)
      o.connect(g).connect(out)
      o.start(st)
      o.stop(st + 0.1)
    }
    // flutter: noise chopped at wing-beat rate
    const n = this.noise(false)
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 900
    bp.Q.value = 0.8
    const g = ctx.createGain()
    g.gain.value = 0
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 14
    const lg = ctx.createGain()
    lg.gain.value = vol * 0.35
    lfo.connect(lg).connect(g.gain)
    n.connect(bp).connect(g).connect(out)
    n.start(t, Math.random(), 1.3)
    lfo.start(t)
    lfo.stop(t + 1.3)
  }

  scrape(at?: Vec) {
    if (!this.ctx) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const n = this.noise(false)
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(300, t)
    bp.frequency.linearRampToValueAtTime(700, t + 0.6)
    bp.Q.value = 4
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.5, t + 0.05)
    g.gain.linearRampToValueAtTime(0, t + 0.7)
    n.connect(bp).connect(g).connect(this.out(at))
    n.start(t, 0, 0.8)
  }

  spark(at?: Vec) {
    if (!this.ctx) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const n = this.noise(false)
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 3000
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.3, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15)
    n.connect(hp).connect(g).connect(this.out(at))
    n.start(t, 0, 0.2)
  }

  /** Loads real scream recordings if they are in public/audio (scream.mp3, scream2.mp3, scream3.mp3).
   *  Missing files are skipped; the synthesised scream is used when none load. */
  private loadScreams() {
    const ctx = this.ctx!
    for (const name of ['scream.mp3', 'scream2.mp3', 'scream3.mp3', 'scream.wav', 'scream.ogg']) {
      fetch('/audio/' + name)
        .then((r) => (r.ok && !(r.headers.get('content-type') || '').includes('text/html') ? r.arrayBuffer() : Promise.reject()))
        .then((b) => ctx.decodeAudioData(b))
        .then((buf) => this.screamClips.push(buf))
        .catch(() => {})
    }
  }

  private playClip(buf: AudioBuffer, at: Vec | undefined, vol: number, far: boolean) {
    const ctx = this.ctx!
    const src = ctx.createBufferSource()
    src.buffer = buf
    src.playbackRate.value = 0.96 + Math.random() * 0.08
    const g = ctx.createGain()
    g.gain.value = vol * 1.4
    src.connect(g)
    let tail: AudioNode = g
    if (far) {
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 1300
      g.connect(lp)
      tail = lp
      const dry = ctx.createGain()
      dry.gain.value = 0.3
      tail.connect(dry).connect(this.out(at))
      tail.connect(this.verb)
    } else {
      tail.connect(this.out(at))
      const send = ctx.createGain()
      send.gain.value = 0.35
      tail.connect(send).connect(this.verb)
    }
    src.start()
  }

  /** a girl's scream, synthesised: a rough, rising voice through "aah" formants, with breath and echo.
   *  far = heard from another room (muffled, quieter, more echo). */
  scream(at?: Vec, vol = 0.8, far = false) {
    if (!this.ctx) return
    if (this.screamClips.length) {
      return this.playClip(this.screamClips[Math.floor(Math.random() * this.screamClips.length)], at, vol, far)
    }
    const ctx = this.ctx
    const t = ctx.currentTime + 0.01
    const dur = far ? 1.9 : 1.5 + Math.random() * 0.4
    const base = 820 + Math.random() * 160
    const bus = ctx.createGain()
    bus.gain.setValueAtTime(0, t)
    bus.gain.linearRampToValueAtTime(vol, t + 0.07)
    bus.gain.setValueAtTime(vol, t + dur * 0.55)
    bus.gain.linearRampToValueAtTime(vol * 0.75, t + dur * 0.8)
    bus.gain.exponentialRampToValueAtTime(0.001, t + dur)
    // roughness: soft clipping makes the voice strained
    const shaper = ctx.createWaveShaper()
    const curve = new Float32Array(1024)
    for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 3.2) }
    shaper.curve = curve
    // "aah" formants
    const formants: [number, number, number][] = [[950, 6, 1], [1500, 8, 0.7], [2900, 10, 0.45], [3800, 12, 0.25]]
    const voiceIn = ctx.createGain()
    voiceIn.gain.value = 0.5
    voiceIn.connect(shaper)
    const mix = ctx.createGain()
    for (const [f, q, g] of formants) {
      const bp = ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = f
      bp.Q.value = q
      const gg = ctx.createGain()
      gg.gain.value = g * 3
      shaper.connect(bp).connect(gg).connect(mix)
    }
    // two slightly detuned vocal folds with a shaky, panicked vibrato
    for (const det of [1, 1.012]) {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      const f = o.frequency
      f.setValueAtTime(base * 0.72 * det, t)
      f.exponentialRampToValueAtTime(base * 1.35 * det, t + 0.18)
      f.linearRampToValueAtTime(base * 1.5 * det, t + dur * 0.6)
      f.exponentialRampToValueAtTime(base * 0.9 * det, t + dur)
      const vib = ctx.createOscillator()
      vib.frequency.setValueAtTime(5.5, t)
      vib.frequency.linearRampToValueAtTime(8.5, t + dur)
      const vg = ctx.createGain()
      vg.gain.setValueAtTime(base * 0.01, t)
      vg.gain.linearRampToValueAtTime(base * 0.05, t + dur)
      vib.connect(vg).connect(f)
      // random jitter, like a cracking voice
      const jit = this.noise(false)
      const jlp = ctx.createBiquadFilter()
      jlp.type = 'lowpass'
      jlp.frequency.value = 30
      const jg = ctx.createGain()
      jg.gain.value = base * 0.12
      jit.connect(jlp).connect(jg).connect(f)
      o.connect(voiceIn)
      o.start(t); vib.start(t); jit.start(t, Math.random(), dur + 0.1)
      o.stop(t + dur + 0.05); vib.stop(t + dur + 0.05)
    }
    // breath through the scream
    const br = this.noise(false)
    const bhp = ctx.createBiquadFilter()
    bhp.type = 'bandpass'
    bhp.frequency.value = 3200
    bhp.Q.value = 0.8
    const bg = ctx.createGain()
    bg.gain.value = 0.35
    br.connect(bhp).connect(bg).connect(mix)
    br.start(t, Math.random(), dur + 0.1)
    mix.connect(bus)
    let tail: AudioNode = bus
    if (far) {
      // through walls: muffled and mostly echo
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 1300
      bus.connect(lp)
      tail = lp
      const dry = ctx.createGain()
      dry.gain.value = 0.25
      tail.connect(dry).connect(this.out(at))
      tail.connect(this.verb)
    } else {
      tail.connect(this.out(at))
      const send = ctx.createGain()
      send.gain.value = 0.5
      tail.connect(send).connect(this.verb)
    }
  }

  /** the ghost's low, breathy wail ("oooh"), drifting in pitch */
  wail(at?: Vec, vol = 0.5) {
    if (!this.ctx) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const dur = 3 + Math.random() * 1.5
    const f0 = 330 + Math.random() * 60
    const mix = ctx.createGain()
    mix.gain.setValueAtTime(0, t)
    mix.gain.linearRampToValueAtTime(vol, t + 0.9)
    mix.gain.linearRampToValueAtTime(vol * 0.6, t + dur * 0.7)
    mix.gain.linearRampToValueAtTime(0, t + dur)
    for (const det of [1, 1.006, 0.497]) {
      const o = ctx.createOscillator()
      o.type = 'triangle'
      o.frequency.setValueAtTime(f0 * det, t)
      o.frequency.linearRampToValueAtTime(f0 * 1.25 * det, t + dur * 0.4)
      o.frequency.linearRampToValueAtTime(f0 * 0.78 * det, t + dur)
      const vib = ctx.createOscillator()
      vib.frequency.value = 4.2
      const vg = ctx.createGain()
      vg.gain.value = f0 * 0.018
      vib.connect(vg).connect(o.frequency)
      const g = ctx.createGain()
      g.gain.value = det < 1 ? 0.25 : 0.4
      o.connect(g).connect(mix)
      o.start(t); vib.start(t); o.stop(t + dur + 0.1); vib.stop(t + dur + 0.1)
    }
    const br = this.noise(false)
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 700
    bp.Q.value = 2
    const bg = ctx.createGain()
    bg.gain.value = 0.5
    br.connect(bp).connect(bg).connect(mix)
    br.start(t, Math.random(), dur + 0.1)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 1400
    mix.connect(lp)
    lp.connect(this.out(at))
    lp.connect(this.verb)
  }

  /** harsh string screech for jump scares */
  screech(vol = 0.7) {
    if (!this.ctx) return
    const ctx = this.ctx
    const t = ctx.currentTime
    for (const f of [1760, 1865, 2093, 2217]) {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.setValueAtTime(f, t)
      o.frequency.linearRampToValueAtTime(f * 1.03, t + 0.9)
      const lfo = ctx.createOscillator()
      lfo.frequency.value = 11 + Math.random() * 4
      const lg = ctx.createGain()
      lg.gain.value = f * 0.012
      lfo.connect(lg).connect(o.frequency)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(vol * 0.09, t + 0.015)
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.1)
      o.connect(g).connect(this.sfx)
      g.connect(this.verb)
      o.start(t); lfo.start(t); o.stop(t + 1.2); lfo.stop(t + 1.2)
    }
    // low hit underneath
    const o = ctx.createOscillator()
    o.type = 'sine'
    o.frequency.setValueAtTime(90, t)
    o.frequency.exponentialRampToValueAtTime(35, t + 0.8)
    const g = ctx.createGain()
    g.gain.setValueAtTime(vol * 0.9, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.9)
    o.connect(g).connect(this.sfx)
    o.start(t); o.stop(t + 1)
  }

  chime() {
    if (!this.ctx) return
    const ctx = this.ctx
    const t = ctx.currentTime
    ;[392, 466, 587].forEach((f, i) => {
      const o = ctx.createOscillator()
      o.type = 'sine'
      o.frequency.value = f
      const g = ctx.createGain()
      g.gain.setValueAtTime(0, t + i * 0.12)
      g.gain.linearRampToValueAtTime(0.12, t + i * 0.12 + 0.02)
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.12 + 1.6)
      o.connect(g).connect(this.sfx)
      o.start(t + i * 0.12)
      o.stop(t + i * 0.12 + 1.7)
    })
  }
}

export const audio = new AudioEngine()
