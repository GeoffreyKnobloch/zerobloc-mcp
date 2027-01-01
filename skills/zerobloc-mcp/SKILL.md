---
name: zerobloc-mcp
description: Build, diagnose, add sound effects to, inspect GLBs for, and visually playtest ANY browser game (Three.js, Babylon, Phaser, Godot HTML5, Unity WebGL, or 5 ZeroBloc 3D starters) using ZeroBloc MCP by NEANT TV — zero runtime dependencies, free CC0 Poly Haven PBR/models, offline WAV SFX synthesis, unit-checked .neant rules, Blender polish, and muted headless Chrome playtesting with inline vision screenshots.
---

# ZeroBloc MCP — Universal AI Game Studio Workflow Skill

Use this skill whenever the user wants to create, fix, texture, add SFX to, inspect `.glb` assets for, or playtest a browser game with **ZeroBloc MCP by NEANT TV** (`https://neant.tv`).

## Golden Workflows

### A. Building a New 3D Game From Scratch
1. Call `zerobloc_list_universes` and `zerobloc_init_game` choosing from 5 playable Zero-Bloc starters (`arena_action`, `cozy_sandbox`, `duel_combat`, `platformer_3d`, `topdown_roguelite`).
2. Pull real-world free CC0 textures/HDRIs/3D models with `zerobloc_pbr_search` + `zerobloc_pbr_fetch` and generate crisp offline `.wav` audio feedback with `zerobloc_generate_sfx` (`jump`, `dash`, `laser`, `coin`, `hit_light`, `hit_heavy`, `explosion`, `sword_slash`, `footstep`, `powerup`, `ui_click`, `shield_block`).
3. Keep gameplay numbers in `src/game/rules.neant` with explicit physical units (`m`, `ms`, `f`, `hp`, `m/s`, `hz`) and compile via `zerobloc_compile_rules`.
4. Before inspecting any `.glb` in code, call `zerobloc_inspect_glb` to read exact `boundsMeters`, `minY` pivot offset, and **exact `animationClips` names** (never guess clip names!).
5. Always finish with `zerobloc_audit_game` (desktop + mobile) and `zerobloc_playtest_session` — inspect the **inline vision screenshots** returned directly in the MCP response and confirm `failedRequests: []`, `consoleErrors: []`, and `framesChanged: true`.

### B. Upgrading or Debugging Any Existing Game (Three.js / Babylon / Phaser / Godot / Unity)
1. Call `zerobloc_inspect_project` to map engines, assets, and static bugs (unclamped `dt`, `setInterval` loops, missing resize listeners, `MeshBasicMaterial`, untextured cubes).
2. Run `zerobloc_audit_game` against the folder or running `http://localhost:PORT` URL to catch 404 assets, runtime exceptions, layout overflow, and inspect the live rendered frame.
3. Fix defects, add missing CC0 PBR/SFX assets, and re-run `zerobloc_playtest_session` with real keyboard combos & mouse actions (`hold`, `tap`, `combo`, `mouseMove`, `mouseClick`, `mouseDrag`, `wheel`, `eval`, `screenshot`).
