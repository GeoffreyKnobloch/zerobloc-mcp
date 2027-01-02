import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  createConfig,
  createStdioMcpServer,
  createZeroBlocTools,
  MCP_INSTRUCTIONS,
  evaluateSkyboxDirection,
  synthesizeSkyboxRgba,
  generateSkyboxFiles,
  VALID_SKYBOX_PRESETS,
  synthesizeTslShaderSource,
  generateTslShaderFiles,
  VALID_TSL_PRESETS
} from "../src/index.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const CLI_BIN = path.join(REPO_ROOT, "bin", "zerobloc-mcp.mjs");
const PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10];

function readPngDimensions(buf) {
  assert.deepEqual([...buf.subarray(0, 8)], PNG_SIG, "valid PNG signature");
  assert.equal(buf.toString("ascii", 12, 16), "IHDR");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

test("v1.3 skybox synth: all 6 presets emit valid 2:1 PNGs with verified seamless 360 wrap & deterministic seeds", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "zb-sky-"));
  try {
    assert.equal(VALID_SKYBOX_PRESETS.length, 6);

    // Exact mathematical 360-deg wrap check: u=0 (theta=0) vs u=1 (theta=2*PI)
    for (const preset of VALID_SKYBOX_PRESETS) {
      for (const v of [0.1, 0.35, 0.5, 0.65, 0.9]) {
        const phi = (0.5 - v) * Math.PI;
        const cosPhi = Math.cos(phi);
        const dy = Math.sin(phi);
        const a = evaluateSkyboxDirection(preset, cosPhi * Math.cos(0), dy, cosPhi * Math.sin(0), 77, [0, 0, 0]);
        const b = evaluateSkyboxDirection(preset, cosPhi * Math.cos(Math.PI * 2), dy, cosPhi * Math.sin(Math.PI * 2), 77, [0, 0, 0]);
        assert.ok(Math.abs(a[0] - b[0]) < 1e-9, `${preset} exact R wrap at v=${v}`);
        assert.ok(Math.abs(a[1] - b[1]) < 1e-9, `${preset} exact G wrap at v=${v}`);
        assert.ok(Math.abs(a[2] - b[2]) < 1e-9, `${preset} exact B wrap at v=${v}`);
      }
    }

    // Generate all 6 at 512x256 and check PNG dimensions, seam continuity, and speed
    const resAll = generateSkyboxFiles({
      preset: "all",
      width: 512,
      seed: 101,
      outputDir: "assets/skyboxes",
      workspaceRoot: tmp
    });
    assert.equal(resAll.ok, true);
    assert.equal(resAll.files.length, 6);
    assert.equal(resAll.width, 512);
    assert.equal(resAll.height, 256);
    assert.equal(resAll.aspectRatio, "2:1");
    assert.equal(resAll.seamlessWrap.verified, true);
    assert.ok(resAll.generationTimeMs < 5000, `Expected fast skybox batch, got ${resAll.generationTimeMs}ms`);
    assert.match(resAll.threeJsSnippet, /EquirectangularReflectionMapping/);
    assert.match(resAll.threeJsSnippet, /scene\.environment/);

    for (const f of resAll.files) {
      const buf = fs.readFileSync(f.filePath);
      const dims = readPngDimensions(buf);
      assert.equal(dims.width, 512);
      assert.equal(dims.height, 256);
      assert.equal(f.seamlessWrap.verified, true, `${f.preset} seam verification`);
      assert.ok(
        f.seamlessWrap.seamDiscontinuity < 2.5,
        `${f.preset} seam discontinuity ${f.seamlessWrap.seamDiscontinuity} (seam ${f.seamlessWrap.horizonMeanDiff} vs adj ${f.seamlessWrap.adjacentHorizonMeanDiff})`
      );
    }

    // Determinism check: identical seed produces byte-identical RGBA buffers
    const runA = synthesizeSkyboxRgba("cyber_dusk", { width: 256, seed: 2027 });
    const runB = synthesizeSkyboxRgba("cyber_dusk", { width: 256, seed: 2027 });
    assert.deepEqual(runA.rgba, runB.rgba);

    // Custom filename + invalid input guards
    const single = generateSkyboxFiles({
      preset: "obsidian_void",
      width: 256,
      seed: 7,
      filename: "akito_arena",
      outputDir: "custom_skies",
      workspaceRoot: tmp
    });
    assert.equal(single.ok, true);
    assert.equal(path.basename(single.filePath), "akito_arena.png");
    assert.throws(() => generateSkyboxFiles({ preset: "unknown_sky", workspaceRoot: tmp }), /INVALID_PRESET|Unknown skybox/);
    assert.throws(() => generateSkyboxFiles({ preset: "cyber_dusk", width: 64, workspaceRoot: tmp }), /between 256 and 2048/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("v1.3 TSL shader synth: all 6 presets emit syntax-valid Three.js WebGPU TSL modules, colorHex & TypeScript mode", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "zb-tsl-"));
  try {
    assert.equal(VALID_TSL_PRESETS.length, 6);

    const resAll = generateTslShaderFiles({
      preset: "all",
      outputDir: "src/shaders",
      workspaceRoot: tmp
    });
    assert.equal(resAll.ok, true);
    assert.equal(resAll.files.length, 6);
    assert.equal(resAll.language, "javascript");
    assert.match(resAll.usageSnippet, /three\/webgpu/);

    for (const f of resAll.files) {
      assert.ok(fs.existsSync(f.filePath));
      const code = fs.readFileSync(f.filePath, "utf8");
      assert.match(code, /from 'three\/webgpu'/);
      assert.match(code, /from 'three\/tsl'/);
      assert.doesNotMatch(code, /onBeforeCompile/, "must never emit legacy GLSL onBeforeCompile hacks");
      assert.match(code, new RegExp(`export function ${f.exportName}\\(`));
      for (const u of f.uniforms) {
        assert.match(code, new RegExp(`const ${u} = uniform\\(`), `${f.preset} declares uniform ${u}`);
      }
      // Verify real Node.js ESM parser accepts every emitted .mjs file cleanly
      const check = spawnSync(process.execPath, ["--check", f.filePath], { encoding: "utf8" });
      assert.equal(check.status, 0, `node --check failed for ${f.filename}: ${check.stderr}`);
    }

    // Custom colorHex + custom name + TypeScript (.ts) output mode
    const tsOut = generateTslShaderFiles({
      preset: "dissolve_burn",
      name: "boss_dissolve",
      colorHex: "#ff4400",
      typescript: true,
      outputDir: "src/ts-shaders",
      workspaceRoot: tmp
    });
    assert.equal(tsOut.ok, true);
    assert.equal(tsOut.language, "typescript");
    assert.equal(tsOut.extension, ".ts");
    assert.equal(tsOut.exportName, "createBossDissolveMaterial");
    assert.equal(path.basename(tsOut.filePath), "boss_dissolve.ts");
    const tsCode = fs.readFileSync(tsOut.filePath, "utf8");
    assert.match(tsCode, /export interface TslMaterialOptions/);
    assert.match(tsCode, /export interface TslMaterialBundle/);
    assert.match(tsCode, /#ff4400/);
    assert.match(tsCode, /alphaTestNode/);

    const synthDirect = synthesizeTslShaderSource("neon_grid_floor", { colorHex: "#00ffcc" });
    assert.equal(synthDirect.primaryColorHex, "#00ffcc");
    assert.match(synthDirect.code, /positionWorld\.xz/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("v1.3 MCP JSON-RPC tools/list (20 tools) + end-to-end tools/call + CLI + zero runtime dependencies", async () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  const manifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "manifest.json"), "utf8"));
  assert.equal(Object.keys(pkg.dependencies || {}).length, 0, "ZeroBloc MCP must have zero runtime dependencies");
  assert.equal(pkg.version, "1.3.0");
  assert.equal(manifest.version, "1.3.0");
  assert.equal(manifest.tools.length, 20);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "zb-v13-mcp-"));
  try {
    const config = createConfig({ workspaceRoot: tmp });
    const server = createStdioMcpServer({
      name: "zerobloc-mcp",
      version: pkg.version,
      instructions: MCP_INSTRUCTIONS,
      tools: createZeroBlocTools(config)
    });

    const listed = await server.handleMessage({ jsonrpc: "2.0", id: 1, method: "tools/list" });
    assert.equal(listed.result.tools.length, 20);
    const names = new Set(listed.result.tools.map((t) => t.name));
    assert.ok(names.has("zerobloc_generate_skybox"));
    assert.ok(names.has("zerobloc_generate_tsl_shader"));

    const skyCall = await server.handleMessage({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: {
        name: "zerobloc_generate_skybox",
        arguments: { preset: "alpine_day", width: 256, outputDir: "skies", seed: 12 }
      }
    });
    assert.equal(skyCall.result.isError, false);
    const skyJson = JSON.parse(skyCall.result.content[0].text);
    assert.equal(skyJson.ok, true);
    assert.equal(skyJson.width, 256);
    assert.equal(skyJson.height, 128);
    assert.equal(skyJson.seamlessWrap.verified, true);
    assert.ok(fs.existsSync(skyJson.filePath));

    const tslCall = await server.handleMessage({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "zerobloc_generate_tsl_shader",
        arguments: { preset: "forcefield_fresnel", outputDir: "shaders", colorHex: "#ffd700" }
      }
    });
    assert.equal(tslCall.result.isError, false);
    const tslJson = JSON.parse(tslCall.result.content[0].text);
    assert.equal(tslJson.ok, true);
    assert.equal(tslJson.exportName, "createForcefieldFresnelMaterial");
    assert.ok(fs.existsSync(tslJson.filePath));

    // CLI smoke tests for `zerobloc skybox` and `zerobloc tsl`
    const cliSky = spawnSync(
      process.execPath,
      [CLI_BIN, "skybox", "nebula_space", "--width", "256", "--out", "cli-skies", "--workspace", tmp],
      { encoding: "utf8" }
    );
    assert.equal(cliSky.status, 0, cliSky.stderr);
    assert.equal(JSON.parse(cliSky.stdout).ok, true);

    const cliTsl = spawnSync(
      process.execPath,
      [CLI_BIN, "tsl", "stylized_water", "--out", "cli-shaders", "--workspace", tmp],
      { encoding: "utf8" }
    );
    assert.equal(cliTsl.status, 0, cliTsl.stderr);
    assert.equal(JSON.parse(cliTsl.stdout).ok, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
