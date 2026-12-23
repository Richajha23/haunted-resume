# Asset generation

The scripts that built the 3D characters, the mansion exterior, the portraits and the movement data, and that prepared the furniture and measured the sound. **The website does not use them.** They are not part of the build; the finished files are already in `public/`. Keep them only to rebuild or change an asset.

They were written for one machine (macOS) and one job, so treat them as working notes that run, not as a polished tool.

## What you need

| Dependency | Used for |
|---|---|
| Blender 5.3 (`blender` on the PATH) | every script that imports `bpy`; it brings its own Python and numpy |
| MPFB, the MakeHuman add-on for Blender (`bl_ext.user_default.mpfb`) | `build_char`, `export_*`, `portrait` |
| MakeHuman asset packs, installed through MPFB | bodies, skins, hair, clothes (list in `sizes.sh`) |
| Node.js and `@gltf-transform/cli` | `exp.sh`, `fx.sh`, `fx2.sh`, `opt.sh` |
| Python 3 with numpy | `an.py`, `loud.py` |
| Mixamo FBX clips, downloaded by hand with an Adobe account | `bake.py` |

Licences of every source are in [`ASSETS.md`](../../ASSETS.md). Do not commit the Mixamo files or the original recordings: their licences do not allow passing them on by themselves.

## Setup

Downloads and intermediate files go to `work/` in this folder (ignored by Git), or to the folder named in `ASSET_WORK`. From this folder:

```bash
mkdir -p work/chars work/portraits work/house work/mix work/tools
npm install --prefix work/tools @gltf-transform/cli
./getpack.sh skins01/skins01_cc0          # one MakeHuman pack; install it through MPFB
python3 phget.py work/dl/polyhaven        # Poly Haven furniture and surfaces
```

The MPFB paths inside the scripts are the macOS ones for Blender 5.3. Change them for another version or system.

## Building a character

Names: `player`, `richa`, `ghost`, `girl`, `shadow`, `widow`.

```bash
blender -b -noaudio -P build_char.py -- ghost                            # body, clothes, hair -> work/chars/ghost_raw.blend
blender -b -noaudio work/chars/ghost_raw.blend -P finish_char.py -- ghost # colours, stains, materials -> work/chars/ghost.blend
./fx.sh ghost                                                            # face shapes, skeleton, compression -> work/out/chars/ghost.glb
```

For `girl`, `shadow` and `widow` the middle step is `./go.sh <name>` (it runs `finish_new.py` and renders previews). Copy the finished GLB to `public/models/` yourself; no script writes there.

## The scripts

| Script | Purpose |
|---|---|
| `build_char.py` | Creates a character with MPFB: body shape, skin, hair, clothes, Mixamo-named skeleton |
| `finish_char.py` | Colours and materials for the visitor, Richa and the main ghost |
| `finish_new.py` | The same for the Lost Girl, Shadow Man and Widow, with their modelled hat, coat, veil and jewellery |
| `export_face.py` | **Current exporter.** Bakes masks, adds the seven face shapes (blink, scream, fear, sad, smile, rage, jaw), writes a GLB |
| `export_char.py`, `export_new.py` | Earlier exporters with three face shapes, kept for reference |
| `fx.sh` / `fx2.sh` | Export and compress a character, with / without face previews |
| `exp.sh` | Earlier version of `fx2.sh`, using `export_new.py` |
| `go.sh` | Finish one of the three newer ghosts and render previews |
| `render.py` | Preview pictures: front, back, face |
| `face.py`, `face2.py` | Preview pictures of the face shapes: the first three / all of them |
| `dbg.py` | Prints the size and position of a character's parts |
| `bake.py` | Mixamo FBX clips to `motion.bin` and `motion.json` |
| `house.py` | The mansion exterior and the two dead trees (`-- trees`); needs the Poly Haven files |
| `portrait.py` | The painted portraits (`-- 4`, `9`, `13`, `21` or `27`) |
| `ph.py`, `phget.py` | List / download Poly Haven assets, checking each file's MD5 |
| `getpack.sh`, `sizes.sh` | Download / list the size of MakeHuman asset packs |
| `opt.sh` | Simplify and compress one furniture model: `./opt.sh "GothicBed_01 12000 512"` |
| `an.py` | Overview of downloaded recordings; run it where `catalog.json` and `wav/` are |
| `loud.py` | Loudness of every clip (ITU-R BS.1770); run it where `sound/` is |
| `live.sh` | Compares one file with the live site; run it from `dist/` |

## Not included

- The script that cut and levelled the recordings into `public/audio/sfx.m4a` was not kept. The clip times are in `src/game/sounds.json` and the loudness targets in `ASSETS.md`.
- The Blender files, original textures, recordings and Mixamo clips. All but the Blender files can be downloaded again; those are rebuilt with the steps above.
