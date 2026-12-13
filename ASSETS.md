# Assets Inventory — Robot Arena

All runtime assets obey `AGENTS.md`:
- External meshes use `OBJLoader` + `MTLLoader` only (`Pistol.obj` and `Robot.obj`).
- Environment textures come exclusively from `public/assets/textures/PNG/`.
- Audio assets come from `public/assets/audio/` (`pistol_shot.mp3`, `reload.wav`, `pause_music.mp3`).
- Excluded paths: `public/assets/robot/FBX/`, `public/assets/robot/Blend/`, `public/assets/guns/FBX/`, `public/assets/guns/Blends/`, and any `Preview*`, `Sample*`, or `License*` files.

## Audio (`public/assets/audio/`)

| Asset | Path | Format | Role |
|---|---|---|---|
| Pistol Shot SFX | `/assets/audio/pistol_shot.mp3` | MP3 (Web Audio) | Triggered on `Weapon.onFire` with subtle pitch jitter |
| Reload SFX | `/assets/audio/reload.wav` | WAV (Web Audio) | Triggered on `Weapon.onReload` |
| Pause Music | `/assets/audio/pause_music.mp3` | MP3 (HTMLAudioElement) | Looping ambient track while `mode === 'paused'` |

## 3D Models (OBJ + MTL)

| Asset | Path | Raw Bounds (W × H × D) | Materials | Role |
|---|---|---|---|---|
| Player Pistol | `/assets/guns/OBJ/Pistol.obj` + `Pistol.mtl` | `0.38 × 1.82 × 2.75` (barrel points `-Z`) | `Details`, `Handle`, `Main`, `Main2`, `Material` | Camera-attached player viewmodel, loaded once at startup |
| Hostile Robot | `/assets/robot/OBJ/Robot.obj` + `Robot.mtl` | `3.10 × 4.50 × 2.63` (`14` named parts: `Head`, `Torso`, `Arm.L/R`, `Hand.L/R`, `Leg.L/R`, `LowerLeg.L/R`, `Foot.L/R`) | `Black`, `Grey`, `Main` | Enemy mesh loaded once at startup, normalized & cloned for 3 tiers via scale + tint |

## Environment Textures (`public/assets/textures/PNG/`)

Selected liminal / abandoned indoor pool complex textures (Kenney Prototype Textures, CC0):

| Texture | Path | Usage |
|---|---|---|
| Pool Deck Tiles | `/assets/textures/PNG/pool_tiles.png` | Main 50×50 arena deck around the pool basin |
| Pool Deck Lane Lines | `/assets/textures/PNG/pool_tiles_line_broken.png` | North-South and East-West deck walkway lines |
| Pool No-Diving Rim | `/assets/textures/PNG/pool_tiles_no_diving.png` | Pool coping warning border around the basin rim |
| Raised Deck Pattern | `/assets/textures/PNG/pool_tiles_small_pattern_broken.png` | Walkable raised corner deck platforms |
| Broken Pool Tiles | `/assets/textures/PNG/pool_tiles_broken.png` | Sunken 16×16 pool basin floor |
| Pool Side / Stairs | `/assets/textures/PNG/pool_side_vent.png` | Pool steps & coping vent trim |
| Pool Inner Wall | `/assets/textures/PNG/pool_wall_uneven_dirt.png` | Recessed pool basin inner walls |
| Pool Pillar Tiles | `/assets/textures/PNG/pool_wall.png` | Structural concrete/tile pillars |
| Drained Pool Water | `/assets/textures/PNG/pool_water_tiles_vent.png` | Shallow murky water plane with drain vents inside the basin |
| Concrete Wall | `/assets/textures/PNG/wall_concrete_dirt.png` | Perimeter 50×50 arena walls |
| Blue Striped Wall | `/assets/textures/PNG/wall_blue_stripes_damaged.png` | Lower perimeter wall accent trim |
| Blue Panel Wall | `/assets/textures/PNG/wall_blue_panel.png` | East/West wing locker/alcove partition walls |
| Ceiling Tile | `/assets/textures/PNG/ceiling_medium.png` | Unlit ceiling grid panels |
| Ceiling Light (On) | `/assets/textures/PNG/ceiling_medium_light_on.png` | Active dim fluorescent ceiling panels |
| Ceiling Light (Off) | `/assets/textures/PNG/ceiling_medium_light_off.png` | Dead/flickered fluorescent ceiling panels |
| Ceiling Vent | `/assets/textures/PNG/ceiling_medium_vent.png` | Ceiling ventilation panels |
| Ceiling Open | `/assets/textures/PNG/ceiling_medium_open.png` | Exposed ceiling grid panels |
| Emergency Exit (Boarded) | `/assets/textures/PNG/door_emergency_exit_boarded.png` | North perimeter boarded exit door |
| Emergency Exit (Taped) | `/assets/textures/PNG/door_emergency_exit_tape.png` | West perimeter taped exit door |
| Emergency Exit (Sign) | `/assets/textures/PNG/door_emergency_exit_sign.png` | South perimeter signed exit door |
| Service Elevator (Taped) | `/assets/textures/PNG/door_elevator_tape.png` | East perimeter taped service elevator door |
| Metal Structure (Bolts) | `/assets/textures/PNG/metal_structure_bolts.png` | Industrial bolted cover crates |
| Metal Structure | `/assets/textures/PNG/metal_structure.png` | Industrial steel cover crates |
