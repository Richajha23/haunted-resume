---
name: ghost-behaviour
description: Add or tune ghosts and paranormal events in the haunted mansion (Yuka steering, state machines, the director). Use when changing what ghosts do or when they appear.
---

# Ghost behaviour

- `Spirits.tsx`: one `Mind` per ghost: a Yuka `Vehicle` with `ArriveBehavior`, and a Yuka `StateMachine`. Each behaviour is a `Mode` class with `enter`/`execute`. Register it in `STATES`, start it from `haunt(who, act)`.
- `haunt()` must return `false` when the place or moment is wrong. The director then draws another event.
- The director is `pickEvent()` in `Ghost.tsx`: weights, a cooldown per event, no repeat within 7 events, one ghost on stage at a time.
- Rules that must hold: nothing while a panel, map, menu or pause is open; a slammed door never traps the visitor; Richa is never a ghost; intensity *low* has no chases, no following and no approach.
- Nothing may be learnable: random first event, long-tailed waits, feints where nothing comes, some scares with no warning at all. Prefer a new variation of an event to a higher frequency.
- Faces: every character has `blink, scream, fear, sad, smile, rage, jaw` shapes. Set them through `face.update(dt, want, …)` in `acting.ts`, which adds blinking, darting eyes and nerves; use `Spasm` for sudden twitches. Never write morph influences directly.
- Ghosts are never seen arriving. Place them out of sight, or let them dissolve in.
- Layer 1 is drawn only by the mirror.
- Never hide a light or an object that holds one. Set its intensity to 0: a changing number of lights rebuilds every shader and freezes the game.

Test any event in dev: `__hr.bus.emit('ghost-event', 'shadow:follow')`, then `__hr.step(60)` and `__hr.snap(from, to)`.
