#!/usr/bin/env node
// ============================================================================
// ZeroBloc MCP by NEANT TV — Dual CLI & Local Stdio MCP Server (v1.1.0)
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createConfig } from "../src/config.mjs";
import { listUniversePresets } from "../src/universes.mjs";
import { validateGameSpec } from "../src/spec-validator.mjs";
import { compileNeantRules } from "../src/rules-compiler.mjs";
import { scaffoldGameProject } from "../src/templates.mjs";
import { fetchPolyHavenAsset, getUniversePbrPack, searchPolyHaven } from "../src/pbr-scans.mjs";
import { forge3DAssetWithFal } from "../src/asset-forge.mjs";
import { polishGlbWithBlender } from "../src/blender-polish.mjs";
import { inspectGlbFile } from "../src/glb-inspector.mjs";
import { generateSfxWavFile, SFX_PRESETS } from "../src/sfx-synth.mjs";
import { inspectGameProject } from "../src/project-doctor.mjs";
import { auditGame, runPlaytestSession, startStaticGameServer } from "../src/playtest-engine.mjs";
import { createStdioMcpServer } from "../src/mcp-transport.mjs";
import { createZeroBlocTools, MCP_INSTRUCTIONS, MCP_PROMPTS, MCP_RESOURCES } from "../src/mcp-tools.mjs";
import { resolveInWorkspace } from "../src/security.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PKG = JSON.parse(fs.readFileSync(path.resolve(__dirname, "..", "package.json"), "utf8"));

function parseFlags(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (tok.startsWith("--")) {
      const key = tok.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) flags[key] = true;
      else { flags[key] = next; i++; }
    } else {
      positional.push(tok);
    }
  }
  return { positional, flags };
}

function printHelp() {
  console.log(`ZeroBloc MCP v${PKG.version} by NEANT TV (https://neant.tv)
Zero-dependency AI game dev studio kit, CC0 PBR/GLB fetcher, offline WAV SFX synth, binary GLB inspector, unit-checked .neant rules compiler & muted headless Chrome playtester.

Commands:
  zerobloc init <name> [--template arena_action|cozy_sandbox|duel_combat|platformer_3d|topdown_roguelite] [--universe <id>]
  zerobloc dev [dir] [--port 4173]
  zerobloc doctor [dir]                         Inspect ANY existing game project & flag bugs
  zerobloc sfx <preset> [--name <slug>] [--project .] [--pitch 1.0]   Generate royalty-free .wav SFX
  zerobloc inspect-glb <model.glb>              Instant pure-JS GLB bounds, pivot, tris & animations
  zerobloc validate <spec.json>
  zerobloc rules <input.neant> [output.js|ts]
  zerobloc universes
  zerobloc pbr search <query> [--type textures|hdris|models]
  zerobloc pbr fetch <asset-id> [--type textures|hdris|models] [--project .] [--res 1k|2k] [--dry-run]
  zerobloc audit [dir|http://localhost:PORT] [--viewport desktop|mobile] [--screenshot frame.png]
  zerobloc playtest [dir|http://localhost:PORT] [--viewport desktop|mobile] [--screenshots ./shots]
  zerobloc forge <name> --role <weapon|hero|architecture|prop> --prompt "<desc>" [--dry-run]
  zerobloc polish <input.glb> [output.glb] [--self-test]
  zerobloc serve [--workspace <dir>]            Start local MCP stdio server`);
}

