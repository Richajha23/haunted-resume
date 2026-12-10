# The Haunted Resume — Richa Kumari

A playable, third-person survival-horror portfolio. Visitors control Richa inside a haunted mansion, open eight doors and recover eight "memories". Each memory is one section of her resume. A separate ghost watches, stalks and sometimes chases her. Professional Mode shows the same content as a plain, accessible page with no scares.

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
| M | Mansion map (click a room to walk there, or "Go now") |
| V | Switch third-person / first-person |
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
| Intro avatar | Richa's **real photo**, background removed on this Mac, styled and animated in the intro |
| Playable 3D character | **Procedural placeholder** built to match her photo: long dark centre-parted hair, cream cable-knit V-neck with navy borders, blue wide-leg jeans, white sneakers, flashlight. It walks, runs, idles, breathes, blinks, opens doors, flinches and looks back. **It is not a scan of her face.** |
| Ghost | Procedural model (pale, long black hair over the face, old white dress) |
| Sound | Synthesised at runtime (heartbeat, wind, footsteps, creaks, thunder, whispers, buzzing, breathing). No audio files, no licences needed |
| Textures | Painted procedurally at load time |
| Contact form | No backend: opens the visitor's mail app with the message filled in |

## Replacing the character with a personalised 3D avatar

1. Create a rigged, realistic avatar from Richa's photo. Options: **Avaturn** (photo → realistic avatar, exports GLB), **Ready Player Me**, or a custom model in **Blender** / **Character Creator**.
2. Make sure it has animation clips whose names contain **Idle**, **Walk** and **Run** (Mixamo animations work: upload the model, download each animation, combine them in Blender, export as GLB).
3. Save it as `public/models/richa.glb`.
4. Reload. The game detects the file and uses it instead of the placeholder. It is scaled to 1.62 m automatically, and the flashlight attaches to the bone named like `RightHand`.

If the GLB fails to load, the game falls back to the procedural character, so nothing breaks.

## Replacing the intro portrait

`profile.introPortrait` in `src/data/resume.ts` points at `public/avatar/richa-cutout.png` (her real photo). To use an AI-styled portrait instead (same face and outfit, holding a flashlight), save it as a transparent PNG in `public/avatar/` and change that path.

## Privacy

The phone number is not shown anywhere on the site. Note that the resume PDF itself (in `public/resume/`) does contain it; replace the PDF with a version without the number if it should stay private.

## Browser support

Chrome, Edge, Firefox and Safari (macOS and iOS) with WebGL. Without WebGL the start screen says so and offers Professional Mode. Graphics Low/Medium/High changes resolution, shadows, post-processing, lights and particle counts. The renderer also lowers resolution automatically if the frame rate drops.
