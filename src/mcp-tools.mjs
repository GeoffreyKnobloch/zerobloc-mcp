// ============================================================================
// ZeroBloc MCP by NEANT TV - 20 Focused Tools, 5 Prompts & 3 Resources (v1.3)
// ============================================================================
import fs from "node:fs";
import { listUniversePresets, VALID_UNIVERSE_IDS } from "./universes.mjs";
import { validateGameSpec, VALID_TEMPLATES } from "./spec-validator.mjs";
import { compileNeantRules } from "./rules-compiler.mjs";
import { scaffoldGameProject } from "./templates.mjs";
import { fetchPolyHavenAsset, getUniversePbrPack, searchPolyHaven } from "./pbr-scans.mjs";
import { forge3DAssetWithFal, ROLE_TO_ENGINE } from "./asset-forge.mjs";
import { polishGlbWithBlender } from "./blender-polish.mjs";
import { inspectGlbFile } from "./glb-inspector.mjs";
import { generateSfxWavFile, VALID_SFX_PRESETS } from "./sfx-synth.mjs";
import { generateMusicWavFile, VALID_MUSIC_PRESETS } from "./music-synth.mjs";
import { generatePbrTexturePack, VALID_TEXTURE_PRESETS } from "./texture-synth.mjs";
import { generateSpriteSheetFiles, VALID_SPRITE_PRESETS } from "./sprite-synth.mjs";
import { generateSkyboxFiles, VALID_SKYBOX_PRESETS } from "./skybox-synth.mjs";
import { generateTslShaderFiles, VALID_TSL_PRESETS } from "./tsl-shader-synth.mjs";
import { designAndVerifyLevel, VALID_LEVEL_GENRES } from "./level-designer.mjs";
import { exportPlayableGameZip } from "./game-exporter.mjs";
import { inspectGameProject } from "./project-doctor.mjs";
import { auditGame, runPlaytestSession, VIEWPORT_PRESETS } from "./playtest-engine.mjs";
import { resolveInWorkspace } from "./security.mjs";

export const MCP_INSTRUCTIONS = [
  "ZeroBloc MCP by NEANT TV is the all-in-one zero-dependency studio toolkit that helps beginners with zero experience and AI coding agents build, hear, verify, playtest, and share real 3D & 2D games without graybox cube slop.",
  "Works with 6 built-in playable starters (5 3D + 1 100% offline animated 2D starter, all with mobile touch controls & Pause/Restart/Best Score) AND any existing Three.js WebGPU/WebGL2, Babylon, Phaser, PixiJS, Godot HTML5, or Unity WebGL project.",
  "Full zero-to-shipped loop: zerobloc_init_game or zerobloc_inspect_project -> zerobloc_design_level (proves reachability!) -> zerobloc_generate_textures / zerobloc_generate_skybox / zerobloc_generate_tsl_shader / zerobloc_generate_sprites / zerobloc_pbr_fetch + zerobloc_generate_sfx + zerobloc_generate_music + zerobloc_inspect_glb -> zerobloc_compile_rules -> zerobloc_audit_game & zerobloc_playtest_session (inline vision screenshots + autoFixHints!) -> zerobloc_export_game (1-click itch.io shareable ZIP)."
].join(" ");

