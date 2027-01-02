import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  createConfig,
  createStdioMcpServer,
  createZeroBlocTools,
  MCP_INSTRUCTIONS,
  plan3DAssetForge,
  getUniversePbrPack
} from "../src/index.mjs";

test("smart 3D forge routes roles to optimal engines with anti-slop prompts", () => {
  const sword = plan3DAssetForge({ name: "obsidian_blade", role: "weapon", prompt: "beveled dark iron greatsword" });
  assert.equal(sword.engine, "hunyuan3d");
  assert.match(sword.antiSlopPrompt, /no glossy plastic glaze/i);

  const hero = plan3DAssetForge({ name: "cyber_scout", role: "hero", prompt: "armored scout runner" });
  assert.equal(hero.engine, "rodin");
  assert.equal(hero.recommendedDelight, true);
  assert.equal(hero.recommendedOrganicPbr, true);

  const arch = plan3DAssetForge({ name: "stone_archway", role: "architecture", prompt: "weathered stone arch" });
  assert.equal(arch.engine, "trellis2");
});

test("MCP server handles initialize, tools/list, and tools/call end-to-end", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "zb-mcp-"));
  try {
    const config = createConfig({ workspaceRoot: tmp });
    const server = createStdioMcpServer({
      name: "zerobloc-mcp",
      version: "1.0.0",
      instructions: MCP_INSTRUCTIONS,
      tools: createZeroBlocTools(config)
    });

    const init = await server.handleMessage({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-03-26" }
    });
    assert.equal(init.result.protocolVersion, "2025-03-26");
    assert.equal(init.result.serverInfo.name, "zerobloc-mcp");

    const listed = await server.handleMessage({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    assert.equal(listed.result.tools.length, 20);
    assert.ok(listed.result.tools.some((t) => t.name === "zerobloc_playtest_session"));
    assert.ok(listed.result.tools.some((t) => t.name === "zerobloc_generate_sfx"));
    assert.ok(listed.result.tools.some((t) => t.name === "zerobloc_generate_music"));
    assert.ok(listed.result.tools.some((t) => t.name === "zerobloc_generate_textures"));
    assert.ok(listed.result.tools.some((t) => t.name === "zerobloc_generate_sprites"));
    assert.ok(listed.result.tools.some((t) => t.name === "zerobloc_generate_skybox"));
    assert.ok(listed.result.tools.some((t) => t.name === "zerobloc_generate_tsl_shader"));
    assert.ok(listed.result.tools.some((t) => t.name === "zerobloc_design_level"));
    assert.ok(listed.result.tools.some((t) => t.name === "zerobloc_export_game"));
    assert.ok(listed.result.tools.some((t) => t.name === "zerobloc_inspect_glb"));
    assert.ok(listed.result.tools.some((t) => t.name === "zerobloc_inspect_project"));

    const universesRes = await server.handleMessage({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "zerobloc_list_universes", arguments: {} }
    });
    const parsedU = JSON.parse(universesRes.result.content[0].text);
    assert.equal(parsedU.ok, true);
    assert.equal(parsedU.universes.length, 6);

    const initGame = await server.handleMessage({
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: { name: "zerobloc_init_game", arguments: { name: "star-striker", template: "arena_action" } }
    });
    const parsedGame = JSON.parse(initGame.result.content[0].text);
    assert.equal(parsedGame.ok, true);
    assert.ok(fs.existsSync(path.join(tmp, "star-striker", "index.html")));

    const pbrPack = getUniversePbrPack("cyber_rain");
    assert.ok(pbrPack.textures.length >= 3);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

