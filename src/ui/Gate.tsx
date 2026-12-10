import { useGame } from '../state/store'
import { unlockAudio } from './Menus'
import { MansionArt } from './MansionArt'

export function hasWebGL() {
  try {
    const c = document.createElement('canvas')
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')))
  } catch {
    return false
  }
}

export function Gate({ onStart, onPro }: { onStart: () => void; onPro: () => void }) {
  const setSetting = useGame((s) => s.setSetting)
  const webgl = hasWebGL()
  const begin = (sound: boolean) => {
    setSetting('sound', sound)
    unlockAudio()
    onStart()
  }
  return (
    <div className="gate">
      <MansionArt className="gate-art" />
      <div className="gate-inner">
        <p className="gate-kicker">A playable portfolio</p>
        <h1 className="gate-title">RICHA KUMARI</h1>
        <p className="gate-sub">Software Developer · Flutter · Kotlin Android</p>
        {webgl ? (
          <>
            <p className="gate-warn">Contains darkness, sudden sounds and optional non-graphic jump scares. Headphones recommended.</p>
            <div className="btn-row center">
              <button className="btn cine primary" autoFocus onClick={() => begin(true)}>
                Begin with sound
              </button>
              <button className="btn cine" onClick={() => begin(false)}>
                Begin silently
              </button>
            </div>
          </>
        ) : (
          <p className="gate-warn">Your browser can’t run 3D graphics (WebGL is off or unsupported), so the haunted mansion is unavailable. The full portfolio is still here.</p>
        )}
        <button className="btn cine pro-btn" onClick={onPro}>
          Professional Mode
        </button>
      </div>
    </div>
  )
}
