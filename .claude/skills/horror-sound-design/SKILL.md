---
name: horror-sound-design
description: Design scares and tension with sound for the haunted mansion: silence, layering, licensing and the sprite file. Use when choosing, editing or adding recordings.
---

# Horror sound design

1. **Silence first.** `audio.silence(seconds, comeBack)` before a big scare. A loud sound out of ambience is an annoyance; out of silence it is a scare.
2. **Never the same take twice.** Give each clip 3 or more takes; the engine avoids repeats and varies pitch by 4%.
3. **Distance tells the story.** Laughter and crying play from other rooms (`near: 3, echo: 1.6`), not in the ear.
4. **Respect the settings.** Stings and screeches only when `settings.jumpScares` is on.
5. **Level every take.** Measure loudness (BS.1770) and bring all takes of a clip within 0.5 dB: screams and stings about -9.5 LUFS, voices -13 to -14, chime -19, footsteps about -20. Then set distance and `vol` in the game.
6. **Measure in the running game.** Every cue must stand above the wind and rain at the distance it is really heard from, and the output must stay below full scale.
7. **Licences.** Mixkit *sound effects* may be used in games; Mixkit *stock music* may not. Log every recording in `ASSETS.md`. Do not buy anything.
8. **The sprite.** Short clips live in `public/audio/sfx.m4a` (mono AAC); offsets are in `src/game/sounds.json`. Leave 0.25 s of silence between clips.
