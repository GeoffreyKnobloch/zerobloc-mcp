<p align="center">
  <img src="./assets/social-preview-1280x640.png" alt="ZeroBloc MCP by NEANT TV — Stop shipping graybox AI games" width="100%" />
</p>

<h1 align="center">ZeroBloc MCP — by <a href="https://neant.tv">NEANT TV</a></h1>

<p align="center">
  <strong>The all-in-one, zero-dependency AI game dev MCP &amp; CLI. Works with ANY browser game (Three.js, Babylon, Phaser, PixiJS, Godot HTML5, Unity WebGL) plus 5 playable Zero-Bloc 3D starters, inline vision playtesting, pure-JS GLB inspection, offline .wav SFX synthesis, free CC0 Poly Haven PBR/3D models, unit-checked .neant rules, and headless Blender polish.</strong>
</p>

<p align="center">
  <a href="https://github.com/GeoffreyKnobloch/zerobloc-mcp/actions/workflows/ci.yml"><img src="https://github.com/GeoffreyKnobloch/zerobloc-mcp/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://geoffreyknobloch.github.io/zerobloc-mcp/">Interactive Sandbox</a> ·
  <a href="https://neant.tv/tools/zerobloc-mcp">Docs on neant.tv</a> ·
  <a href="https://github.com/GeoffreyKnobloch/zerobloc-mcp/releases/latest">Release v1.1.0</a> ·
  <a href="./LICENSE">MIT License</a>
</p>

---

