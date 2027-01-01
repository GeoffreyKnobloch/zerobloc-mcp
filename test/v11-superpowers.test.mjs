import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  inspectGlbBuffer,
  inspectGlbFile,
  generateSfxWavFile,
  VALID_SFX_PRESETS,
  inspectGameProject,
  scaffoldGameProject,
  createConfig,
  createStdioMcpServer,
  createZeroBlocTools,
  MCP_INSTRUCTIONS,
  MCP_RESOURCES,
  MCP_PROMPTS
} from "../src/index.mjs";

function makeSyntheticGlbBuffer({ minY = 0.8, height = 2.0, roughness = 0.08, animations = ["Idle", "Run", "Attack"] } = {}) {
  const gltf = {
    asset: { version: "2.0", generator: "ZeroBlocTestGen" },
    accessors: [
      { count: 24, type: "VEC3", componentType: 5126, min: [-0.5, minY, -0.5], max: [0.5, minY + height, 0.5] },
      { count: 36, type: "SCALAR", componentType: 5123 }
    ],
    meshes: [
      {
        name: "TestHeroMesh",
        primitives: [{ attributes: { POSITION: 0, NORMAL: 0, TEXCOORD_0: 0 }, indices: 1, material: 0 }]
      }
    ],
    materials: [
      { name: "GlossyBody", pbrMetallicRoughness: { metallicFactor: 0.05, roughnessFactor: roughness } }
    ],
    skins: [{ joints: [0] }],
    animations: animations.map((name) => ({ name, channels: [], samplers: [] })),
    nodes: [{ name: "Root", mesh: 0, skin: 0 }]
  };
  let jsonStr = JSON.stringify(gltf);
  while (Buffer.byteLength(jsonStr, "utf8") % 4 !== 0) jsonStr += " ";
  const jsonBuf = Buffer.from(jsonStr, "utf8");
  const totalLen = 12 + 8 + jsonBuf.length;
  const out = Buffer.alloc(totalLen);
  out.writeUInt32LE(0x46546c67, 0); // glTF
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(totalLen, 8);
  out.writeUInt32LE(jsonBuf.length, 12);
  out.writeUInt32LE(0x4e4f534a, 16); // JSON
  jsonBuf.copy(out, 20);
  return out;
}

