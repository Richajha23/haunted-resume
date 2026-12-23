import { useEffect, useState } from 'react'
import { useGame } from '../state/store'
import { profile } from '../data/resume'
import { ContactLinks, ContactForm } from './Content'
import { Survived } from './Finale'
import { audio } from '../game/audio'

export function Ending({ onReturn, onPro }: { onReturn: () => void; onPro: () => void }) {
  const discovered = useGame((s) => s.discovered)
  const seals = useGame((s) => s.seals)
  const [stage, setStage] = useState(0)
  const [form, setForm] = useState(false)
  useEffect(() => {
    audio.heartbeat(0, 0)
    audio.setAmbience(0)
    audio.setSpace('open')
    audio.bed('chase', 0, 1)
    audio.bed('peace', 0.8, 2)
    const a = setTimeout(() => setStage(1), 60)
    const b = setTimeout(() => setStage(2), 1100)
    return () => {
      ;[a, b].forEach(clearTimeout)
      audio.bed('peace', 0, 2)
    }
  }, [])
  return (
    <div className="ending">
      <div className="moon" />
      <div className={'end-inner s' + stage}>
        <Survived />
        <h2 className="end-name">{profile.name.toUpperCase()}</h2>
        <p className="end-role">{profile.shortTitle}</p>
        <p className="end-quote">“Thank you for finding me. Now let’s build something extraordinary together.”</p>
        <p className="small">Seals broken: {seals.length} / 7 · Rooms explored: {discovered.length} / 8</p>
        <ContactLinks />
        <div className="btn-row center">
          <button className="btn" onClick={() => setForm((v) => !v)}>
            Contact Me
          </button>
          <button className="btn" onClick={onReturn}>
            Return to Mansion
          </button>
          <button className="btn" onClick={onPro}>
            Professional Mode
          </button>
        </div>
        {form && <ContactForm />}
      </div>
    </div>
  )
}
