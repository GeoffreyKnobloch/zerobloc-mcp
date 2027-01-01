// ============================================================================
// ZeroBloc MCP by NEANT TV — Focused MCP Tool Definitions (10 Tools)
// ============================================================================
import fs from "node:fs";
import { listUniversePresets, VALID_UNIVERSE_IDS } from "./universes.mjs";
import { validateGameSpec, VALID_TEMPLATES } from "./spec-validator.mjs";
import { compileNeantRules } from "./rules-compiler.mjs";
import { scaffoldGameProject } from "./templates.mjs";
import { fetchPolyHavenAsset, getUniversePbrPack, searchPolyHaven } from "./pbr-scans.mjs";
import { forge3DAssetWithFal, ROLE_TO_ENGINE } from "./asset-forge.mjs";
import { polishGlbWithBlender } from "./blender-polish.mjs";
import { auditGame, runPlaytestSession } from "./playtest-engine.mjs";
import { resolveInWorkspace } from "./security.mjs";

export const MCP_INSTRUCTIONS = [
  "ZeroBloc MCP by NEANT TV helps learning developers and AI coding agents build real 3D WebGPU/WebGL2 games without graybox cube slop.",
  "Recommended loop: (1) zerobloc_init_game to scaffold a clean project with calibrated lighting, PBR materials, Feel primitives, F2 tweaks & rules.neant,",
  "(2) zerobloc_pbr_search + zerobloc_pbr_fetch for free CC0 Poly Haven photogrammetry textures,",
  "(3) zerobloc_compile_rules to check physical units and balance invariants in rules.neant,",
  "(4) zerobloc_audit_game + zerobloc_playtest_session to playtest in muted headless Chrome and inspect FPS/errors/screenshots before finishing."
].join(" ");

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
      description: "Scaffold a complete, playable Zero-Bloc 3D game inside the workspace (arena_action, cozy_sandbox, or duel_combat) with sculpted PBR meshes, Feel primitives, F2 Studio Tweak Drawer, rules.neant, quality gate, and AGENTS.md.",
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
      inputSchema: {
        type: "object",
        required: ["name"],
        properties: {
          name: { type: "string", description: "Game project name or slug (e.g. 'neon-drifter')." },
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
      description: "Search 100% free, zero-auth, commercial-safe CC0 Poly Haven photogrammetry PBR textures, HDRIs, or scanned models by keyword or Art Universe.",
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: true },
      inputSchema: {
        type: "object",
        properties: {
          query: { type: "string", description: "Search keywords (e.g. 'wet asphalt', 'oak planks', 'gothic stone')." },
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
      description: "Download free CC0 Poly Haven PBR texture maps (_diff/_nor/_arm) or an HDRI directly into a project's assets/pbr/ or assets/hdri/ directory.",
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
      inputSchema: {
        type: "object",
        required: ["id"],
        properties: {
          id: { type: "string", description: "Poly Haven asset slug (e.g. 'asphalt_04', 'dark_wooden_planks', 'shanghai_bund')." },
          type: { type: "string", enum: ["textures", "hdris"], description: "Asset type (default textures)." },
          resolution: { type: "string", enum: ["1k", "2k"], description: "Texture/HDRI resolution (default 1k)." },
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
      name: "zerobloc_audit_game",
      description: "Boot a local game project or localhost dev server in muted headless Chrome, execute the live Zero-Bloc Quality Gate (rawBlocCount, unlit meshes, lighting, draw calls), sample FPS/frame pacing, capture console errors, and optionally save a verification screenshot.",
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: {
        type: "object",
        properties: {
          projectDir: { type: "string", description: "Game project directory inside workspace (served automatically on an ephemeral localhost port)." },
          url: { type: "string", description: "Or an already running localhost/127.0.0.1 URL." },
          screenshotPath: { type: "string", description: "Optional PNG path inside workspace to save a frame screenshot." },
          waitMs: { type: "integer", description: "Boot settle delay in ms (default 2000)." }
        }
      },
      handler: async (args) => auditGame({
        projectDir: args.projectDir || "",
        url: args.url || "",
        screenshotPath: args.screenshotPath || "",
        waitMs: args.waitMs || 2000,
        workspaceRoot: config.workspaceRoot,
        chromePath: config.chromePath
      })
    },

    {
      name: "zerobloc_playtest_session",
      description: "Drive real timed keyboard actions (hold/tap WASD, Space, J, K, L, F2) in muted headless Chrome against a local game, recording live FPS, p95 frame time, before/after state deltas, console errors, and PNG keyframes.",
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
      inputSchema: {
        type: "object",
        properties: {
          projectDir: { type: "string", description: "Game project directory inside workspace." },
          url: { type: "string", description: "Or an already running localhost/127.0.0.1 URL." },
          screenshotDir: { type: "string", description: "Optional directory inside workspace to save keyframe PNGs." },
          actions: {
            type: "array",
            description: "Ordered playtest actions: { type: 'hold'|'tap'|'wait'|'screenshot', key?: 'KeyW'|'Space'|..., durationMs?: number, label?: string }",
            items: { type: "object" }
          }
        }
      },
      handler: async (args) => runPlaytestSession({
        projectDir: args.projectDir || "",
        url: args.url || "",
        screenshotDir: args.screenshotDir || "",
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

