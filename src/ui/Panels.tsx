import { useEffect, useRef } from 'react'
import { useGame } from '../state/store'
import { rooms, skills, experience, projects, achievements, education, profile } from '../data/resume'
import { AboutBlock, SkillGroupBlock, ExperienceBlock, ProjectBlock, AchievementBlock, EducationBlock, ResumeButtons, AllSkills } from './Content'

function body(room: number, item: string) {
  if (room === 1) {
    return item === 'mirror' ? (
      <>
        <p className="lead">The glass shows a girl holding a flashlight. For a moment, something pale stands behind her.</p>
        {profile.photoCutout && (
          <div className="mirror-photo">
            <img src={profile.photoCutout} alt="Richa Kumari" />
          </div>
        )}
        <p className="lead">
          <strong>{profile.name}</strong> — {profile.titleLine}
        </p>
        <AboutBlock />
      </>
    ) : (
      <>
        <p className="lead diary">Dear diary — I remember now. My name is {profile.name}…</p>
        <AboutBlock />
        <p className="small">
          Based in {profile.location}. {education[0].title}, {education[0].school}.
        </p>
      </>
    )
  }
  if (room === 2) {
    return (
      <>
        <SkillGroupBlock id={item} />
        <details className="more">
          <summary>Show every skill</summary>
          <AllSkills />
        </details>
      </>
    )
  }
  if (room === 3) return <ExperienceBlock id={item} />
  if (room === 4) return <ProjectBlock id={item} />
  if (room === 5) return <AchievementBlock id={item} />
  if (room === 6) return <EducationBlock id={item} />
  if (room === 7)
    return (
      <>
        <p className="lead">The chest groans open. Inside, a single document glows red — her resume.</p>
        <ResumeButtons />
      </>
    )
  return null
}

function title(room: number, item: string) {
  if (room === 2) return skills.find((s) => s.id === item)?.title
  if (room === 3) return experience.find((s) => s.id === item)?.company
  if (room === 4) return projects.find((s) => s.id === item)?.name
  if (room === 5) return achievements.find((s) => s.id === item)?.title
  if (room === 6) return education.find((s) => s.id === item)?.title
  if (room === 1) return item === 'mirror' ? 'The Mirror' : 'The Diary'
  if (room === 7) return 'The Cursed Resume'
  return ''
}

export function Panels() {
  const panel = useGame((s) => s.panel)
  const close = useGame((s) => s.closePanel)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (panel) ref.current?.focus()
  }, [panel])
  if (!panel) return null
  const info = rooms.find((r) => r.id === panel.room)!
  return (
    <div className="panel-backdrop" onClick={close}>
      <div
        className={`panel room-${panel.room}`}
        style={{ ['--theme' as any]: info.theme }}
        role="dialog"
        aria-modal="true"
        aria-label={title(panel.room, panel.item)}
        tabIndex={-1}
        ref={ref}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel-kicker">
          ROOM {info.code} · {info.name.toUpperCase()} · {info.section}
        </div>
        <h2 className="panel-title">{title(panel.room, panel.item)}</h2>
        <div className="panel-body">{body(panel.room, panel.item)}</div>
        <button className="btn panel-close" onClick={close} autoFocus>
          Close <kbd>Esc</kbd>
        </button>
      </div>
    </div>
  )
}