export const MCP_RESOURCES = Object.freeze([
  {
    uri: "zerobloc://cheatsheet/neant-grammar",
    name: "Neant Declarative Rules (.neant) Cheat Sheet",
    description: "1-page reference of .neant physical units, blocks, and balance invariants.",
    mimeType: "text/markdown",
    text: `# .neant Declarative Game Rules Cheat Sheet

Every numeric value MUST carry an explicit physical unit so AI agents never confuse ms/s or cm/m:
- Length: \`m\`, \`cm\` · Time / Frames: \`ms\`, \`s\`, \`f\` (60 Hz) · Speed / Accel: \`m/s\`, \`m/s2\`
- Health / Score / Counts: \`hp\`, \`pts\`, \`count\` · Angles / Ratios / Freq: \`deg\`, \`%\`, \`x\`, \`hz\`

Blocks: \`game <id>:\`, \`physics:\`, \`camera:\`, \`player:\`, \`action <id>:\`, \`invariants:\`
Invariants: \`positive_speeds\`, \`fixed_step_safe\`, \`actions_have_recovery\`, \`hp_positive\`
`
  },
  {
    uri: "zerobloc://cheatsheet/game-feel-recipes",
    name: "Game Feel & Zero-Bloc PBR Craft Recipes",
    description: "Proven studio baseline values for coyote time, hitstop, camera springs, and physically plausible PBR roughness.",
    mimeType: "text/markdown",
    text: `# Zero-Bloc Game Feel & PBR Craft Baseline

## Feel Numbers That Make Any Prototype Feel Tight
- **Fixed timestep**: \`60 hz\` (or \`120 hz\` for fast vehicles/fighters). Always clamp raw \`dt <= 0.05 s\`.
- **Platformer jumps**: Coyote time \`100-140 ms\`, jump input buffer \`100-140 ms\`, gravity \`24-32 m/s2\`.
- **Hitstop (impact freeze)**: Light hit \`2-4 f\`, heavy hit \`7-10 f\`, dash burst \`1-2 f\`.
- **Camera follow spring**: Critically damped \`omega = 10-16\`, \`dampingRatio = 0.85-1.0\`.

## PBR Roughness Guardrails (Avoid Glossy Plastic!)
- Raw stone / concrete / matte asphalt: \`roughness 0.78 - 0.92\`, \`metalness 0.0 - 0.08\`
- Wood / fabric / skin / leather: \`roughness 0.55 - 0.85\`, \`metalness 0.0\`
- Brushed steel / titanium: \`roughness 0.28 - 0.42\`, \`metalness 0.75 - 0.92\`
- Polished gold / chrome trim: \`roughness 0.16 - 0.28\`, \`metalness 0.88 - 0.96\`
`
  },
  {
    uri: "zerobloc://cheatsheet/2d-and-level-design",
    name: "2D Sprite, Level Reachability & itch.io Shipping Guide",
    description: "Best practices for ASCII level verification, pixel-art sprite sheets, looping BGM, mobile touch controls, and itch.io HTML5 ZIP uploads.",
    mimeType: "text/markdown",
    text: `# 2D Sprites, Level Reachability & Sharing Guide

## Never Guess 2D/3D Coordinates by Hand
- Call \`zerobloc_design_level\` with \`genre\` (\`platformer\`, \`arena\`, \`dungeon\`, \`topdown_rooms\`, \`racetrack\`) or your own ASCII grid (\`#\`, \`.\`, \`P\`, \`G\`, \`C\`, \`E\`, \`H\`).
- ZeroBloc mathematically proves via BFS + Newtonian jump-arc kinematics that \`G\` and every \`C\` are reachable from \`P\`.

## Crisp 2D Pixel Art & Seamless Audio
- Always disable smoothing on pixel-art canvases: \`ctx.imageSmoothingEnabled = false;\`.
- Generate sprites via \`zerobloc_generate_sprites\`, seamless PBR textures via \`zerobloc_generate_textures\`, SFX via \`zerobloc_generate_sfx\`, and looping BGM via \`zerobloc_generate_music\`.

## 1-Click Sharing (itch.io / Cloudflare Pages / Netlify Drop)
- Always use relative paths (\`./assets/...\`, never \`/assets/...\`) so itch.io iframes load every asset.
- Run \`zerobloc_export_game\` to verify zero missing references and generate \`exports/<slug>-itch.zip\`.
`
  }
]);