> Built by **[NEANT TV](https://neant.tv)** while engineering our own browser WebGPU 3D games — open-sourced with **0 runtime dependencies** so learning developers and AI coding agents can build, hear, inspect, and playtest genuinely great games at **$0 cost**.

---

## Why ZeroBloc MCP Is the One Game-Dev MCP You Install First

| Capability | What It Unlocks for Your AI Agent & Workflow |
| :--- | :--- |
| **Multimodal Headless Playtester** | `zerobloc_audit_game` & `zerobloc_playtest_session` boot muted headless Chrome on **any** local browser game (Three.js, Babylon, Phaser, Godot HTML5, Unity WebGL), drive real keyboard combos + mouse clicks/drags/wheel, catch 404 asset failures & console errors, verify `framesChanged`, test desktop & mobile viewports, and return **inline MCP vision images** so your AI actually *sees* the game. |
| **5 Playable Zero-Bloc 3D Starters** | `arena_action`, `cozy_sandbox`, `duel_combat`, `platformer_3d` (coyote time + jump buffer + double jump), and `topdown_roguelite` (cursor aim + dodge-dash + drone waves) — clean ES modules + live **`[F2]` Studio Tweak Drawer** + `AGENTS.md` / `CLAUDE.md` / `.cursor/rules`. |
| **Offline `.wav` Game SFX Synthesizer** | `zerobloc_generate_sfx` writes crisp, royalty-free 44.1 kHz `.wav` SFX (`jump`, `dash`, `laser`, `coin`, `hit_light`, `hit_heavy`, `explosion`, `sword_slash`, `footstep`, `powerup`, `ui_click`, `shield_block`) straight into `assets/sfx/` in `< 5 ms` — zero external audio URLs, works in any engine. |
| **Pure-JS Binary `.glb` Inspector** | `zerobloc_inspect_glb` parses any `.glb` in `< 3 ms` with **no Blender required**: exact metric bounding box, floating `minY` pivot alerts, triangle counts, **exact animation clip names** (so AI never guesses `AnimationMixer` names), and glossy plastic material checks. |
| **Free CC0 Poly Haven PBR, HDRIs & 3D Models** | `zerobloc_pbr_search` & `zerobloc_pbr_fetch` pull commercial-safe CC0 `_diff/_nor/_arm` textures, HDRIs, and photogrammetry 3D models with zero API keys or logins. |
| **Universal Project Doctor** | `zerobloc_inspect_project` scans any existing game repo, detects the engine, maps assets, and flags unclamped `dt`, `setInterval` loops, missing resize handlers, and untextured cube slop. |
| **`.neant` Unit-Checked Rules & Blender Polish** | Compiles physical-unit game balance (`m`, `ms`, `f`, `hp`, `m/s`, `hz`) with invariant proofs in `< 10 ms`, plus bundles a headless Blender 4.x/5.x GLB lookdev polisher (`Y=0` pivot, metric scale, `LOD0+LOD1`) and optional BYOK `FAL_KEY` 3D routing. |
| **Built-In MCP Prompts & Resources** | Ships 3 slash prompts (`build_my_first_3d_game`, `upgrade_graybox_game`, `playtest_and_fix_loop`) and 2 cheat-sheet resources (`neant-grammar`, `game-feel-recipes`). |

---

## Quick Start (30 Seconds — Node.js 22+)

```sh
# 1. Scaffold any of the 5 playable 3D starters
npx -y https://github.com/GeoffreyKnobloch/zerobloc-mcp/releases/latest/download/zerobloc-mcp.tgz init my-platformer --template platformer_3d

# 2. Generate royalty-free offline .wav sound effects
npx -y https://github.com/GeoffreyKnobloch/zerobloc-mcp/releases/latest/download/zerobloc-mcp.tgz sfx jump --project ./my-platformer
npx -y https://github.com/GeoffreyKnobloch/zerobloc-mcp/releases/latest/download/zerobloc-mcp.tgz sfx coin --project ./my-platformer

# 3. Play locally (press F2 to live-tune physics & art universes!)
npx -y https://github.com/GeoffreyKnobloch/zerobloc-mcp/releases/latest/download/zerobloc-mcp.tgz dev ./my-platformer
```

Audit any existing game project or inspect any `.glb`:

```sh
npx -y https://github.com/GeoffreyKnobloch/zerobloc-mcp/releases/latest/download/zerobloc-mcp.tgz doctor ./my-game
npx -y https://github.com/GeoffreyKnobloch/zerobloc-mcp/releases/latest/download/zerobloc-mcp.tgz inspect-glb ./my-game/assets/hero.glb
npx -y https://github.com/GeoffreyKnobloch/zerobloc-mcp/releases/latest/download/zerobloc-mcp.tgz audit http://localhost:5173 --viewport mobile
```

---

## Connect to Your AI Coding Agent (MCP)

Works natively with **Antigravity**, **Claude Code**, **Cursor**, **OpenAI Codex**, **Claude Desktop**, and **Windsurf**.

```json
{
  "mcpServers": {
    "zerobloc": {
      "command": "npx",
      "args": [
        "-y",
        "https://github.com/GeoffreyKnobloch/zerobloc-mcp/releases/latest/download/zerobloc-mcp.tgz",
        "serve",
        "--workspace",
        "/absolute/path/to/your/games-folder"
      ]
    }
  }
}
```

### Add the Agent Skill (`skills.sh`)

```sh
npx skills add GeoffreyKnobloch/zerobloc-mcp
```

---

## Full MCP Surface (13 Tools · 3 Prompts · 2 Resources)

| Tool | Purpose |
| :--- | :--- |
| `zerobloc_list_universes` | Lists 6 calibrated Art Universes & free CC0 Poly Haven PBR starter packs. |
| `zerobloc_init_game` | Scaffolds `arena_action`, `cozy_sandbox`, `duel_combat`, `platformer_3d`, or `topdown_roguelite`. |
| `zerobloc_inspect_project` | Diagnoses ANY existing game repo (engine, assets, unclamped `dt`, missing resize, graybox slop). |
| `zerobloc_validate_spec` | Rejects placeholder/graybox plans and enforces fixed-step + real asset specs. |
| `zerobloc_compile_rules` | Unit-checks (`m`, `ms`, `f`, `hp`, `m/s`, `hz`) and compiles `rules.neant` to JS/TS. |
| `zerobloc_pbr_search` | Searches free CC0 Poly Haven textures, HDRIs, and 3D models. |
| `zerobloc_pbr_fetch` | Downloads CC0 Poly Haven PBR maps, HDRIs, or 3D glTF bundles into `assets/`. |
| `zerobloc_generate_sfx` | Synthesizes 12 royalty-free 44.1 kHz `.wav` SFX offline into `assets/sfx/`. |
| `zerobloc_inspect_glb` | Pure-JS binary `.glb` audit in `< 3 ms`: bounds, pivot `minY`, tris, **animation clip names**, roughness. |
| `zerobloc_audit_game` | Muted headless Chrome audit (desktop/mobile) + 404 tracking + FPS + **inline vision screenshot**. |
| `zerobloc_playtest_session` | Scripted playtest (`hold`, `tap`, `combo`, `mouseMove`, `mouseClick`, `mouseDrag`, `wheel`, `eval`, `screenshot`) + frame-diff + **inline vision keyframes**. |
| `zerobloc_forge_3d` | Smart 3D generator routing + anti-slop prompts offline, or BYOK `FAL_KEY` generation. |
| `zerobloc_polish_glb` | Headless Blender 4.x/5.x studio polisher (`Y=0` pivot, metric scale, `LOD0+LOD1`, preview PNG). |

---

Built by **[NEANT TV](https://neant.tv/?utm_source=zerobloc&utm_medium=readme&utm_campaign=developer_tools)** — play our live zero-install WebGPU games & Watch Together hub at **[neant.tv](https://neant.tv)** · More open-source MCP tools: [DropBridge MCP](https://github.com/GeoffreyKnobloch/dropbridge-mcp) · [ConfigSkiff MCP](https://github.com/GeoffreyKnobloch/configskiff-mcp).
