// ============================================================================
// ZeroBloc MCP by NEANT TV — 13 Focused Tools, 3 Prompts & 2 Resources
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
import { generateSfxWavFile, SFX_PRESETS, VALID_SFX_PRESETS } from "./sfx-synth.mjs";
import { inspectGameProject } from "./project-doctor.mjs";
import { auditGame, runPlaytestSession, VIEWPORT_PRESETS } from "./playtest-engine.mjs";
import { resolveInWorkspace } from "./security.mjs";

export const MCP_INSTRUCTIONS = [
  "ZeroBloc MCP by NEANT TV helps learning developers and AI coding agents build real 3D/2D browser games without graybox cube slop.",
  "Works both for new ZeroBloc starters (5 playable genres) AND any existing Three.js, Babylon, Phaser, PixiJS, Godot HTML5, or Unity WebGL project.",
  "Core loop: zerobloc_init_game or zerobloc_inspect_project -> zerobloc_pbr_search/fetch (free CC0 PBR, HDRIs & 3D GLBs) + zerobloc_generate_sfx (offline WAV SFX) + zerobloc_inspect_glb -> zerobloc_compile_rules -> zerobloc_audit_game & zerobloc_playtest_session (returns inline vision screenshots + 404/FPS diagnostics!)."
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
  }
]);

export const MCP_PROMPTS = Object.freeze([
  {
    name: "build_my_first_3d_game",
    description: "Guided step-by-step workflow to scaffold, texture with free CC0 PBR, add sound effects, and visually playtest a polished first 3D game.",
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
          text: `Let's build a playable, zero-graybox 3D game based on this idea: "${args.idea || "a fast sci-fi hover arena"}".\n1. Call zerobloc_list_universes and pick the best Art Universe + template (${args.template || "auto-select from the 5 starters"}).\n2. Call zerobloc_init_game to create the clean modular project.\n3. Fetch 1-2 free CC0 Poly Haven PBR textures (zerobloc_pbr_fetch) and synthesize 3 matching .wav SFX (zerobloc_generate_sfx).\n4. Customize src/game/rules.neant (compile via zerobloc_compile_rules) and src/game/main.js.\n5. Run zerobloc_audit_game and zerobloc_playtest_session, inspect the returned screenshots, fix any errors or visual defects, and explain the code clearly so I learn real game development.`
        }
      }]
    })
  },
  {
    name: "upgrade_graybox_game",
    description: "Audit an existing 3D/2D browser game, replace untextured cube slop with real CC0 PBR textures & SFX, and verify in headless Chrome.",
    arguments: [
      { name: "projectDir", description: "Relative path to the existing game folder", required: false }
    ],
    render: async (args) => ({
      description: "Upgrade an existing prototype out of graybox slop",
      messages: [{
        role: "user",
        content: {
          type: "text",
          text: `Inspect and upgrade the game in "${args.projectDir || "."}":\n1. Run zerobloc_inspect_project and zerobloc_audit_game to capture current visual state, 404 errors, FPS, and graybox issues.\n2. Replace untextured primitives/MeshBasicMaterial with real CC0 Poly Haven PBR textures (zerobloc_pbr_search + zerobloc_pbr_fetch) and calibrated 3-point lighting.\n3. Add missing audio feedback with zerobloc_generate_sfx.\n4. Re-run zerobloc_audit_game and zerobloc_playtest_session to visually confirm the upgrade.`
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
          text: `Run a thorough QA playtest loop on "${args.target || "."}":\n1. Run zerobloc_audit_game on both desktop and mobile viewports to catch console errors, 404 assets, layout overflow, or blank frames.\n2. Run zerobloc_playtest_session with realistic gameplay inputs (WASD, combos, mouse click/drag, screenshots) and verify framesChanged === true.\n3. Inspect the inline screenshots, fix every visual or gameplay issue found, and re-verify until 100% green.`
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
      description: "Scaffold a complete, playable Zero-Bloc 3D game inside the workspace (arena_action, cozy_sandbox, duel_combat, platformer_3d, or topdown_roguelite) with sculpted PBR meshes, Feel primitives, F2 Studio Tweak Drawer, rules.neant, quality gate, and AGENTS.md.",
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
      inputSchema: {
        type: "object",
        required: ["name"],
        properties: {
          name: { type: "string", description: "Game project name or slug (e.g. 'skyline-trial')." },
          targetDir: { type: "string", description: "Optional relative folder inside workspace (defaults to slug)." },
          template: { type: "string", enum: [...VALID_TEMPLATES], description: "Starter genre template." },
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
      description: "Boot ANY local browser game (Three.js, Babylon, Phaser, Godot HTML5, Unity WebGL, or ZeroBloc starter) in muted headless Chrome across desktop or mobile viewports, capture console/page errors AND 404/failed asset requests, check Zero-Bloc scene quality, sample FPS/overflow, and return an inline screenshot image.",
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
      description: "Play ANY local browser game in muted headless Chrome with scripted actions (hold, tap, combo, mouseMove, mouseClick, mouseDrag, wheel, eval, wait, screenshot), detecting frame changes, 404 asset failures, FPS/p95 pacing, state deltas, and returning inline vision keyframes.",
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
    }
  ];
}
