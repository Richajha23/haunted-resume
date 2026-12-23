import { useGame } from '../state/store'
import { bus } from '../game/runtime'

/** the words that close the story; the ending screen opens with the same ones */
export function Survived() {
  return (
    <>
      <h1 className="end-title">YOU SURVIVED THE HAUNTED MANSION</h1>
      <h2 className="end-safe">RICHA IS SAFE</h2>
      <p className="end-line">You successfully rescued Richa and completed her journey.</p>
    </>
  )
}

/** over the filmed escape: cinema bars, a way to skip, then the closing words */
export function Finale() {
  const finale = useGame((s) => s.finale)
  if (!finale) return null
  return (
    <div className={'finale' + (finale === 2 ? ' words' : '')} aria-live="polite">
      <i className="bar-top" />
      <i className="bar-bottom" />
      {finale === 2 && (
        <div className="finale-words">
          <Survived />
        </div>
      )}
      <button className="btn finale-skip" onClick={() => bus.emit('skip-escape')}>
        {finale === 2 ? 'Continue' : 'Skip'}
      </button>
    </div>
  )
}