export const MCP_PROMPTS = Object.freeze([
  {
    name: "build_my_first_3d_game",
    description: "Guided zero-experience workflow to design, build, texture, score with SFX+music, playtest, and export a polished first 3D game.",
    arguments: [
      { name: "idea", description: "Short description of the game you want to make", required: true },
      { name: "template", description: "Preferred starter: arena_action, cozy_sandbox, duel_combat, platformer_3d, or topdown_roguelite", required: false }
    ],
    render: async (args) => ({
      description: "Build a polished first 3D game with ZeroBloc MCP",
      messages: [{
        role: "user",
        content: {
          type: "text",
          text: `Let's build a playable, zero-graybox 3D game based on this idea: "${args.idea || "a fast sci-fi hover arena"}".\n1. Call zerobloc_list_universes and scaffold with zerobloc_init_game (${args.template || "auto-select best 3D starter"}).\n2. Design & verify a playable layout with zerobloc_design_level.\n3. Add real PBR surfaces via zerobloc_generate_textures or zerobloc_pbr_fetch, plus SFX (zerobloc_generate_sfx) and looping BGM (zerobloc_generate_music).\n4. Tune src/game/rules.neant via zerobloc_compile_rules.\n5. Run zerobloc_audit_game (desktop & mobile) and zerobloc_playtest_session, inspect the returned vision screenshots, fix any issues, and package a shareable ZIP with zerobloc_export_game.`
        }
      }]
    })
  },
  {
    name: "build_2d_game_zero_experience",
    description: "Guided workflow to build a 100% offline animated 2D game with pixel-art sprite sheets, reachability-proven levels, SFX, music & itch.io ZIP.",
    arguments: [
      { name: "idea", description: "Short description of the 2D game you want to build", required: true }
    ],
    render: async (args) => ({
      description: "Build an offline animated 2D game from scratch with ZeroBloc MCP",
      messages: [{
        role: "user",
        content: {
          type: "text",
          text: `Let's build a super fun, animated 2D game for: "${args.idea || "a neon knight platformer"}".\n1. Call zerobloc_init_game with template='arcade_2d'.\n2. Generate custom animated sprites with zerobloc_generate_sprites, verify extra levels with zerobloc_design_level, and add SFX (zerobloc_generate_sfx) + looping music (zerobloc_generate_music).\n3. Run zerobloc_audit_game (desktop + mobile) and zerobloc_playtest_session, inspect the inline screenshots, and run zerobloc_export_game so I get a ready-to-share itch.io ZIP!`
        }
      }]
    })
  },
  {
    name: "upgrade_graybox_game",
    description: "Audit an existing 3D/2D browser game, replace untextured cube slop with real PBR/sprites/SFX/music, and verify in headless Chrome.",
    arguments: [
      { name: "projectDir", description: "Relative path to the existing game folder", required: false }
    ],
    render: async (args) => ({
      description: "Upgrade an existing prototype out of graybox slop",
      messages: [{
        role: "user",
        content: {
          type: "text",
          text: `Inspect and upgrade the game in "${args.projectDir || "."}":\n1. Run zerobloc_inspect_project and zerobloc_audit_game to capture current visual state, 404s, autoFixHints, FPS, and graybox issues.\n2. Replace untextured primitives/MeshBasicMaterial with seamless PBR maps (zerobloc_generate_textures or zerobloc_pbr_fetch) and calibrated 3-point lighting.\n3. Add missing SFX (zerobloc_generate_sfx) and looping BGM (zerobloc_generate_music).\n4. Re-run zerobloc_audit_game and zerobloc_playtest_session to visually confirm the upgrade.`
        }
      }]
    })
  },
  {
    name: "playtest_and_fix_loop",
    description: "Autonomous QA pass: boot game in muted headless Chrome across desktop & mobile viewports, drive real inputs, inspect frames & fix every bug.",
    arguments: [
      { name: "target", description: "Local project folder or http://localhost:PORT URL", required: false }
    ],
    render: async (args) => ({
      description: "Run full automated headless QA playtest loop",
      messages: [{
        role: "user",
        content: {
          type: "text",
          text: `Run a thorough QA playtest loop on "${args.target || "."}":\n1. Run zerobloc_audit_game on both desktop and mobile viewports to catch console errors, 404 assets (with autoFixHints), layout overflow, or blank frames.\n2. Run zerobloc_playtest_session with realistic gameplay inputs (WASD, combos, mouse click/drag, screenshots) and verify framesChanged === true.\n3. Inspect the inline screenshots, fix every visual or gameplay issue found, and re-verify until 100% green.`
        }
      }]
    })
  },
  {
    name: "export_and_share_my_game",
    description: "Run final desktop + mobile QA check and package a 404-proof drag-and-drop itch.io / Cloudflare Pages / Netlify ZIP bundle.",
    arguments: [
      { name: "projectDir", description: "Relative path to the game folder to export", required: false }
    ],
    render: async (args) => ({
      description: "Verify and export a finished game for sharing with friends",
      messages: [{
        role: "user",
        content: {
          type: "text",
          text: `Prepare "${args.projectDir || "."}" for sharing with friends and itch.io:\n1. Run zerobloc_audit_game on desktop and mobile viewports to verify zero console errors, zero 404s, and zero horizontal overflow.\n2. Run zerobloc_export_game to check relative paths and generate exports/<slug>-itch.zip.\n3. Give me the exact ZIP path and simple 3-step upload instructions for itch.io / Cloudflare Pages.`
        }
      }]
    })
  }
]);

