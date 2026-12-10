import { rooms } from '../data/resume'

/** Room → resume section guide, shown once when the game starts and in the pause menu. */
export function RoomGuide() {
  return (
    <ol className="room-guide">
      {rooms.map((r) => (
        <li key={r.id}>
          <b style={{ color: r.theme }}>{r.code}</b> {r.name} <em>→ {r.section}</em>
        </li>
      ))}
    </ol>
  )
}

