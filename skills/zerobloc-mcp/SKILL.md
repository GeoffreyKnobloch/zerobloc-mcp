---
name: zerobloc-mcp
description: Build high-craft 3D browser games with AI without graybox cube slop using ZeroBloc MCP by NEANT TV — scaffold playable WebGPU/WebGL2 games, fetch free CC0 Poly Haven PBR textures & HDRIs, compile unit-checked .neant game rules, polish GLB models in headless Blender, and verify gameplay with muted headless Chrome playtesting.
---

# ZeroBloc MCP — AI Game Studio Workflow Skill

Use this skill whenever the user wants to build, upgrade, debug, or playtest a 3D web game using **ZeroBloc MCP by NEANT TV** (`https://neant.tv`).

## Golden Loop (Always Follow In Order)

1. **Scaffold Cleanly (`zerobloc_init_game`)**:
   - Choose `arena_action`, `cozy_sandbox`, or `duel_combat` and one of the 6 calibrated Art Universes (`zerobloc_list_universes`).
   - Keep simulation deterministic inside `FixedStepAccumulator` and expose new feel parameters in `createTweakStore()` so the developer can feel edits live with **`[F2]`**.
2. **Real Materials First (`zerobloc_pbr_search` + `zerobloc_pbr_fetch`)**:
   - Never leave untextured raw primitives (`BoxGeometry` + `MeshBasicMaterial`) in the scene.
   - Fetch free commercial-safe **CC0 Poly Haven** textures (`_diff/_nor/_arm`) and HDRIs directly into `assets/pbr/` or `assets/hdri/`, or compose sculpted beveled/lathed PBR assemblies.
3. **Unit-Checked Rules (`zerobloc_compile_rules`)**:
   - Store movement speeds, cooldowns, reach, damage, and frame timings in `src/game/rules.neant` with explicit physical units (`m`, `cm`, `ms`, `s`, `f`, `hp`, `m/s`, `deg`, `%`, `hz`).
   - Recompile after edits so the compiler proves every physical unit and balance invariant before running the browser.
4. **3D Assets & Studio Lookdev (`zerobloc_forge_3d` + `zerobloc_polish_glb`)**:
   - Use `zerobloc_forge_3d` to pick the optimal 3D generator role (weapon/vehicle -> Hunyuan 3D, character/boss -> Rodin v2.5, architecture -> TRELLIS.2, furniture -> Meshy v6) and generate anti-slop prompts (or forge directly when BYOK `FAL_KEY` is set).
   - Always pass raw `.glb` files through `zerobloc_polish_glb` (Blender headless) to snap ground pivot to `Y=0`, normalize metric height, guard anti-plastic roughness, and build `LOD1`.
5. **Audit & Playtest Before Saying "Done" (`zerobloc_audit_game` + `zerobloc_playtest_session`)**:
   - Run `zerobloc_audit_game` to verify `rawBlocCount === 0`, `score >= 80`, non-blank canvas, FPS, and zero console/page errors.
   - Run `zerobloc_playtest_session` with timed keyboard actions (`hold`/`tap`/`screenshot`) and visually inspect the saved screenshots before concluding.