export function createZeroBlocTools(config) {
  return [
    {
      name: "zerobloc_list_universes",
      description: "List all 6 calibrated ZeroBloc Art Universe lighting/fog/palette presets and their free CC0 Poly Haven PBR starter packs.",
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
      inputSchema: { type: "object", properties: {} },
      handler: async () => ({
        ok: true,
        universes: listUniversePresets().map((u) => ({
          id: u.id,
          name: u.name,
          tagline: u.tagline,
          envMode: u.envMode,
          palette: u.palette,
          pbrStarterPack: getUniversePbrPack(u.id)
        }))
      })
    },

    {
      name: "zerobloc_init_game",
      description: "Scaffold a complete, playable Zero-Bloc 3D or offline 2D game inside the workspace (arena_action, cozy_sandbox, duel_combat, platformer_3d, topdown_roguelite, or offline arcade_2d) with mobile touch controls, Pause/Restart/Best Score, Feel primitives, F2 Tweak Drawer, rules.neant, and AGENTS.md.",
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
      inputSchema: {
        type: "object",
        required: ["name"],
        properties: {
          name: { type: "string", description: "Game project name or slug (e.g. 'skyline-trial')." },
          targetDir: { type: "string", description: "Optional relative folder inside workspace (defaults to slug)." },
          template: { type: "string", enum: [...VALID_TEMPLATES], description: "Starter genre template (5 3D + offline arcade_2d)." },
          universe: { type: "string", enum: [...VALID_UNIVERSE_IDS], description: "Calibrated Art Universe lighting preset." },
          overwrite: { type: "boolean", description: "Allow overwriting an existing non-empty folder (default false)." }
        }
      },
      handler: async (args) => scaffoldGameProject({
        name: args.name,
        targetDir: args.targetDir || "",
        template: args.template || "arena_action",
        universe: args.universe || "",
        workspaceRoot: config.workspaceRoot,
        overwrite: Boolean(args.overwrite)
      })
    },

    {
      name: "zerobloc_inspect_project",
      description: "Inspect ANY existing game project folder (Three.js, Babylon, Phaser, PixiJS, Vite, HTML5): detects engine, maps GLBs/textures/audio, and diagnoses common game bugs (unclamped dt, setInterval loops, missing resize handlers, MeshBasicMaterial/untextured cubes).",
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
      inputSchema: {
        type: "object",
        properties: {
          projectDir: { type: "string", description: "Project directory inside workspace (default '.')." }
        }
      },
      handler: async (args) => inspectGameProject(args.projectDir || ".", config.workspaceRoot)
    },

    {
      name: "zerobloc_design_level",
      description: "Generate or verify a 2D/3D game level from an ASCII grid or procedural genre seed (platformer, arena, dungeon, topdown_rooms, racetrack). Mathematically proves via BFS & jump-arc kinematics that goals ('G') and collectibles ('C') are reachable from player spawn ('P') and writes level.json.",
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: {
        type: "object",
        properties: {
          name: { type: "string", description: "Level filename slug (default 'level_01')." },
          genre: { type: "string", enum: [...VALID_LEVEL_GENRES], description: "Level layout genre (default 'platformer')." },
          asciiMap: { type: "string", description: "Optional custom multiline ASCII map (# wall, . empty, P spawn, G goal, C coin, E enemy, H hazard)." },
          width: { type: "integer", description: "Grid width for procedural generation (9..36, default 18)." },
          height: { type: "integer", description: "Grid height for procedural generation (7..24, default 11)." },
          difficulty: { type: "string", enum: ["easy", "medium", "hard"], description: "Procedural difficulty (default 'medium')." },
          tileSizeMeters: { type: "number", description: "Metric tile size in meters (default 2.0)." },
          moveSpeed: { type: "number", description: "Player run speed in m/s for reachability proof (default 8.6)." },
          jumpVelocity: { type: "number", description: "Player jump velocity in m/s for reachability proof (default 12.2)." },
          gravity: { type: "number", description: "Gravity in m/s2 (default 28.0)." },
          doubleJump: { type: "boolean", description: "Whether player has double jump (default true)." },
          seed: { type: "integer", description: "Deterministic procedural seed (default 101)." },
          projectDir: { type: "string", description: "Optional game folder to save assets/levels/<name>.json." }
        }
      },
      handler: async (args) => designAndVerifyLevel({
        name: args.name || "level_01",
        genre: args.genre || "platformer",
        asciiMap: args.asciiMap || "",
        width: args.width || 18,
        height: args.height || 11,
        difficulty: args.difficulty || "medium",
        tileSizeMeters: args.tileSizeMeters ?? 2.0,
        moveSpeed: args.moveSpeed ?? 8.6,
        jumpVelocity: args.jumpVelocity ?? 12.2,
        gravity: args.gravity ?? 28.0,
        doubleJump: args.doubleJump !== false,
        seed: args.seed ?? 101,
        projectDir: args.projectDir || "",
        workspaceRoot: config.workspaceRoot
      })
    },

    {
      name: "zerobloc_generate_textures",
      description: `Synthesize 100% seamless tileable Albedo + Tangent-Space Normal + Roughness PBR PNG maps completely offline (${VALID_TEXTURE_PRESETS.join(", ")}) straight into assets/pbr/<name>/.`,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: {
        type: "object",
        required: ["preset"],
        properties: {
          preset: { type: "string", enum: [...VALID_TEXTURE_PRESETS], description: "Seamless PBR material preset." },
          name: { type: "string", description: "Optional texture pack slug (defaults to preset)." },
          projectDir: { type: "string", description: "Target game folder inside workspace (default '.')." },
          size: { type: "integer", enum: [128, 256, 512], description: "Pixel size per map (default 256)." },
          tintHex: { type: "string", description: "Optional hex color tint (e.g. '#3b82f6')." },
          wear: { type: "number", description: "Surface weathering amount 0..1 (default 0.35)." },
          seed: { type: "integer", description: "Deterministic procedural seed." }
        }
      },
      handler: async (args) => generatePbrTexturePack({
        preset: args.preset,
        name: args.name || "",
        projectDir: args.projectDir || ".",
        size: args.size || 256,
        tintHex: args.tintHex || "",
        wear: args.wear ?? 0.35,
        seed: args.seed ?? 42,
        workspaceRoot: config.workspaceRoot
      })
    },

    {
      name: "zerobloc_generate_sprites",
      description: `Synthesize crisp, shaded, outlined 4-frame animated 2D pixel-art sprite sheets (.png) + engine-ready JSON atlases completely offline (${VALID_SPRITE_PRESETS.join(", ")}) straight into assets/sprites/.`,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: {
        type: "object",
        required: ["preset"],
        properties: {
          preset: { type: "string", enum: [...VALID_SPRITE_PRESETS], description: "Animated 2D sprite archetype." },
          name: { type: "string", description: "Optional sprite slug (defaults to preset)." },
          projectDir: { type: "string", description: "Target game folder inside workspace (default '.')." },
          primaryHex: { type: "string", description: "Optional custom primary hex color (e.g. '#38bdf8')." },
          accentHex: { type: "string", description: "Optional custom accent/visor/glow hex color (e.g. '#f59e0b')." },
          scale: { type: "integer", description: "Nearest-neighbor pixel scale 1..8 (default 4 -> 64x64 per frame)." }
        }
      },
      handler: async (args) => generateSpriteSheetFiles({
        preset: args.preset,
        name: args.name || "",
        projectDir: args.projectDir || ".",
        primaryHex: args.primaryHex || "",
        accentHex: args.accentHex || "",
        scale: args.scale ?? 4,
        workspaceRoot: config.workspaceRoot
      })
    },

    {
      name: "zerobloc_generate_sfx",
      description: `Synthesize crisp, royalty-free 44.1 kHz .wav game sound effects completely offline (12 presets: ${VALID_SFX_PRESETS.join(", ")}) straight into assets/sfx/<name>.wav.`,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: {
        type: "object",
        required: ["preset"],
        properties: {
          preset: { type: "string", enum: [...VALID_SFX_PRESETS], description: "Sound effect preset." },
          name: { type: "string", description: "Optional output filename slug (defaults to preset name)." },
          projectDir: { type: "string", description: "Target game folder inside workspace (default '.')." },
          outputPath: { type: "string", description: "Optional explicit .wav output path inside workspace." },
          pitchScale: { type: "number", description: "Pitch multiplier 0.35..2.5 (default 1.0)." },
          durationScale: { type: "number", description: "Duration multiplier 0.4..2.5 (default 1.0)." },
          volume: { type: "number", description: "Gain 0.1..1.0 (default 0.85)." },
          seed: { type: "integer", description: "Deterministic noise seed for repeatable variations." }
        }
      },
      handler: async (args) => generateSfxWavFile({
        preset: args.preset,
        name: args.name || "",
        projectDir: args.projectDir || ".",
        outputPath: args.outputPath || "",
        pitchScale: args.pitchScale ?? 1.0,
        durationScale: args.durationScale ?? 1.0,
        volume: args.volume ?? 0.85,
        seed: args.seed ?? 1337,
        workspaceRoot: config.workspaceRoot
      })
    },

    {
      name: "zerobloc_generate_music",
      description: `Synthesize click-free, bar-aligned seamless looping 44.1 kHz .wav background music tracks completely offline (6 moods: ${VALID_MUSIC_PRESETS.join(", ")}) straight into assets/music/<name>.wav.`,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: {
        type: "object",
        required: ["preset"],
        properties: {
          preset: { type: "string", enum: [...VALID_MUSIC_PRESETS], description: "Background music mood preset." },
          name: { type: "string", description: "Optional output filename slug." },
          projectDir: { type: "string", description: "Target game folder inside workspace (default '.')." },
          outputPath: { type: "string", description: "Optional explicit .wav output path inside workspace." },
          bpm: { type: "integer", description: "Optional tempo override 60..180 BPM." },
          bars: { type: "integer", enum: [4, 8, 16], description: "Loop length in musical bars (default 4)." },
          intensity: { type: "number", description: "Drum/energy intensity 0.25..1.0 (default 0.8)." },
          seed: { type: "integer", description: "Deterministic groove seed." }
        }
      },
      handler: async (args) => generateMusicWavFile({
        preset: args.preset,
        name: args.name || "",
        projectDir: args.projectDir || ".",
        outputPath: args.outputPath || "",
        bpm: args.bpm || 0,
        bars: args.bars || 4,
        intensity: args.intensity ?? 0.8,
        seed: args.seed ?? 2026,
        workspaceRoot: config.workspaceRoot
      })
    },

    {
      name: "zerobloc_validate_spec",
      description: "Validate a game spec JSON object or spec file path against Zero-Bloc anti-slop standards (calibrated universe, concrete visual pillars, real PBR/asset plan, fixed tick rate).",
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
      inputSchema: {
        type: "object",
        properties: {
          specPath: { type: "string", description: "Path to spec.json inside workspace." },
          spec: { type: "object", description: "Inline spec object to validate directly." }
        }
      },
      handler: async (args) => {
        let specObj = args.spec;
        if (!specObj && args.specPath) {
          const abs = resolveInWorkspace(args.specPath, config.workspaceRoot, { mustExist: true, allowRoot: false });
          specObj = JSON.parse(fs.readFileSync(abs, "utf8"));
        }
        return validateGameSpec(specObj);
      }
    },

    {
      name: "zerobloc_compile_rules",
      description: "Parse, unit-check (m, cm, ms, s, f, hp, m/s, m/s2, deg, %, x, hz, pts), prove safety/balance invariants, and compile a .neant declarative game rules file into JS or TypeScript.",
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: {
        type: "object",
        properties: {
          source: { type: "string", description: "Inline .neant rules source code." },
          inputPath: { type: "string", description: "Path to a .neant file inside workspace." },
          outputPath: { type: "string", description: "Optional output .js or .ts file inside workspace." },
          format: { type: "string", enum: ["js", "ts"], description: "Emit format (default js)." }
        }
      },
      handler: async (args) => {
        let src = args.source;
        let fileName = "rules.neant";
        if (!src && args.inputPath) {
          const absIn = resolveInWorkspace(args.inputPath, config.workspaceRoot, { mustExist: true, allowRoot: false });
          src = fs.readFileSync(absIn, "utf8");
          fileName = args.inputPath;
        }
        const fmt = args.format === "ts" || String(args.outputPath || "").endsWith(".ts") ? "ts" : "js";
        const res = compileNeantRules(src || "", { fileName, format: fmt });
        if (res.ok && args.outputPath) {
          const absOut = resolveInWorkspace(args.outputPath, config.workspaceRoot, { mustExist: false, allowRoot: false });
          fs.writeFileSync(absOut, res.code, "utf8");
          res.writtenTo = absOut;
        }
        return res;
      }
    },

    {
      name: "zerobloc_pbr_search",
      description: "Search 100% free, zero-auth, commercial-safe CC0 Poly Haven photogrammetry PBR textures, HDRIs, or 3D models by keyword or Art Universe.",
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: true },
      inputSchema: {
        type: "object",
        properties: {
          query: { type: "string", description: "Search keywords (e.g. 'wet asphalt', 'oak planks', 'gothic stone', 'lantern')." },
          type: { type: "string", enum: ["textures", "hdris", "models"], description: "Asset type (default textures)." },
          universe: { type: "string", enum: [...VALID_UNIVERSE_IDS], description: "Return curated offline starter pack for an Art Universe." },
          limit: { type: "integer", description: "Max results (1..30, default 10)." }
        }
      },
      handler: async (args) => {
        if (args.universe && !args.query) {
          return { ok: true, ...getUniversePbrPack(args.universe) };
        }
        return searchPolyHaven({ query: args.query || "", type: args.type || "textures", limit: args.limit || 10 });
      }
    },

    {
      name: "zerobloc_pbr_fetch",
      description: "Download free CC0 Poly Haven PBR texture maps (_diff/_nor/_arm), HDRIs, or 3D glTF models straight into a project's assets/pbr/, assets/hdri/, or assets/models/ directory.",
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
      inputSchema: {
        type: "object",
        required: ["id"],
        properties: {
          id: { type: "string", description: "Poly Haven asset slug (e.g. 'asphalt_04', 'shanghai_bund', 'wooden_crate_01')." },
          type: { type: "string", enum: ["textures", "hdris", "models"], description: "Asset type (default textures)." },
          resolution: { type: "string", enum: ["1k", "2k"], description: "Asset resolution (default 1k)." },
          projectDir: { type: "string", description: "Target game folder inside workspace (default '.')." },
          dryRun: { type: "boolean", description: "Preview download URLs and destination paths without writing files." }
        }
      },
      handler: async (args) => fetchPolyHavenAsset({
        id: args.id,
        type: args.type || "textures",
        resolution: args.resolution || "1k",
        projectDir: args.projectDir || ".",
        workspaceRoot: config.workspaceRoot,
        dryRun: Boolean(args.dryRun)
      })
    },

    {
      name: "zerobloc_inspect_glb",
      description: "Inspect any local .glb 3D model in < 3 ms with zero Blender required: returns exact metric bounding box, floating pivot minY warning, triangle/mesh counts, exact animation clip names (for AnimationMixer), and glossy plastic material checks.",
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
      inputSchema: {
        type: "object",
        required: ["filePath"],
        properties: {
          filePath: { type: "string", description: "Path to a .glb file inside workspace." }
        }
      },
      handler: async (args) => inspectGlbFile(args.filePath, config.workspaceRoot)
    },

    {
      name: "zerobloc_audit_game",
      description: "Boot ANY local browser game (Three.js, Babylon, Phaser, Godot HTML5, Unity WebGL, or ZeroBloc 3D/2D starter) in muted headless Chrome across desktop or mobile viewports, capture console/page errors AND 404/failed asset requests with exact autoFixHints, check Zero-Bloc scene quality, sample FPS/overflow, and return an inline screenshot image.",
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: {
        type: "object",
        properties: {
          projectDir: { type: "string", description: "Game project directory inside workspace (served automatically on loopback)." },
          url: { type: "string", description: "Or an already running localhost/127.0.0.1 URL." },
          viewport: { type: "string", enum: Object.keys(VIEWPORT_PRESETS), description: "Viewport preset (desktop, 720p, 1080p, mobile, mobile_landscape)." },
          screenshotPath: { type: "string", description: "Optional PNG path inside workspace to save lossless screenshot." },
          returnImage: { type: "boolean", description: "Include inline vision screenshot in MCP response (default true)." },
          waitMs: { type: "integer", description: "Boot settle delay in ms (default 2000)." }
        }
      },
      handler: async (args) => auditGame({
        projectDir: args.projectDir || "",
        url: args.url || "",
        viewport: args.viewport || "desktop",
        screenshotPath: args.screenshotPath || "",
        returnImage: args.returnImage !== false,
        waitMs: args.waitMs || 2000,
        workspaceRoot: config.workspaceRoot,
        chromePath: config.chromePath
      })
    },

    {
      name: "zerobloc_playtest_session",
      description: "Play ANY local browser game in muted headless Chrome with scripted actions (hold, tap, combo, mouseMove, mouseClick, mouseDrag, wheel, eval, wait, screenshot), detecting frame changes, 404 asset failures with autoFixHints, FPS/p95 pacing, state deltas, and returning inline vision keyframes.",
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
      inputSchema: {
        type: "object",
        properties: {
          projectDir: { type: "string", description: "Game project directory inside workspace." },
          url: { type: "string", description: "Or an already running localhost/127.0.0.1 URL." },
          viewport: { type: "string", enum: Object.keys(VIEWPORT_PRESETS), description: "Viewport preset (desktop, mobile, etc.)." },
          screenshotDir: { type: "string", description: "Optional directory inside workspace to save lossless PNG keyframes." },
          returnImages: { type: "boolean", description: "Include up to 3 inline vision screenshots in MCP response (default true)." },
          actions: {
            type: "array",
            description: "Actions: { type: 'hold'|'tap'|'combo'|'mouseMove'|'mouseClick'|'mouseDrag'|'wheel'|'eval'|'wait'|'screenshot', key?, keys?, x?, y?, fromX?, fromY?, toX?, toY?, deltaY?, expression?, durationMs?, label? }",
            items: { type: "object" }
          }
        }
      },
      handler: async (args) => runPlaytestSession({
        projectDir: args.projectDir || "",
        url: args.url || "",
        viewport: args.viewport || "desktop",
        screenshotDir: args.screenshotDir || "",
        returnImages: args.returnImages !== false,
        actions: Array.isArray(args.actions) ? args.actions : [],
        workspaceRoot: config.workspaceRoot,
        chromePath: config.chromePath
      })
    },

    {
      name: "zerobloc_export_game",
      description: "404-check local asset paths (catching missing files and root-absolute paths that break itch.io iframes), strip dev junk, and package ANY HTML5/WebGL browser game into a drag-and-drop itch.io / Cloudflare Pages / Netlify Drop ZIP bundle.",
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: {
        type: "object",
        properties: {
          projectDir: { type: "string", description: "Game project directory inside workspace (default '.')." },
          outputPath: { type: "string", description: "Optional explicit .zip output path inside workspace." }
        }
      },
      handler: async (args) => exportPlayableGameZip({
        projectDir: args.projectDir || ".",
        outputPath: args.outputPath || "",
        workspaceRoot: config.workspaceRoot
      })
    },

    {
      name: "zerobloc_forge_3d",
      description: "Smart multi-model 3D asset routing (weapon/vehicle -> Hunyuan 3D v3.1 Pro, character/boss -> Rodin v2.5, architecture -> TRELLIS.2, furniture -> Meshy v6) with anti-slop prompts. Works offline for planning/prompts, or generates GLBs directly when user sets BYOK FAL_KEY.",
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
      inputSchema: {
        type: "object",
        required: ["name", "prompt"],
        properties: {
          name: { type: "string", description: "Asset filename slug (e.g. 'cyber_hoverbike')." },
          role: { type: "string", enum: Object.keys(ROLE_TO_ENGINE), description: "Asset role for optimal 3D model routing." },
          prompt: { type: "string", description: "Concise physical description of the 3D object." },
          universe: { type: "string", enum: [...VALID_UNIVERSE_IDS], description: "Art Universe style alignment." },
          engine: { type: "string", enum: ["auto", "hunyuan3d", "rodin", "trellis2", "meshy"], description: "Override auto model routing." },
          maxTris: { type: "integer", description: "Target triangle budget (default 16000)." },
          outputDir: { type: "string", description: "Relative folder inside workspace (default 'assets/models')." },
          dryRun: { type: "boolean", description: "Return routing + anti-slop prompt without calling FAL API." }
        }
      },
      handler: async (args) => forge3DAssetWithFal({
        name: args.name,
        role: args.role || "prop",
        prompt: args.prompt,
        universe: args.universe || "broadcast_arena",
        engine: args.engine || "auto",
        maxTris: args.maxTris || 16000,
        outputDir: args.outputDir || "assets/models",
        workspaceRoot: config.workspaceRoot,
        falKey: config.falKey,
        dryRun: Boolean(args.dryRun)
      })
    },

    {
      name: "zerobloc_polish_glb",
      description: "Run headless Blender 4.x/5.x studio lookdev on a local .glb (or mode='self_test'): snaps ground pivot to Y=0, normalizes metric height, guards anti-plastic roughness, decimates to triangle budget, exports LOD0 + LOD1, and renders a studio preview PNG.",
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: {
        type: "object",
        properties: {
          mode: { type: "string", enum: ["polish", "self_test"], description: "Polish an existing GLB or generate a beveled self-test pedestal." },
          inputPath: { type: "string", description: "Input .glb path inside workspace (required when mode='polish')." },
          outputPath: { type: "string", description: "Output polished .glb path inside workspace." },
          targetHeight: { type: "number", description: "Normalized metric height in meters (default 1.8)." },
          maxTris: { type: "integer", description: "Maximum triangle count for LOD0 (default 18000)." },
          organicPbr: { type: "boolean", description: "Keep organic characters dielectric and non-plastic." },
          lods: { type: "boolean", description: "Also generate _lod1.glb at 38% triangle budget (default true)." }
        }
      },
      handler: async (args) => polishGlbWithBlender({
        mode: args.mode || "polish",
        inputPath: args.inputPath || "",
        outputPath: args.outputPath || "",
        targetHeight: args.targetHeight ?? 1.8,
        maxTris: args.maxTris ?? 18000,
        organicPbr: Boolean(args.organicPbr),
        lods: args.lods !== false,
        workspaceRoot: config.workspaceRoot,
        blenderPath: config.blenderPath
      })
    },

    {
      name: "zerobloc_generate_skybox",
      description: `Synthesize mathematically seamless 2:1 equirectangular skybox / environment map PNGs completely offline using 3D spherical noise and ACES filmic tone mapping (${VALID_SKYBOX_PRESETS.join(", ")}, or "all"). Returns file path(s), seam verification, and Three.js EquirectangularReflectionMapping snippet.`,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: {
        type: "object",
        properties: {
          preset: { type: "string", enum: [...VALID_SKYBOX_PRESETS, "all"], description: "Atmospheric skybox preset or 'all' (default 'cyber_dusk')." },
          outputDir: { type: "string", description: "Target directory inside workspace (default 'assets/skyboxes')." },
          projectDir: { type: "string", description: "Optional game project directory inside workspace." },
          width: { type: "integer", description: "Output width in pixels (256..2048, default 1024; height auto width / 2)." },
          seed: { type: "integer", description: "Deterministic procedural seed (default 42)." },
          filename: { type: "string", description: "Optional output filename slug (without or with .png)." }
        }
      },
      handler: async (args) => generateSkyboxFiles({
        preset: args.preset || "cyber_dusk",
        outputDir: args.outputDir || "",
        projectDir: args.projectDir || "",
        width: args.width ?? 1024,
        seed: args.seed ?? 42,
        filename: args.filename || "",
        workspaceRoot: config.workspaceRoot
      })
    },

    {
      name: "zerobloc_generate_tsl_shader",
      description: `Generate valid, zero-hallucination Three.js WebGPU TSL (three/tsl + three/webgpu) ES module material factories completely offline (${VALID_TSL_PRESETS.join(", ")}, or "all"). Replaces broken GLSL onBeforeCompile hacks with clean NodeMaterial factories and live uniforms.`,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: {
        type: "object",
        properties: {
          preset: { type: "string", enum: [...VALID_TSL_PRESETS, "all"], description: "TSL material preset or 'all' (default 'hologram_scan')." },
          outputDir: { type: "string", description: "Target directory inside workspace (default 'src/shaders')." },
          projectDir: { type: "string", description: "Optional game project directory inside workspace." },
          name: { type: "string", description: "Optional shader slug for filename and exported factory name." },
          colorHex: { type: "string", description: "Optional primary hex tint override (e.g. '#ffd700')." },
          typescript: { type: "boolean", description: "Emit typed TypeScript (.ts) instead of ES module (.mjs) (default false)." }
        }
      },
      handler: async (args) => generateTslShaderFiles({
        preset: args.preset || "hologram_scan",
        outputDir: args.outputDir || "",
        projectDir: args.projectDir || "",
        name: args.name || "",
        colorHex: args.colorHex || "",
        typescript: Boolean(args.typescript),
        workspaceRoot: config.workspaceRoot
      })
    }
  ];
}
