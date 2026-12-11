import { useState } from 'react'
import { profile, about, skills, experience, projects, achievements, education } from '../data/resume'

// Shared, plain-HTML renderers for resume content. Used by the in-game panels and by
// Professional Mode, so both always show the same, accurate information.

export function printResume() {
  const iframe = document.createElement('iframe')
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  iframe.src = profile.resumePdf
  document.body.appendChild(iframe)
  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    } catch {
      window.open(profile.resumePdf, '_blank', 'noopener')
    }
    setTimeout(() => iframe.remove(), 60000)
  }
}

export function ResumeButtons() {
  return (
    <div className="btn-row">
      <a className="btn" href={profile.resumePdf} target="_blank" rel="noopener">
        View Resume
      </a>
      <a className="btn primary" href={profile.resumePdf} download="Richa_Kumari_Resume.pdf">
        Download Resume
      </a>
      <button className="btn" onClick={printResume}>
        Print Resume
      </button>
    </div>
  )
}

export function AboutBlock() {
  return (
    <div className="about">
      {about.paragraphs.map((p, i) => (
        <p key={i}>{p}</p>
      ))}
    </div>
  )
}

export function SkillGroupBlock({ id }: { id: string }) {
  const g = skills.find((s) => s.id === id)!
  return (
    <div>
      <h3>{g.title}</h3>
      <ul className="chips">
        {g.items.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
    </div>
  )
}

export function AllSkills() {
  return (
    <div className="skill-grid">
      {skills.map((g) => (
        <SkillGroupBlock key={g.id} id={g.id} />
      ))}
    </div>
  )
}

export function ExperienceBlock({ id }: { id: string }) {
  const e = experience.find((x) => x.id === id)!
  return (
    <article className="exp">
      <h3>{e.role}</h3>
      <div className="meta">
        <strong>{e.company}</strong> · {e.mode} · {e.dates}
      </div>
      <ul>
        {e.points.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </article>
  )
}

export function ProjectBlock({ id }: { id: string }) {
  const p = projects.find((x) => x.id === id)!
  return (
    <article className="proj">
      <h3>{p.name}</h3>
      <div className="meta">{p.tagline}</div>
      <ul className="chips">
        {p.stack.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
      <ul>
        {p.points.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
      {(p.github || p.demo) && (
        <div className="btn-row">
          {p.github && (
            <a className="btn" href={p.github} target="_blank" rel="noopener">
              GitHub
            </a>
          )}
          {p.demo && (
            <a className="btn" href={p.demo} target="_blank" rel="noopener">
              Live demo
            </a>
          )}
        </div>
      )}
    </article>
  )
}

export function AchievementBlock({ id }: { id: string }) {
  const a = achievements.find((x) => x.id === id)!
  return (
    <article>
      <h3>{a.title}</h3>
      <p>{a.detail}</p>
    </article>
  )
}

export function EducationBlock({ id }: { id: string }) {
  const e = education.find((x) => x.id === id)!
  return (
    <article className="edu">
      <h3>{e.title}</h3>
      <div className="meta">
        {e.school} · {e.dates}
      </div>
      {e.note && (e.id === 'btech' ? <div className="cgpa">CGPA <span>9.8</span></div> : <p>{e.note}</p>)}
    </article>
  )
}

export function ContactLinks({ compact = false }: { compact?: boolean }) {
  const subject = encodeURIComponent('Opportunity for Richa Kumari')
  return (
    <div className={'btn-row' + (compact ? ' compact' : '')}>
      <a className="btn primary" href={`mailto:${profile.email}?subject=${subject}`}>
        Hire Me
      </a>
      <a className="btn" href={`mailto:${profile.email}`}>
        Email Me
      </a>
      <a className="btn" href={profile.links.linkedin} target="_blank" rel="noopener noreferrer">
        LinkedIn
      </a>
      <a className="btn" href={profile.links.github} target="_blank" rel="noopener noreferrer">
        GitHub
      </a>
      <a className="btn" href={profile.links.leetcode} target="_blank" rel="noopener noreferrer">
        LeetCode
      </a>
      <a className="btn" href={profile.resumePdf} download="Richa_Kumari_Resume.pdf">
        Download Resume
      </a>
    </div>
  )
}

/** No backend: the form opens the visitor's mail app with the message filled in. */
export function ContactForm() {
  const [name, setName] = useState('')
  const [from, setFrom] = useState('')
  const [msg, setMsg] = useState('')
  const [sent, setSent] = useState(false)
  return (
    <form
      className="contact-form"
      onSubmit={(e) => {
        e.preventDefault()
        const body = encodeURIComponent(`${msg}\n\n— ${name}${from ? ` (${from})` : ''}`)
        const subject = encodeURIComponent(`Portfolio message from ${name || 'a visitor'}`)
        window.location.href = `mailto:${profile.email}?subject=${subject}&body=${body}`
        setSent(true)
      }}
    >
      <label>
        Your name
        <input value={name} onChange={(e) => setName(e.target.value)} required />
      </label>
      <label>
        Your email
        <input type="email" value={from} onChange={(e) => setFrom(e.target.value)} />
      </label>
      <label>
        Message
        <textarea rows={4} value={msg} onChange={(e) => setMsg(e.target.value)} required />
      </label>
      <button className="btn primary" type="submit">
        Contact Me
      </button>
      {sent && <p className="small">Your mail app should open with the message ready to send.</p>}
    </form>
  )
}
