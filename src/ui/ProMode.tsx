import { profile, rooms } from '../data/resume'
import { AboutBlock, AllSkills, ExperienceBlock, ProjectBlock, AchievementBlock, EducationBlock, ResumeButtons, ContactLinks, ContactForm } from './Content'
import { experience, projects, achievements, education } from '../data/resume'

const sections = [
  ['about', 'About'],
  ['skills', 'Skills'],
  ['experience', 'Experience'],
  ['projects', 'Projects'],
  ['achievements', 'Achievements'],
  ['education', 'Education'],
  ['resume', 'Resume'],
  ['contact', 'Contact'],
] as const

export function ProMode({ onHorror }: { onHorror: () => void }) {
  return (
    <div className="pro">
      <a className="skip-link" href="#about">
        Skip to content
      </a>
      <header className="pro-head">
        <div className="pro-id">
          <strong>{profile.name}</strong>
          <span>{profile.titleLine}</span>
        </div>
        <nav aria-label="Sections">
          {sections.map(([id, label]) => (
            <a key={id} href={'#' + id}>
              {label}
            </a>
          ))}
        </nav>
        <div className="pro-social" aria-label="Profiles">
          <a href={profile.links.linkedin} target="_blank" rel="noopener noreferrer">LinkedIn</a>
          <a href={profile.links.github} target="_blank" rel="noopener noreferrer">GitHub</a>
          <a href={profile.links.leetcode} target="_blank" rel="noopener noreferrer">LeetCode</a>
        </div>
        <button className="btn dark" onClick={onHorror}>
          Enter horror mode
        </button>
      </header>
      <main>
        <section className="pro-hero" id="top">
          <div>
            <p className="eyebrow">Final-year B.Tech CSE · {profile.location}</p>
            <h1>{profile.name}</h1>
            <p className="pro-title">{profile.titleLine}</p>
            <p className="pro-lede">Flutter, Kotlin Android, FastAPI, Firebase and AI / LLM automations. Seeking a full-time Software Engineer / Mobile App Developer role.</p>
            <ContactLinks compact />
          </div>
          {profile.proPhoto ? (
            <img className="pro-headshot" src={profile.proPhoto} alt="Richa Kumari" />
          ) : (
            <div className="pro-monogram" aria-hidden="true">
              RK
            </div>
          )}
        </section>
        <section id="about">
          <h2>About</h2>
          <AboutBlock />
        </section>
        <section id="skills">
          <h2>Technical Skills</h2>
          <AllSkills />
        </section>
        <section id="experience">
          <h2>Experience</h2>
          {experience.map((e) => (
            <ExperienceBlock key={e.id} id={e.id} />
          ))}
        </section>
        <section id="projects">
          <h2>Projects</h2>
          <div className="grid">
            {projects.map((p) => (
              <ProjectBlock key={p.id} id={p.id} />
            ))}
          </div>
        </section>
        <section id="achievements">
          <h2>Achievements</h2>
          <div className="grid">
            {achievements.map((a) => (
              <AchievementBlock key={a.id} id={a.id} />
            ))}
          </div>
        </section>
        <section id="education">
          <h2>Education</h2>
          {education.map((e) => (
            <EducationBlock key={e.id} id={e.id} />
          ))}
        </section>
        <section id="resume">
          <h2>Resume</h2>
          <ResumeButtons />
        </section>
        <section id="contact">
          <h2>Contact</h2>
          <p>
            Email: <a href={`mailto:${profile.email}`}>{profile.email}</a>
          </p>
          <ContactLinks compact />
          <ContactForm />
        </section>
      </main>
      <footer className="pro-foot">
        <span>
          {profile.name} · {rooms.length} rooms in the haunted version of this portfolio
        </span>
        <button className="btn dark" onClick={onHorror}>
          Enter horror mode
        </button>
      </footer>
    </div>
  )
}
