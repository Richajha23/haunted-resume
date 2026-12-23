---
name: horror-spatial-audio
description: Place, muffle and echo sounds in the haunted mansion with the project's audio engine. Use when adding or changing any sound, voice, music bed or room acoustics.
---

# Spatial audio in this project

- One `AudioContext`: Howler's. `src/game/audio.ts` owns it; Three.js `PositionalAudio` shares it through `THREE.AudioContext.setContext`.
- Keep `Howler._mobileUnloaded = true` before the first Howler call. Without it Howler closes the context on any device not running at 44.1 kHz and the game goes silent.
- One-shots: `audio.play(name, { at, vol, rate, delay, near, echo, far, take })`. Always pass `at` in world metres unless the sound is inside the visitor's head.
- Voices of things that move: `spiritMind(who).say(clip)`, which plays through a `PositionalAudio` on the body.
- Walls: `audio.occlusion(at)` returns 0..1; set in `Game.tsx` from rooms and door angles.
- Echo: `audio.setSpace('room' | 'hall' | 'vault' | 'open')`.
- Beds: `audio.bed('amb' | 'rain' | 'voices' | 'chase' | 'peace', level, fadeSeconds)`. Call `audio.prepare()` ahead of time for music.
- Output chain: gentle compressor, trim, then a fast limiter (`synth.ts`). Screams may be loud, never distorted.
- `BED` in `audio.ts` holds how loud each bed is at full level. Change the balance there, not in the callers.
- Nothing may load or play before the first click (`unlockAudio` in `ui/Menus.tsx`).

Check: play a clip 1.5 m left, right, 16 m away and behind a closed door, and compare left/right RMS on `audio.sfx`.
