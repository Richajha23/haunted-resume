// Original hand-built SVG of the haunted mansion seen from outside at night:
// full moon, bare trees, a Victorian house with towers and blood-red windows, fog and a path to the door.
// `ghostWindow` lights one tower window with a pale figure.

function Win({ x, y, w = 14, h = 26, arch = true, flicker = 0 }: { x: number; y: number; w?: number; h?: number; arch?: boolean; flicker?: number }) {
  return (
    <g className="mw" style={{ animationDelay: `${flicker}s` }}>
      <rect x={x} y={y + (arch ? w / 2 : 0)} width={w} height={h - (arch ? w / 2 : 0)} fill="url(#winGlow)" />
      {arch && <path d={`M${x} ${y + w / 2} A${w / 2} ${w / 2} 0 0 1 ${x + w} ${y + w / 2}`} fill="url(#winGlow)" />}
      <rect x={x + w / 2 - 0.8} y={y + 2} width={1.6} height={h - 2} fill="#1a0204" />
      <rect x={x} y={y + h * 0.55} width={w} height={1.6} fill="#1a0204" />
    </g>
  )
}

function Tree({ x, s = 1, flip = false }: { x: number; s?: number; flip?: boolean }) {
  return (
    <g transform={`translate(${x} 600) scale(${flip ? -s : s} ${s})`} fill="#030304">
      <path d="M-6 0 L-3 -160 L-18 -230 L-14 -232 L-1 -175 L2 -250 L6 -250 L6 -190 L30 -260 L34 -256 L10 -170 L14 -120 L50 -170 L53 -166 L16 -100 L10 0 Z" />
      <path d="M-4 -120 L-60 -180 L-57 -183 L-2 -135 Z" />
      <path d="M2 -200 L-26 -300 L-22 -302 L6 -215 Z" />
    </g>
  )
}

