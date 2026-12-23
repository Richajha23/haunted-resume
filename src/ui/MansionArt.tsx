// The haunted mansion at night: an original 3D model rendered to a still, with living details laid on top
// (flickering windows, drifting fog, rain, bats). `ghostWindow` puts a pale figure in the tower window.
// The front door is a second, much sharper render so the walk up to it stays crisp.

const windows: [number, number, number, number][] = [
  [286, 260, 24, 36], [414, 303, 30, 64], [482, 204, 36, 56], [485, 303, 30, 64], [556, 303, 30, 64], [643, 178, 43, 79],
  [646, 290, 36, 74], [761, 294, 22, 32], [798, 366, 26, 34], [402, 418, 29, 54], [569, 418, 28, 54],
]
const delays = [0.4, 1.7, 2.9, 0.9, 3.1, 5.2, 2.4, 1.1, 3.3, 0.3, 4.1]

export function MansionArt({ ghostWindow = false, className = '' }: { ghostWindow?: boolean; className?: string }) {
  return (
    <svg className={'mansion-art ' + className} viewBox="0 0 1000 600" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <radialGradient id="fogG">
          <stop offset="0" stopColor="#a9b8cf" stopOpacity="0.32" />
          <stop offset="0.6" stopColor="#8b9ab3" stopOpacity="0.12" />
          <stop offset="1" stopColor="#8b9ab3" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="doorG">
          <stop offset="0" stopColor="#ff9a3c" stopOpacity="0.3" />
          <stop offset="1" stopColor="#ff5a1c" stopOpacity="0" />
        </radialGradient>
        <pattern id="rainP" width="170" height="200" patternUnits="userSpaceOnUse" patternTransform="rotate(7)">
          {Array.from({ length: 26 }).map((_, i) => (
            <path key={i} d={`M${(i * 67) % 170} ${(i * 113) % 176}v${9 + ((i * 7) % 15)}`} stroke="#b9cbe6" strokeWidth={i % 3 ? 0.3 : 0.5} opacity={0.16 + (i % 4) * 0.07} />
          ))}
        </pattern>
      </defs>
      <image href="/textures/mansion/mansion.webp" width="1000" height="600" />
      <image href="/textures/mansion/door.webp" x="436" y="372" width="128" height="130" preserveAspectRatio="none" />
      {/* a candle guttering behind the glass: the pane darkens for a moment */}
      {windows.map(([x, y, w, h], i) => (
        <rect key={i} className="mdim" x={x} y={y} width={w} height={h} rx={w * 0.3} fill="#0a0305" style={{ animationDelay: `${delays[i]}s` }} />
      ))}
      {ghostWindow && <image className="ghost-in-window" href="/textures/mansion/ghost.webp" x="632" y="162" width="64" height="110" preserveAspectRatio="none" />}
      {/* front door: marks the centre of the walk up the path */}
      <ellipse cx="500" cy="445" rx="70" ry="60" fill="url(#doorG)" className="mlamp" />
      <rect x="476" y="421" width="48" height="63" fill="transparent" className="mdoor" />
      <g fill="#05060a" className="bats">
        <path d="M600 130 q6 -6 12 0 q6 -6 12 0 q-6 -2 -12 4 q-6 -6 -12 -4z" />
        <path d="M770 160 q5 -5 10 0 q5 -5 10 0 q-5 -2 -10 3 q-5 -5 -10 -3z" />
        <path d="M690 100 q4 -4 8 0 q4 -4 8 0 q-4 -1.5 -8 2.5 q-4 -4 -8 -2.5z" />
      </g>
      <rect className="mrain" x="-200" y="-200" width="1400" height="1000" fill="url(#rainP)" />
      <ellipse cx="260" cy="540" rx="420" ry="70" fill="url(#fogG)" className="fog2" />
      <ellipse cx="770" cy="556" rx="460" ry="74" fill="url(#fogG)" className="fog3" />
    </svg>
  )
}
