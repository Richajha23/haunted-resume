import { lazy, Suspense, useEffect, useState } from 'react'
import { useGame } from './state/store'
import { Gate } from './ui/Gate'
import { Intro } from './ui/Intro'
import { Hud, Notice, MapOverlay, Scare, MobileControls } from './ui/Hud'
import { Panels } from './ui/Panels'
import { PauseMenu, SettingsPanel, unlockAudio, GuideCard } from './ui/Menus'
import { Ending } from './ui/Ending'
import { Finale } from './ui/Finale'
import { ProMode } from './ui/ProMode'
import { isTouch } from './state/store'
import { audio } from './game/audio'
import { rt } from './game/runtime'

// The 3D game is code-split so the intro and Professional Mode load instantly.
const loadGame = () => import('./game/Game')
const Game = lazy(loadGame)

function Loader() {
  const loaded = useGame((s) => s.loaded)
  const [p, setP] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setP((x) => Math.max(x, Math.min(99, 4 + rt.load * 45 + rt.prepared * 50))), 120)
    return () => clearInterval(id)
  }, [])
  if (loaded) return null
  return (
    <div className="loader" role="progressbar" aria-valuenow={Math.round(p)} aria-valuemin={0} aria-valuemax={100}>
      <p>Opening the mansion doors…</p>
      <div className="bar">
        <span style={{ width: p + '%' }} />
      </div>
    </div>
  )
}

export default function App() {
  const phase = useGame((s) => s.phase)
  const setPhase = useGame((s) => s.setPhase)
  const settingsOpen = useGame((s) => s.settingsOpen)
  const setSettingsOpen = useGame((s) => s.setSettingsOpen)
  const [fade, setFade] = useState(false)
  const filming = useGame((s) => s.finale > 0)

  const goPro = () => {
    const g = useGame.getState()
    g.setPaused(false)
    g.closePanel()
    g.setMapOpen(false)
    setPhase('pro')
    window.scrollTo(0, 0)
  }
  const enter = () => {
    unlockAudio()
    audio.creak(undefined, 0.8, 2.4)
    setFade(true)
    setTimeout(() => {
      useGame.getState().setLoaded(false)
      setPhase('game')
      setFade(false)
    }, 1400)
  }
  const toTitle = () => {
    const g = useGame.getState()
    g.setPaused(false)
    rt.keys.clear()
    setPhase('intro')
  }

  useEffect(() => {
    document.body.classList.toggle('pro-body', phase === 'pro')
    // fetch the mansion while the opening plays
    if (phase === 'intro') loadGame().catch(() => {})
  }, [phase])

  return (
    <>
      {phase === 'gate' && <Gate onStart={() => setPhase('intro')} onPro={goPro} />}
      {phase === 'intro' && <Intro onEnter={enter} onPro={goPro} onSettings={() => setSettingsOpen(true)} />}
      {phase === 'game' && (
        <div className={'game-root' + (filming ? ' filming' : '')}>
          <Suspense fallback={null}>
            <Game />
          </Suspense>
          <Loader />
          <Hud onPro={goPro} />
          {isTouch && <MobileControls />}
          <Notice />
          <Panels />
          <MapOverlay />
          <Scare />
          <PauseMenu onPro={goPro} onQuit={toTitle} />
          <GuideCard />
          <Finale />
          <div className="vignette-red" />
        </div>
      )}
      {phase === 'ending' && <Ending onReturn={() => enter()} onPro={goPro} />}
      {phase === 'pro' && (
        <ProMode
          onHorror={() => {
            unlockAudio()
            setPhase('intro')
          }}
        />
      )}
      {settingsOpen && <SettingsPanel onClose={() => setSettingsOpen(false)} />}
      <div className={'fade-black' + (fade ? ' on' : '')} />
    </>
  )
}