export function MansionArt({ ghostWindow = false, className = '' }: { ghostWindow?: boolean; className?: string }) {
  return (
    <svg className={'mansion-art ' + className} viewBox="0 0 1000 600" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#05070d" />
          <stop offset="0.55" stopColor="#101826" />
          <stop offset="1" stopColor="#1b1012" />
        </linearGradient>
        <radialGradient id="moonGlow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#dfe7f2" stopOpacity="0.55" />
          <stop offset="1" stopColor="#9bafc9" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="moon" cx="0.4" cy="0.38" r="0.65">
          <stop offset="0" stopColor="#f6f8fb" />
          <stop offset="1" stopColor="#a9b8cc" />
        </radialGradient>
        <linearGradient id="winGlow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff3b2f" />
          <stop offset="1" stopColor="#a3000f" />
        </linearGradient>
        <radialGradient id="groundGlow" cx="0.5" cy="0" r="0.8">
          <stop offset="0" stopColor="#5a0008" stopOpacity="0.9" />
          <stop offset="1" stopColor="#0a0305" stopOpacity="1" />
        </radialGradient>
        <linearGradient id="fogG" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9aa3b3" stopOpacity="0" />
          <stop offset="1" stopColor="#9aa3b3" stopOpacity="0.35" />
        </linearGradient>
        <filter id="blur6">
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>
      <rect width="1000" height="600" fill="url(#sky)" />
      <circle cx="700" cy="110" r="120" fill="url(#moonGlow)" />
      <circle cx="700" cy="110" r="46" fill="url(#moon)" />
      <circle cx="688" cy="98" r="7" fill="#c7d1de" opacity="0.6" />
      <circle cx="714" cy="124" r="10" fill="#c7d1de" opacity="0.5" />
      {/* bats */}
      <g fill="#05060a" className="bats">
        <path d="M600 160 q6 -6 12 0 q6 -6 12 0 q-6 -2 -12 4 q-6 -6 -12 -4z" />
        <path d="M770 190 q5 -5 10 0 q5 -5 10 0 q-5 -2 -10 3 q-5 -5 -10 -3z" />
      </g>
      {/* ground */}
      <path d="M0 520 Q250 500 500 510 T1000 515 L1000 600 L0 600Z" fill="url(#groundGlow)" />
      {/* mansion */}
      <g fill="#07070a" stroke="#120d10" strokeWidth="1">
        {/* left wing */}
        <rect x="290" y="330" width="150" height="190" />
        <path d="M280 332 L365 270 L450 332 Z" />
        {/* centre block */}
        <rect x="420" y="290" width="170" height="230" />
        <path d="M408 292 L505 215 L602 292 Z" />
        {/* tower */}
        <rect x="580" y="230" width="80" height="290" />
        <path d="M570 232 L620 120 L670 232 Z" />
        <rect x="617" y="95" width="6" height="30" />
        {/* right wing */}
        <rect x="655" y="350" width="120" height="170" />
        <path d="M645 352 L715 300 L785 352 Z" />
        {/* chimneys */}
        <rect x="330" y="270" width="16" height="45" />
        <rect x="540" y="230" width="16" height="50" />
        {/* porch */}
        <rect x="445" y="455" width="120" height="8" />
        {[452, 482, 528, 556].map((x) => (
          <rect key={x} x={x} y="463" width="5" height="57" />
        ))}
        <path d="M438 457 L505 425 L572 457 Z" />
        <rect x="470" y="520" width="70" height="6" />
        <rect x="462" y="526" width="86" height="6" />
      </g>
      {/* windows */}
      <Win x={310} y={360} flicker={0.4} />
      <Win x={345} y={360} flicker={1.7} />
      <Win x={395} y={360} flicker={2.2} />
      <Win x={310} y={430} flicker={0.9} />
      <Win x={395} y={430} flicker={3.1} />
      <Win x={440} y={310} flicker={1.2} />
      <Win x={498} y={300} w={16} h={30} flicker={0.2} />
      <Win x={556} y={310} flicker={2.7} />
      <Win x={440} y={385} flicker={1.9} />
      <Win x={556} y={385} flicker={0.6} />
      <Win x={605} y={180} w={30} h={42} flicker={0} />
      <Win x={608} y={270} w={24} h={36} flicker={1.4} />
      <Win x={608} y={350} w={24} h={36} flicker={2.4} />
      <Win x={675} y={380} flicker={3.3} />
      <Win x={735} y={380} flicker={1.1} />
      <Win x={675} y={440} flicker={0.3} />
      <Win x={735} y={440} flicker={2.0} />
      {/* front door */}
      <path d="M488 520 L488 478 A17 17 0 0 1 522 478 L522 520 Z" fill="#ff4a3a" className="mdoor" />
      <rect x="504" y="470" width="2" height="50" fill="#1a0204" />
      {ghostWindow && (
        <g className="ghost-in-window">
          <ellipse cx="620" cy="196" rx="5" ry="6" fill="#e9edf2" />
          <path d="M612 222 Q620 200 628 222 Z" fill="#e9edf2" />
          <path d="M614 192 Q620 180 626 192 L627 210 L613 210 Z" fill="#050404" />
        </g>
      )}
      {/* path + fence */}
      <path d="M505 532 L470 600 L540 600 Z" fill="#160a0c" opacity="0.8" />
      <g fill="#040405">
        {Array.from({ length: 34 }).map((_, i) => {
          const x = i * 30 + 5
          if (x > 430 && x < 580) return null
          return <path key={i} d={`M${x} 600 L${x} 552 L${x + 3} 545 L${x + 6} 552 L${x + 6} 600 Z`} />
        })}
        <rect x="0" y="560" width="430" height="4" />
        <rect x="580" y="560" width="420" height="4" />
      </g>
      <Tree x={110} s={1.25} />
      <Tree x={210} s={0.8} flip />
      <Tree x={880} s={1.3} flip />
      <Tree x={960} s={0.9} />
      {/* fog banks */}
      <rect x="0" y="430" width="1000" height="170" fill="url(#fogG)" className="fog1" />
      <ellipse cx="300" cy="560" rx="380" ry="40" fill="#8b93a3" opacity="0.12" filter="url(#blur6)" className="fog2" />
      <ellipse cx="760" cy="570" rx="420" ry="45" fill="#8b93a3" opacity="0.1" filter="url(#blur6)" className="fog3" />
    </svg>
  )
}
