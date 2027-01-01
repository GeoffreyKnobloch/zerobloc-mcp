<p align="center">
  <img src="./assets/social-preview-1280x640.png" alt="ZeroBloc MCP by NEANT TV — Stop shipping graybox AI games" width="100%" />
</p>

<h1 align="center">ZeroBloc MCP — by <a href="https://neant.tv">NEANT TV</a></h1>

<p align="center">
  <strong>Stop shipping graybox AI games. Zero-dependency CLI &amp; MCP studio kit that gives learning developers and AI coding agents a real 3D starter, free CC0 PBR textures, an anti-slop scene gate, unit-checked game rules, Blender GLB polish, and muted headless Chrome playtesting.</strong>
</p>

<p align="center">
  <a href="https://geoffreyknobloch.github.io/zerobloc-mcp/">Interactive Demo</a> ·
  <a href="https://github.com/GeoffreyKnobloch/zerobloc-mcp/releases/latest">Release &amp; Tarball</a> ·
  <a href="./SECURITY.md">Security</a> ·
  <a href="./LICENSE">MIT License</a>
</p>

---

> Built by **[NEANT TV](https://neant.tv)** while engineering our own browser WebGPU 3D games — extracted into a clean, zero-dependency, MIT-licensed starter kit and MCP server so learning developers can build genuinely good 3D games with AI at **$0 cost**.

---

## Why Most AI-Made Games Feel Broken (And How ZeroBloc Fixes It)

When you ask an AI coding agent to build a 3D game from scratch, five things usually go wrong:

1. **Graybox cube slop:** Untextured `BoxGeometry` primitives with flat colors and harsh default lights.
2. **Blind coding without playtesting:** The AI never boots the browser, never presses `WASD`, and never checks FPS or console errors.
3. **Broken math & mixed units:** Mixing `ms` vs `s` or `cm` vs `m` breaks movement, hitboxes, and cooldowns.
4. **Messy AI 3D models:** Raw `.glb` files float off the floor, arrive 20 meters tall, or look like shiny plastic.
5. **Unreadable spaghetti code:** One 2,000-line file where a learning developer cannot understand fixed-step physics or game feel.

**ZeroBloc MCP** solves all five inside one zero-dependency package:

| Studio Layer | What You Get Out of the Box |
| :--- | :--- |
| **3 Playable Zero-Bloc Starters** | `arena_action` (hover-striker arena), `cozy_sandbox` (sunlit oak workshop), and `duel_combat` (frame-accurate 3D martial duel). Small readable ES modules (`feel.js`, `tweakStore.js`, `materials.js`, `sculptedKit.js`, `qualityGate.js`) + live **`[F2]` Studio Tweak Drawer**. |
| **6 Calibrated Art Universes** | `broadcast_arena`, `cyber_rain`, `gothic_ruins`, `cozy_workshop`, `forza_daylight`, and `deep_space_noir` — three-point lighting, fog, and ACES filmic exposure calibrated from frame 1. |
| **Free CC0 Photogrammetry PBR** | Built-in **Poly Haven** zero-auth search & downloader (`_diff/_nor/_arm` + HDRIs) — 100% commercial-safe CC0 surfaces with zero API keys. |
| **Live Anti-Slop Scene Gate** | `zerobloc_audit_game` boots muted headless Chrome, runs `window.__ZEROBLOC_AUDIT__()`, rejects raw untextured primitive cubes and unlit world meshes, samples FPS, and captures screenshots. |
| **Headless AI Playtesting** | `zerobloc_playtest_session` drives real timed keyboard inputs (`KeyW`, `Space`, `KeyJ`, `KeyK`, `F2`) in muted headless Chrome, checks state deltas, p95 frame pacing, console errors, and PNG keyframes. |
| **`.neant` Unit-Checked Rules** | 1-page declarative game rules file where every number requires an explicit physical unit (`m`, `cm`, `ms`, `s`, `f`, `hp`, `m/s`, `deg`, `%`, `hz`) and compiles with balance invariants in `< 10 ms`. |
| **Optional Blender GLB Polish & BYOK 3D Forge** | Bundled headless Blender 4.x/5.x studio polisher (`Y=0` pivot, metric scale, anti-plastic roughness, `LOD0 + LOD1`, preview render) + optional BYOK `FAL_KEY` smart 3D model routing (Hunyuan 3D / Rodin / TRELLIS.2 / Meshy). |

---

## Quick Start (30 Seconds — Node.js 22+)

Scaffold and launch your first playable Zero-Bloc 3D game with zero npm installs required:

```sh
npx -y https://github.com/GeoffreyKnobloch/zerobloc-mcp/releases/latest/download/zerobloc-mcp.tgz init my-arena --template arena_action
npx -y https://github.com/GeoffreyKnobloch/zerobloc-mcp/releases/latest/download/zerobloc-mcp.tgz dev ./my-arena
```

Open `http://127.0.0.1:4173` and press **`F2`** to tweak movement speed, dash impulse, camera spring stiffness, HDR exposure, and Art Universes live while playing!

Fetch real CC0 Poly Haven photogrammetry textures straight into your game:

```sh
npx -y https://github.com/GeoffreyKnobloch/zerobloc-mcp/releases/latest/download/zerobloc-mcp.tgz pbr fetch asphalt_04 --project ./my-arena
```

Audit and playtest your game from the terminal:

```sh
npx -y https://github.com/GeoffreyKnobloch/zerobloc-mcp/releases/latest/download/zerobloc-mcp.tgz audit ./my-arena --screenshot ./my-arena/frame.png
npx -y https://github.com/GeoffreyKnobloch/zerobloc-mcp/releases/latest/download/zerobloc-mcp.tgz playtest ./my-arena --screenshots ./my-arena/shots
```

---

## Connect to Your AI Coding Agent (MCP)

Works with **Antigravity**, **Claude Code**, **Cursor**, **OpenAI Codex**, and **Windsurf**.

### `mcp_config.json` (Antigravity / Cursor / Claude Desktop)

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

Every scaffolded project also includes ready-to-use **`AGENTS.md`**, **`CLAUDE.md`**, and **`.cursor/rules/zerobloc.mdc`** so your AI agent automatically follows Zero-Bloc standards.

---

## MCP Tool Reference (10 Tools)

| Tool | Purpose |
| :--- | :--- |
| `zerobloc_list_universes` | Lists all 6 calibrated Art Universes and their curated CC0 Poly Haven PBR starter packs. |
| `zerobloc_init_game` | Scaffolds a playable Zero-Bloc 3D project (`arena_action`, `cozy_sandbox`, or `duel_combat`). |
| `zerobloc_validate_spec` | Checks `spec.json` for Zero-Bloc compliance (no graybox/placeholder plans, valid tick rate, real asset plan). |
| `zerobloc_compile_rules` | Parses, unit-checks, proves balance invariants, and compiles `rules.neant` to JS or TypeScript. |
| `zerobloc_pbr_search` | Searches free CC0 Poly Haven photogrammetry textures, HDRIs, and models. |
| `zerobloc_pbr_fetch` | Downloads CC0 Poly Haven `_diff/_nor/_arm` maps or HDRIs straight into `assets/pbr/` or `assets/hdri/`. |
| `zerobloc_audit_game` | Boots muted headless Chrome, runs `window.__ZEROBLOC_AUDIT__()`, samples FPS, checks errors, saves optional PNG. |
| `zerobloc_playtest_session` | Sends timed keyboard actions (`hold`/`tap`/`wait`/`screenshot`), verifies movement/state deltas & frame pacing. |
| `zerobloc_forge_3d` | Smart 3D model routing + anti-slop prompts offline, or direct BYOK `FAL_KEY` GLB generation. |
| `zerobloc_polish_glb` | Runs bundled headless Blender 4.x/5.x studio polisher (`Y=0`, metric scale, `LOD0+LOD1`, preview PNG). |

---

## Security & Privacy

- **Canonical realpath workspace jail:** All reads/writes are strictly confined inside `--workspace` / `ZEROBLOC_WORKSPACE_ROOT` (traversal, UNC paths, null bytes, and escaping symlinks are rejected).
- **Localhost-only browser auditing:** `zerobloc_audit_game` and `zerobloc_playtest_session` only navigate to `localhost` / `127.0.0.1`.
- **Silent, clean headless browser:** Always launches Chrome with `--headless=new --mute-audio` and closes cleanly via CDP `Browser.close` in `finally`.
- **Zero telemetry & BYOK:** No accounts, no tracking, no paid subscriptions required. See [SECURITY.md](SECURITY.md).

---

Built by **[NEANT TV](https://neant.tv/?utm_source=zerobloc&utm_medium=readme&utm_campaign=developer_tools)** — play our live zero-install WebGPU games & Watch Together hub at **[neant.tv](https://neant.tv)** · More open-source MCP tools: [DropBridge MCP](https://github.com/GeoffreyKnobloch/dropbridge-mcp) · [ConfigSkiff MCP](https://github.com/GeoffreyKnobloch/configskiff-mcp).
