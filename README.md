# The Haunted Resume — Richa Kumari

**▶ Play it live: [haunted-resume.vercel.app](https://haunted-resume.vercel.app)**

A playable survival-horror portfolio (third-person, with a first-person option on V). Richa Kumari is trapped in a haunted mansion, chained in the final hall behind 7 seals. The visitor explores the rooms; each one holds a section of her resume, and reading a memory in each of rooms 01–07 breaks one seal. With every seal broken, the visitor frees her, takes her hand, and the two run back through the corridor while the house tries to keep them. The last stretch is a filmed escape into the garden.

Four ghosts share the house: the woman in the gown who hunts, the **Lost Girl** (corridor ends, mirrors; gone when you come close), the **Shadow Man** (follows in silence; the flashlight destroys him) and the **Haunted Widow** (rocks in her chair; stands up when you look away). Bats make the visitor crouch and cover her head. Nothing happens while a memory is being read. Professional Mode shows the same content as a plain, accessible page with no scares.

## Run it

Needs Node 18 or newer.

```bash
npm install
npm run dev        # http://localhost:5190
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build locally
```

## Deploy

**Vercel:** import the folder (or `vercel` from the CLI). Framework preset: Vite. Build command `npm run build`. Output directory `dist`.

**Netlify:** build command `npm run build`. Publish directory `dist`.

The site is fully static: no server, no database, no API keys.

## Controls

| Desktop | Action |
|---|---|
| W A S D / arrows | Move (relative to the camera) |
| Drag mouse, or double-click to lock the mouse | Look around |
| Shift | Run |
| E / Enter | Open doors, examine objects |
| F | Flashlight on/off |
| M | Mansion map (click a room and your character walks there) |
| Esc | Close panel, or pause |
| Click the floor or an object | Walk there (and open it) |

Mobile: joystick bottom-left, drag the right side to look, tap to walk or open, USE / RUN / LIGHT buttons.

## Where things live

```
src/data/resume.ts      ← ALL portfolio text, links and dates. Edit only this to update content.
src/state/store.ts      ← game state, settings, saved progress (localStorage)
src/game/layout.ts      ← mansion floor plan: walls, doors, rooms, interactive objects
src/game/Mansion.tsx    ← corridor, lighting, windows, lightning, chandeliers, portraits, staircase
src/game/Rooms.tsx      ← the eight rooms and their interactive props
src/game/Doors.tsx      ← hinged doors
src/game/Player.tsx     ← movement, collision, camera, click-to-move, interactions, flashlight
src/game/Garden.tsx     ← the grounds outside: trees, graves, gate, rain, moon
src/game/Decor.tsx      ← windows, candles, carved doors, plaques, mirror, ground mist
src/game/Props.tsx      ← scanned furniture; pbr.ts: scanned surfaces; lights.tsx: shared light pool
src/game/Characters.tsx ← the three people: visitor, Richa, ghost (poses, hair and cloth, faces)
src/game/rig.ts         ← skeleton and limb solver; motion.ts plays the captured movement
src/game/Avatar.tsx     ← simple stand-in figure, used only if a character file fails to load
src/game/acting.ts      ← faces: blinking, darting eyes, nerves, sudden twitches
src/game/Ghost.tsx      ← the main ghost, the chase, and the director that decides what happens next
src/game/Spirits.tsx    ← the three other ghosts: Yuka steering and state machines, 3D voices
src/game/Escape.tsx     ← the run and the filmed escape (one GSAP timeline)
src/game/Bats.tsx       ← the bats; Furniture.tsx: chairs that move by themselves
src/game/audio.ts       ← recorded sound in 3D: distance, walls, echo per room (sounds.json: clip times)
src/game/synth.ts       ← synthesised stand-ins, used until the recordings arrive
src/game/textures.ts    ← procedurally painted textures
src/ui/                 ← intro, HUD, panels, menus, settings, Professional Mode, ending
public/resume/          ← the resume PDF used by View / Download / Print
public/avatar/          ← Richa's headshot (Professional Mode)
public/models/          ← characters, furniture, movement data
public/textures/        ← scanned surfaces, portraits, the mansion still
ASSETS.md               ← where every outside asset came from, and its licence
```

## Characters

| File | Who | Notes |
|---|---|---|
| `public/models/player.glb` | The visitor | Dark coat, jeans, boots, ponytail, torch |
| `public/models/richa_base.glb` | Richa | An original character, not a scan of her face |
| `public/models/ghost.glb` | The main ghost | An original character; never Richa |
| `public/models/girl.glb` | The Lost Girl | Old white dress, dark hair |
| `public/models/shadow.glb` | The Shadow Man | Top hat, long coat, no face |
| `public/models/widow.glb` | The Haunted Widow | Black Victorian gown, lace, hat, pearls |

All of them share one 52-bone skeleton (Mixamo names) and have `blink`, `scream`, `fear`, `sad`, `smile`, `rage` and `jaw` face shapes, acted by `src/game/acting.ts`. Walking, running and the ghost's lurching, sprinting and crawling are motion capture; reaching, kneeling, holding the torch, looking around, the chains and the jump scare are solved live so hands and feet land where they should. A character file can be replaced with any GLB that keeps those bone names.

If a character file fails to load, a simple stand-in figure appears so the game still works.

## Comfort settings

Before the doors open, `Curtain` (`Game.tsx`) builds every shader, uploads every texture and draws everything once, so nothing stutters in play.

Settings has volume, a sound switch (mute), jump scares on/off, ghost chases on/off, horror intensity, reduced motion (no camera shake) and graphics quality. The filmed escape can be skipped with its button or Esc.

## Contact form

There is no server: the form opens the visitor's mail app with the message filled in.

## Replacing the intro portrait

`profile.introPortrait` in `src/data/resume.ts` is empty, so the intro shows no figure. To show a portrait, save it as a transparent PNG in `public/avatar/` and set that path.

## Privacy

The phone number is not shown anywhere on the site. Note that the resume PDF itself (in `public/resume/`) does contain it; replace the PDF with a version without the number if it should stay private.

## Browser support

Chrome, Edge, Firefox and Safari (macOS and iOS) with WebGL. Without WebGL the start screen says so and offers Professional Mode. Graphics Low/Medium/High changes resolution, shadows, post-processing, lights and particle counts. The game also lowers its resolution automatically if the frame rate drops, and raises it again when it can.
