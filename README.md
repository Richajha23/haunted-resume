# The Haunted Resume — Richa Kumari

**▶ Play it live: [haunted-resume.vercel.app](https://haunted-resume.vercel.app)**

A playable survival-horror portfolio (third-person, with a first-person option on V). Richa Kumari is trapped in a haunted mansion, chained in the final hall behind 7 seals. The visitor explores the rooms; each one holds a section of her resume, and reading a memory in each of rooms 01–07 breaks one seal. With every seal broken, the visitor frees her, and she follows them back through the corridor to the front door while the ghost tries to drag her away. The ghost flies through the hallway and around the rooms, and a colony of bats roosts in the Secret Basement. Professional Mode shows the same content as a plain, accessible page with no scares.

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
src/game/Avatar.tsx     ← Richa's character (procedural) + automatic GLB loader
src/game/Ghost.tsx      ← ghost model, AI states, paranormal-event director, chase
src/game/audio.ts       ← all sound, synthesised live with the Web Audio API
src/game/textures.ts    ← procedurally painted textures
src/ui/                 ← intro, HUD, panels, menus, settings, Professional Mode, ending
public/resume/          ← the resume PDF used by View / Download / Print
public/avatar/          ← Richa's photo with the background removed
public/models/          ← drop richa.glb here (see below)
public/audio/, public/textures/ ← optional recorded sounds / PBR textures
```

## What is real and what is a placeholder

| Feature | Status |
|---|---|
| 3D mansion, collisions, hinged doors, 8 rooms, flashlight, ghost AI, chases, events, map, HUD, settings, Professional Mode, resume download/print, mobile controls, saved progress | Working |
| Intro avatar | Richa's **real photo** (charcoal suit), background removed, placed in front of the haunted mansion |
| Playable 3D character | **Procedural placeholder**, not a realistic model and not a scan of her face. Styled like the survival-horror reference: white sleeveless tank crop top, dark cargo trousers, leather belt and crossbody strap with buckles, small backpack, brown boots, dark hair pulled back into a long ponytail with loose strands, flashlight. Animated: walk, run, idle breathing, ponytail sway, blinking, flashlight arm, door opening, looking over the shoulder, fear/surprise, panicked running with glances back, looking around when she hears footsteps or whispers. |
| Ghost | **Procedural placeholder**, solid (not see-through): pale grey skin, long straight messy black hair over the face, dark hollow eyes, long dirty white gown with sleeves, folds and blood flecks, bony hands. Holds still, then moves suddenly; stiff lurching gait. Behaviours: watches from the end of the corridor, stands in doorways, slowly emerges out of dark rooms, stalks in bursts and vanishes when you turn around, appears right behind you, chases briefly, appears in the mirror, vanishes into smoke. |
| Door encounter | Working: once per visit, a sound comes from behind an unexplored room's door; when you open it she is standing inside, the lights die, she vanishes, Richa looks around, she appears behind her, Richa runs and she follows briefly. Never blocks content; skipped on Low horror. |
| Sound | Synthesised at runtime (heartbeat, wind, footsteps, creaks, thunder, whispers, buzzing, breathing). No audio files, no licences needed |
| Textures | Painted procedurally at load time |
| Contact form | No backend: opens the visitor's mail app with the message filled in |

## Replacing the placeholders with realistic 3D characters

The game loads realistic, rigged GLB/glTF models automatically when these files exist, and falls back to the placeholders if a file is missing or fails to load.

| File | Character | Animation clips (name must *contain* the word) |
|---|---|---|
| `public/models/richa.glb` | Richa (playable) | Required: `Idle`, `Walk`, `Run`. Optional: `OpenDoor`, `Fear`, `LookBack`, `LookAround`, `StandUp`, `PickUp` |
| `public/models/ghost.glb` | The ghost | Required: `Idle`, `Walk`. Optional: `Run` (used for chases) |

### Richa (her face + the tank-top survival outfit)

1. **Face from her photo:** create an avatar from her front-facing photo in **Avaturn** (avaturn.me, photo → realistic avatar, GLB export) or **Character Creator 4 + Headshot** (higher quality, paid). MetaHuman (Unreal) looks best but needs Blender/MetaHuman export work to reach glTF.
2. **Outfit:** in the creator, choose a fitted white sleeveless tank top, dark cargo trousers, boots; hair tied back. Add a leather strap/belt in Blender if the creator has none.
3. **Animations:** upload the model to **Mixamo** (mixamo.com), download *Breathing Idle*, *Walking*, *Running*, *Opening Door*, *Terrified*, *Looking Behind*, *Looking Around*, *Standing Up* (FBX, "Without Skin" for all but one). In **Blender**: import them, rename each action to the names in the table, then *File → Export → glTF 2.0 (.glb)* with "Animations" on.
4. Save as `public/models/richa.glb`. The model is scaled to 1.62 m and the flashlight attaches to the bone named like `RightHand`.

### The ghost (pale woman in a dirty white gown)

1. Use a model you have the rights to: make one in Character Creator / Daz / Blender, or buy/download one whose licence allows use on a website (check the licence on Sketchfab, CGTrader, etc.).
2. Look: pale grey skin, long straight black hair over the face, dark eyes, long dirty white gown with stains. Cloth/hair physics should be baked into the animation clips (glTF cannot run live cloth simulation).
3. Animations from Mixamo work here too: *Zombie Idle* / *Standing* → `Idle`, a slow *Zombie Walk* → `Walk`, *Zombie Run* → `Run`.
4. Save as `public/models/ghost.glb`. It is scaled to 1.68 m. Her materials are faded in and out by the game, so keep them as standard PBR materials.

Keep each file under ~10–15 MB (compress textures to 1–2k, or run `npx gltf-transform optimize in.glb out.glb`) so the site still loads quickly.

## Replacing the intro portrait

`profile.introPortrait` in `src/data/resume.ts` points at `public/avatar/richa-suit.png` (her real photo). To use an AI-styled portrait instead (same face and outfit, holding a flashlight), save it as a transparent PNG in `public/avatar/` and change that path.

## Privacy

The phone number is not shown anywhere on the site. Note that the resume PDF itself (in `public/resume/`) does contain it; replace the PDF with a version without the number if it should stay private.

## Browser support

Chrome, Edge, Firefox and Safari (macOS and iOS) with WebGL. Without WebGL the start screen says so and offers Professional Mode. Graphics Low/Medium/High changes resolution, shadows, post-processing, lights and particle counts. The renderer also lowers resolution automatically if the frame rate drops.
