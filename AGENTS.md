# Agent Guidelines — Robot Arena

- Use installed game development skills when relevant.
- Consult ASSETS.md before creating any model or referencing any texture.
- Separate rendering (src/render) from gameplay logic (src/game).
- All movement must be frame-rate independent (multiply by delta seconds).
- Reuse geometry and materials via a shared registry. Never create a new geometry or material inside the render loop.
- All gameplay numbers live in src/game/config.ts.
- Target 60 FPS on desktop.
- Test a mechanic before declaring it complete.
- Record progress in PROGRESS.md after every milestone.
- Enemy and weapon animation is procedural (bob, rotate, scale, kick, fade). Do not use AnimationMixer, FBXLoader, SkeletonUtils, or GLTFLoader.
- Use only OBJLoader + MTLLoader for external meshes.
- All environment textures come from public/assets/textures/PNG. Do not invent texture paths.
- Do not load any file under public/assets/robot/FBX/, public/assets/robot/Blend/, public/assets/guns/FBX/, public/assets/guns/Blends/, or any file whose name starts with Preview, Sample, or License.
- Audio assets live in public/assets/audio/. Use Web Audio API for SFX and HTMLAudioElement for streaming music, unlocked on first user gesture, with paths and volumes in src/game/config.ts.
- The visual style is liminal / abandoned indoor pool complex — dim, foggy, concrete and tile. Not a bright Robot arcade.