test("pure-JS binary GLB inspector extracts bounds, animation clips, and pivot/plastic warnings", () => {
  const buf = makeSyntheticGlbBuffer({ minY: 0.85, height: 1.9, roughness: 0.08, animations: ["Idle", "Sprint", "Jump"] });
  const res = inspectGlbBuffer(buf, "hero.glb");
  assert.equal(res.ok, true);
  assert.equal(res.counts.triangles, 12);
  assert.equal(res.isRigged, true);
  assert.deepEqual(res.animationClips, ["Idle", "Sprint", "Jump"]);
  assert.equal(res.boundsMeters.height, 1.9);
  assert.equal(res.boundsMeters.minY, 0.85);
  assert.ok(res.warnings.some((w) => /Pivot offset/i.test(w)));
  assert.ok(res.warnings.some((w) => /glossy plastic/i.test(w)));

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "zb-glb-"));
  try {
    const fp = path.join(tmp, "hero.glb");
    fs.writeFileSync(fp, buf);
    const fromDisk = inspectGlbFile("hero.glb", tmp);
    assert.equal(fromDisk.ok, true);
    assert.equal(fromDisk.animationClips.length, 3);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("offline procedural WAV SFX synthesizer generates valid 44.1kHz PCM WAV files for all 12 presets", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "zb-sfx-"));
  try {
    assert.equal(VALID_SFX_PRESETS.length, 12);
    for (const preset of VALID_SFX_PRESETS) {
      const res = generateSfxWavFile({ preset, projectDir: ".", workspaceRoot: tmp });
      assert.equal(res.ok, true);
      assert.equal(res.sampleRate, 44100);
      const wav = fs.readFileSync(res.outputPath);
      assert.equal(wav.subarray(0, 4).toString("ascii"), "RIFF");
      assert.equal(wav.subarray(8, 12).toString("ascii"), "WAVE");
      assert.ok(wav.length > 2000, `Expected non-empty WAV for ${preset}`);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("project doctor diagnoses both clean ZeroBloc projects and messy graybox prototypes", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "zb-doc-"));
  try {
    const clean = scaffoldGameProject({ name: "clean-plat", template: "platformer_3d", workspaceRoot: tmp });
    const cleanReport = inspectGameProject(clean.projectDir, tmp);
    assert.equal(cleanReport.ok, true);
    assert.ok(cleanReport.engines.includes("three.js"));
    assert.equal(cleanReport.hasQualityGate, true);
    assert.equal(cleanReport.findings.filter((f) => f.severity === "warn").length, 0);

    const messyDir = path.join(tmp, "messy-proto");
    fs.mkdirSync(messyDir, { recursive: true });
    fs.writeFileSync(
      path.join(messyDir, "main.js"),
      `import * as THREE from "three";
      const cube = new THREE.Mesh(new THREE.BoxGeometry(1,1,1), new THREE.MeshBasicMaterial({ color: 0xff0000 }));
      setInterval(() => { cube.rotation.y += 0.1; }, 16);
      requestAnimationFrame(() => {});`,
      "utf8"
    );
    const messyReport = inspectGameProject(messyDir, tmp);
    assert.equal(messyReport.ok, true);
    assert.ok(messyReport.findings.some((f) => /MeshBasicMaterial/.test(f.issue)));
    assert.ok(messyReport.findings.some((f) => /BoxGeometry/.test(f.issue)));
    assert.ok(messyReport.findings.some((f) => /setInterval/.test(f.issue)));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("MCP server exposes 18 tools, 3 resources, 5 prompts, and multimodal image blocks", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "zb-mcp11-"));
  try {
    const config = createConfig({ workspaceRoot: tmp });
    const server = createStdioMcpServer({
      name: "zerobloc-mcp",
      version: "1.2.0",
      instructions: MCP_INSTRUCTIONS,
      tools: [
        ...createZeroBlocTools(config),
        {
          name: "_test_image_echo",
          description: "test inline image block",
          handler: async () => ({
            ok: true,
            note: "hello",
            _inlineImages: [{ label: "f1", mimeType: "image/jpeg", data: "AAAA" }]
          })
        }
      ],
      resources: MCP_RESOURCES,
      prompts: MCP_PROMPTS
    });

    const listed = await server.handleMessage({ jsonrpc: "2.0", id: 1, method: "tools/list" });
    assert.equal(listed.result.tools.length, 19); // 18 real + 1 test echo

    const resList = await server.handleMessage({ jsonrpc: "2.0", id: 2, method: "resources/list" });
    assert.equal(resList.result.resources.length, 3);
    const resRead = await server.handleMessage({
      jsonrpc: "2.0",
      id: 3,
      method: "resources/read",
      params: { uri: "zerobloc://cheatsheet/game-feel-recipes" }
    });
    assert.match(resRead.result.contents[0].text, /Coyote time/i);

    const pList = await server.handleMessage({ jsonrpc: "2.0", id: 4, method: "prompts/list" });
    assert.equal(pList.result.prompts.length, 5);
    const pGet = await server.handleMessage({
      jsonrpc: "2.0",
      id: 5,
      method: "prompts/get",
      params: { name: "build_my_first_3d_game", arguments: { idea: "cyber Hoverball" } }
    });
    assert.match(pGet.result.messages[0].content.text, /cyber Hoverball/);

    const imgCall = await server.handleMessage({
      jsonrpc: "2.0",
      id: 6,
      method: "tools/call",
      params: { name: "_test_image_echo", arguments: {} }
    });
    assert.equal(imgCall.result.content.length, 2);
    assert.equal(imgCall.result.content[0].type, "text");
    assert.equal(imgCall.result.content[1].type, "image");
    assert.equal(imgCall.result.content[1].mimeType, "image/jpeg");
    assert.equal(imgCall.result.content[1].data, "AAAA");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

