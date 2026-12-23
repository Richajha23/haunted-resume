import { useState } from 'react'
import { useGame, Settings as S } from '../state/store'
import { audio } from '../game/audio'
import { RoomGuide } from './RoomGuide'

function Toggle({ k, label, hint }: { k: keyof S; label: string; hint?: string }) {
  const v = useGame((s) => s.settings[k]) as boolean
  const set = useGame((s) => s.setSetting)
  return (
    <label className="row">
      <span>
        {label}
        {hint && <em>{hint}</em>}
      </span>
      <input type="checkbox" checked={v} onChange={(e) => set(k, e.target.checked as any)} />
    </label>
  )
}

function Choice<T extends string>({ k, label, options }: { k: keyof S; label: string; options: [T, string][] }) {
  const v = useGame((s) => s.settings[k]) as string
  const set = useGame((s) => s.setSetting)
  return (
    <div className="row">
      <span>{label}</span>
      <div className="seg" role="radiogroup" aria-label={label}>
        {options.map(([val, name]) => (
          <button key={val} role="radio" aria-checked={v === val} className={v === val ? 'on' : ''} onClick={() => set(k, val as any)}>
            {name}
          </button>
        ))}
      </div>
    </div>
  )
}

function Slider({ k, label, min, max, step }: { k: keyof S; label: string; min: number; max: number; step: number }) {
  const v = useGame((s) => s.settings[k]) as number
  const set = useGame((s) => s.setSetting)
  return (
    <label className="row">
      <span>
        {label} <em>{Math.round(v * 100)}%</em>
      </span>
      <input type="range" min={min} max={max} step={step} value={v} onChange={(e) => set(k, Number(e.target.value) as any)} />
    </label>
  )
}

export function SettingsPanel({ onClose }: { onClose: () => void }) {
  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen?.()
    else document.documentElement.requestFullscreen?.().catch(() => {})
  }
  return (
    <div className="overlay" onClick={onClose}>
      <div className="settings" role="dialog" aria-modal="true" aria-label="Settings" onClick={(e) => e.stopPropagation()}>
        <h2>Settings</h2>
        <h4>Graphics</h4>
        <Choice k="graphics" label="Quality" options={[['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]} />
        <Slider k="brightness" label="Brightness" min={0.6} max={1.8} step={0.05} />
        <Toggle k="reducedMotion" label="Reduced motion" hint="no shake, calmer intro" />
        <h4>Horror</h4>
        <Choice
          k="intensity"
          label="Horror intensity"
          options={[
            ['low', 'Low'],
            ['normal', 'Normal'],
            ['extreme', 'Extreme'],
          ]}
        />
        <p className="small">Low: atmosphere only, no chases · Normal: shadows, sightings, occasional chases · Extreme: more events and jump scares.</p>
        <Toggle k="blood" label="Blood effects" />
        <Toggle k="jumpScares" label="Jump scares" hint="off: no sudden loud sounds, nothing leaps at you" />
        <Toggle k="chases" label="Ghost chases" />
        <h4>Sound & controls</h4>
        <Toggle k="sound" label="Sound" hint="turn off to mute everything" />
        <Slider k="volume" label="Volume" min={0} max={1} step={0.05} />
        <Slider k="sensitivity" label="Camera sensitivity" min={0.3} max={2.5} step={0.05} />
        <Toggle k="firstPerson" label="First-person camera (hide your avatar)" hint="(V)" />
        <Toggle k="clickToMove" label="Click / tap the floor to walk" />
        <div className="btn-row">
          <button className="btn" onClick={toggleFull}>
            Toggle full screen
          </button>
          <button className="btn primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  )
}

export function PauseMenu({ onPro, onQuit }: { onPro: () => void; onQuit: () => void }) {
  const paused = useGame((s) => s.paused)
  const settingsOpen = useGame((s) => s.settingsOpen)
  const g = useGame.getState
  if (!paused || settingsOpen) return null
  return (
    <div className="overlay">
      <div className="pause" role="dialog" aria-modal="true" aria-label="Paused">
        <h2 className="blood-title small-title">PAUSED</h2>
        <RoomGuide />
        <button className="btn primary" autoFocus onClick={() => g().setPaused(false)}>
          Resume
        </button>
        <button className="btn" onClick={() => {
            g().setPaused(false)
            g().setMapOpen(true)
          }}>
          Mansion map
        </button>
        <button className="btn" onClick={() => g().setSettingsOpen(true)}>
          Settings
        </button>
        <button className="btn" onClick={onPro}>
          Professional mode
        </button>
        <button
          className="btn"
          onClick={() => {
            g().restart()
            onQuit()
          }}
        >
          Restart experience
        </button>
        <button className="btn" onClick={onQuit}>
          Back to title
        </button>
      </div>
    </div>
  )
}

export function unlockAudio() {
  audio.start()
  const s = useGame.getState().settings
  audio.setEnabled(s.sound)
  audio.setVolume(s.volume)
}

export function GuideCard() {
  const [open, setOpen] = useState(() => !sessionStorage.getItem('hr-guide'))
  if (!open) return null
  const close = () => {
    sessionStorage.setItem('hr-guide', '1')
    setOpen(false)
  }
  return (
    <div className="overlay guide-overlay">
      <div className="guide" role="dialog" aria-modal="true" aria-label="How this portfolio works">
        <h2>How this portfolio works</h2>
        <p><b>Richa Kumari is trapped in this mansion</b>, chained in the final hall behind 7 seals. Each room along the corridor holds one part of her resume. <b>Read a glowing memory in each room (01–07) to break a seal</b>, then free her and walk her out through the front door. The ghost will try to take her back.</p>
        <RoomGuide />
        <p className="small">Move: WASD or arrows (joystick on phones) · Look: drag the mouse · Run: Shift · Flashlight: F · Map: M (pick a room and your character walks there) · Stuck? Press H or the HINT button · Pause: Esc. Walk up to anything that glows and press E (or click / tap it). The ghost never attacks while you are reading.</p>
        <div className="btn-row center">
          <button className="btn primary" autoFocus onClick={close}>
            Start exploring
          </button>
        </div>
      </div>
    </div>
  )
}