async function main() {
  const { positional, flags } = parseFlags(process.argv.slice(2));
  const cmd = positional[0] || (!process.stdin.isTTY ? "serve" : "help");
  const config = createConfig({
    workspaceRoot: typeof flags.workspace === "string" ? flags.workspace : "",
    chromePath: typeof flags["chrome-path"] === "string" ? flags["chrome-path"] : "",
    blenderPath: typeof flags["blender-path"] === "string" ? flags["blender-path"] : ""
  });

  if (cmd === "help" || flags.help || cmd === "-h") { printHelp(); return; }
  if (cmd === "version" || flags.version) { console.log(PKG.version); return; }

  if (cmd === "serve" || cmd === "mcp") {
    const server = createStdioMcpServer({
      name: "zerobloc-mcp",
      version: PKG.version,
      instructions: MCP_INSTRUCTIONS,
      tools: createZeroBlocTools(config),
      resources: MCP_RESOURCES,
      prompts: MCP_PROMPTS
    });
    server.start();
    return;
  }

  if (cmd === "universes") {
    console.log(JSON.stringify(listUniversePresets().map((u) => ({
      id: u.id, name: u.name, tagline: u.tagline, pbrPack: getUniversePbrPack(u.id)
    })), null, 2));
    return;
  }

  if (cmd === "init") {
    const name = positional[1] || "my-zerobloc-game";
    console.log(JSON.stringify(scaffoldGameProject({
      name,
      targetDir: typeof flags.dir === "string" ? flags.dir : "",
      template: typeof flags.template === "string" ? flags.template : "arena_action",
      universe: typeof flags.universe === "string" ? flags.universe : "",
      workspaceRoot: config.workspaceRoot,
      overwrite: Boolean(flags.overwrite)
    }), null, 2));
    return;
  }

  if (cmd === "dev") {
    const dir = resolveInWorkspace(positional[1] || ".", config.workspaceRoot, { mustExist: true, allowRoot: true });
    const port = Number(flags.port) || 4173;
    const srv = await startStaticGameServer(dir, { port });
    console.log(`ZeroBloc dev server running at ${srv.origin}/ (serving ${dir})`);
    console.log("Press Ctrl+C to stop.");
    return;
  }

  if (cmd === "doctor") {
    console.log(JSON.stringify(inspectGameProject(positional[1] || ".", config.workspaceRoot), null, 2));
    return;
  }

  if (cmd === "sfx") {
    const preset = positional[1] || "list";
    if (preset === "list") {
      console.log(JSON.stringify(SFX_PRESETS, null, 2));
      return;
    }
    console.log(JSON.stringify(generateSfxWavFile({
      preset,
      name: typeof flags.name === "string" ? flags.name : "",
      projectDir: typeof flags.project === "string" ? flags.project : ".",
      outputPath: typeof flags.out === "string" ? flags.out : "",
      pitchScale: flags.pitch ? Number(flags.pitch) : 1.0,
      durationScale: flags.duration ? Number(flags.duration) : 1.0,
      volume: flags.volume ? Number(flags.volume) : 0.85,
      seed: flags.seed ? Number(flags.seed) : 1337,
      workspaceRoot: config.workspaceRoot
    }), null, 2));
    return;
  }

  if (cmd === "inspect-glb") {
    const file = positional[1];
    if (!file) throw new Error("Usage: zerobloc inspect-glb <path/to/model.glb>");
    const res = inspectGlbFile(file, config.workspaceRoot);
    console.log(JSON.stringify(res, null, 2));
    if (!res.ok) process.exitCode = 1;
    return;
  }

  if (cmd === "validate") {
    const specPath = resolveInWorkspace(positional[1] || "src/game/spec.json", config.workspaceRoot, { mustExist: true, allowRoot: false });
    const res = validateGameSpec(JSON.parse(fs.readFileSync(specPath, "utf8")));
    console.log(JSON.stringify(res, null, 2));
    if (!res.ok) process.exitCode = 1;
    return;
  }

  if (cmd === "rules") {
    const inPath = resolveInWorkspace(positional[1] || "src/game/rules.neant", config.workspaceRoot, { mustExist: true, allowRoot: false });
    const outArg = positional[2] || "";
    const format = outArg.endsWith(".ts") || flags.ts ? "ts" : "js";
    const res = compileNeantRules(fs.readFileSync(inPath, "utf8"), { fileName: path.basename(inPath), format });
    if (res.ok && outArg) {
      const outAbs = resolveInWorkspace(outArg, config.workspaceRoot, { mustExist: false, allowRoot: false });
      fs.writeFileSync(outAbs, res.code, "utf8");
      res.writtenTo = outAbs;
    }
    console.log(JSON.stringify({ ...res, code: outArg ? undefined : res.code }, null, 2));
    if (!res.ok) process.exitCode = 1;
    return;
  }

  if (cmd === "pbr") {
    const sub = positional[1] || "search";
    if (sub === "fetch") {
      const id = positional[2];
      if (!id) throw new Error("Usage: zerobloc pbr fetch <polyhaven-id> [--type textures|hdris|models] [--project .] [--res 1k]");
      console.log(JSON.stringify(await fetchPolyHavenAsset({
        id,
        type: typeof flags.type === "string" ? flags.type : "textures",
        resolution: typeof flags.res === "string" ? flags.res : "1k",
        projectDir: typeof flags.project === "string" ? flags.project : ".",
        workspaceRoot: config.workspaceRoot,
        dryRun: Boolean(flags["dry-run"])
      }), null, 2));
      return;
    }
    console.log(JSON.stringify(await searchPolyHaven({
      query: positional.slice(2).join(" "),
      type: typeof flags.type === "string" ? flags.type : "textures",
      limit: Number(flags.limit) || 10
    }), null, 2));
    return;
  }

  if (cmd === "audit") {
    const target = positional[1] || ".";
    const isUrl = /^https?:\/\//i.test(target);
    const { _inlineImages, ...res } = await auditGame({
      projectDir: isUrl ? "" : target,
      url: isUrl ? target : "",
      viewport: typeof flags.viewport === "string" ? flags.viewport : "desktop",
      screenshotPath: typeof flags.screenshot === "string" ? flags.screenshot : "",
      returnImage: false,
      waitMs: Number(flags.wait) || 2000,
      workspaceRoot: config.workspaceRoot,
      chromePath: config.chromePath
    });
    console.log(JSON.stringify(res, null, 2));
    if (!res.ok) process.exitCode = 1;
    return;
  }

  if (cmd === "playtest") {
    const target = positional[1] || ".";
    const isUrl = /^https?:\/\//i.test(target);
    const { _inlineImages, ...res } = await runPlaytestSession({
      projectDir: isUrl ? "" : target,
      url: isUrl ? target : "",
      viewport: typeof flags.viewport === "string" ? flags.viewport : "desktop",
      screenshotDir: typeof flags.screenshots === "string" ? flags.screenshots : "",
      returnImages: false,
      workspaceRoot: config.workspaceRoot,
      chromePath: config.chromePath
    });
    console.log(JSON.stringify(res, null, 2));
    if (!res.ok) process.exitCode = 1;
    return;
  }

  if (cmd === "forge") {
    const name = positional[1] || "game_prop";
    console.log(JSON.stringify(await forge3DAssetWithFal({
      name,
      role: typeof flags.role === "string" ? flags.role : "prop",
      prompt: typeof flags.prompt === "string" ? flags.prompt : name,
      universe: typeof flags.universe === "string" ? flags.universe : "broadcast_arena",
      engine: typeof flags.engine === "string" ? flags.engine : "auto",
      workspaceRoot: config.workspaceRoot,
      falKey: config.falKey,
      dryRun: Boolean(flags["dry-run"])
    }), null, 2));
    return;
  }

  if (cmd === "polish") {
    const isSelfTest = Boolean(flags["self-test"]);
    const res = await polishGlbWithBlender({
      mode: isSelfTest ? "self_test" : "polish",
      inputPath: isSelfTest ? "" : (positional[1] || ""),
      outputPath: isSelfTest ? (positional[1] || "assets/models/test_pedestal.glb") : (positional[2] || ""),
      targetHeight: Number(flags["target-height"]) || 1.8,
      maxTris: Number(flags["max-tris"]) || 18000,
      organicPbr: Boolean(flags["organic-pbr"]),
      lods: !flags["no-lods"],
      workspaceRoot: config.workspaceRoot,
      blenderPath: config.blenderPath
    });
    console.log(JSON.stringify(res, null, 2));
    if (!res.ok) process.exitCode = 1;
    return;
  }

  throw new Error(`Unknown command "${cmd}". Run "zerobloc help" for usage.`);
}

main().catch((err) => {
  console.error(JSON.stringify({ ok: false, code: err?.code || "CLI_ERROR", error: err?.message || String(err) }, null, 2));
  process.exit(1);
});
