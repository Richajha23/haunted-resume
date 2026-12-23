---
name: cinematic-horror-sequence
description: Build or edit filmed sequences in the haunted mansion with GSAP, such as the hand-in-hand escape. Use when changing cameras, timing or staging of a cutscene.
---

# Filmed sequences

- One paused GSAP timeline, advanced from `useFrame` with `tl.time(tl.time() + dt)`. It then pauses with the game and can be stepped in tests.
- `rt.cine = true` hands bodies, ghosts and camera to the sequence. `Player`, `Richa`, `Ghost` and `Spirits` only draw.
- Cuts are `tl.set`; moves are `tl.to` on the same numbers. A move must **end before the next cut**, or it overwrites it.
- `ride: 1` makes the camera travel with the runners; `ride: 0` fixes it in the world.
- Keep the lens outside bodies: ghosts run up to 6 m behind the runners.
- Acting is on the same timeline: `pant`, `scream`, `tears`, `smile`, `shut`, `look` go to `rt.mood`; `close` brings the two together for the hug; `key` is a light that travels with the lens so faces can be read.
- Order that works: fear seen from the front, the joined hands, the pursuers, the door, open air, the ghosts left behind, then stillness: faces, tears, relief, embrace.
- Hand in hand: set `rt.link.k` and `rt.link.at`; both arms are solved to that point.
- Always give a way to skip, honour reduced motion and jump-scare settings, and widen the lens on tall screens.
