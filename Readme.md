# Robot Arena

A 3D first-person arena shooter built with **Three.js**, **TypeScript**, and **Vite**, set in an abandoned indoor pool complex.

## Features

- **Liminal Pool Complex**: Recessed pool basin with steps, shallow water, concrete perimeter walls, partition walls, pillars, crates, and overhead lighting.
- **Wave-Based Combat**: Escalating waves of 3 robot tiers (`tier1`, `tier2`, `tier3`) with procedural animations, hit-flash feedback, and knockback/separation.
- **Weapon Progression**: 3 weapon tiers (`9MM SIDEARM`, `HEAVY MAGNUM`, `TACTICAL CARBINE`) with distinct damage, fire rate, magazine size, reload time, recoil, and tracer styles.
- **VFX & Audio**: Pooled muzzle flashes, sparks, tracers, and bullet decals, plus Web Audio API weapon SFX and mode-aware background music (`title`, `playing`, `paused`).

## Controls

- **Move**: `W` `A` `S` `D`
- **Sprint**: `Shift`
- **Jump**: `Space`
- **Look**: Mouse (Pointer Lock)
- **Fire**: Left Mouse Button
- **Reload**: `R`
- **Mute / Unmute**: `M`

## Getting Started

```bash
npm install
npm run dev
```

## Scripts

- `npm run dev` — Start the Vite development server.
- `npm run build` — Type-check with `tsc` and build for production into `dist/` (only referenced assets from `public/` are copied).
- `npm run preview` — Preview the production build locally.
- `npm test` — Run the Playwright end-to-end smoke test suite (`tests/smoke.spec.ts`).

## Project Structure

- `src/game/` — Frame-rate-independent gameplay logic (`config.ts`, `player.ts`, `weapon.ts`, `enemy.ts`, `waves.ts`, `collision.ts`, `audio.ts`, `input.ts`, `loop.ts`)
- `src/render/` — Three.js scene, camera, environment, OBJ/MTL loaders, VFX pool, and shared geometry/material registry
- `src/ui/` — HUD, title/pause/game-over overlays
- `tests/` — Playwright smoke and gameplay verification tests
- `vite.config.ts` — Production build configuration with selective public asset copying


## Configuration

All gameplay constants (player stats, weapon tiers, enemy tiers, arena dimensions, audio volumes, render settings) live in `src/game/config.ts`


## Assets 

Full asset inventory is in `ASSETS.md`. Full attribution and license details are in `CREDITS.md`.

---

Built with Three.js · TypeScript · Vite
