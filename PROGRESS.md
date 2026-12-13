# Robot Arena — Progress

## Milestones

- [x] M0 — scene renders (canvas, ground plane, light, resize, render loop)
- [x] M1 — player controller (WASD, mouse-look, jump, sprint, cylinder/AABB collision, step-up & ground heights)
- [x] M2 — environment from primitives + textures (30×30 enclosed liminal pool complex, sunken basin, steps, fog, ceiling lights, pillars, crates)
- [x] M3 — weapon viewmodel + shooting + reload (`Pistol.obj` attached to camera, unified raycast, muzzle flash, tracers, pooled bullet decals)
- [x] M4 — enemies from `Robot.obj` (3 tiers via tint+scale, obstacle-aware steering, attack, procedural bob/lunge/hit-flash/death)
- [x] M5 — waves, HUD, restart (wave progression, score/kills, liminal HUD, title/pause/game-over overlays)
- [x] M6 — polish, `CREDITS.md`, TypeScript/production build & Playwright verification
- [x] M7 — expanded 50×50 liminal pool arena & additional PNG textures (keeping `AGENTS.md` strict)
- [x] M8 — audio integration (`pistol_shot.mp3`, `reload.wav`, `pause_music.mp3`)

## Log

- **M1–M2 Fix:** Replaced untextured open floor & buried basin with enclosed 30×30 textured pool complex (`pool_tiles*`, `wall_concrete_dirt.png`, `ceiling_medium_light_on/off.png`, `door_emergency_exit_boarded.png`), fixed inverted ceiling normals, and replaced broken feet-only collision with full-height cylinder/box collision + walkable pool steps & crates.
- **M3 Fix:** Attached `Pistol.obj` directly to `camera`, added procedural reload tilt/drop animation, fixed unified enemy+world raycasting, fixed shared-material opacity bug in `VfxPool`, and added bullet tracers + pooled surface bullet decals.
- **M4 Fix:** Loaded `Robot.obj` + `Robot.mtl` once with tier tinting and normalized scaling, fixed `Enemy` tier health/state lookup & player damage, added obstacle-aware steering, and wired `EnemyViewManager` + `WaveManager` into the main loop.
- **M5 Complete:** Added `WaveManager`, `GameHud` (title/pause/game-over/restart), trauma camera shake, and diagnostics interface.
- **M6 Complete:** Added `CREDITS.md`, `playwright.config.ts`, and `tests/smoke.spec.ts`; verified `npm run build` and `npm test` pass with zero console/404 errors.
- **M7 Complete:** Expanded arena from 30×30 to 50×50 (`halfSize: 25`, `wallHeight: 5.0`, 16×16 central pool basin), added 8 pillars, 2 tiled partition walls, 4 walkable raised corner platforms, 10 crates, 8 perimeter spawn points, and additional PNG textures from `public/assets/textures/PNG/` (`pool_tiles_no_diving.png`, `pool_tiles_line_broken.png`, `pool_tiles_small_pattern_broken.png`, `pool_side_vent.png`, `pool_wall_uneven_dirt.png`, `pool_water_tiles_vent.png`, `wall_blue_panel.png`, `metal_structure.png`, `ceiling_medium_vent.png`, `ceiling_medium_open.png`, `door_emergency_exit_tape.png`, `door_emergency_exit_sign.png`, `door_elevator_tape.png`). Verified `npx tsc --noEmit` and `npm test` pass cleanly.
- **M8 Complete:** Renamed audio files in `public/assets/audio/` to `pistol_shot.mp3`, `reload.wav`, and `pause_music.mp3`; updated `AGENTS.md`, `ASSETS.md`, and `CREDITS.md`; added `AudioManager` (`src/game/audio.ts`) wired to weapon fire, reload, pause mode, and `KeyM` mute toggle. Verified `npm run build` passes.
