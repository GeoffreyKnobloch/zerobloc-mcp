import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  generatePbrTexturePack,
  generateSpriteSheetFiles,
  generateMusicWavFile,
  designAndVerifyLevel,
  exportPlayableGameZip,
  resolveWorkspaceRoot,
  scaffoldGameProject,
  auditGame,
  runPlaytestSession,
  findChromeExecutable,
  MCP_PROMPTS,
  MCP_RESOURCES
} from "../src/index.mjs";

test("offline seamless PBR texture synthesizer writes valid PNG albedo, normal & roughness maps", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "zb-tex-"));
  try {
    const res = generatePbrTexturePack({
      preset: "stone_brick",
      name: "castle_wall",
      projectDir: ".",
      size: 128,
      tintHex: "#64748b",
      workspaceRoot: tmp
    });
    assert.equal(res.ok, true);
    assert.equal(res.seamless, true);
    for (const p of Object.values(res.files)) {
      const buf = fs.readFileSync(p);
      assert.deepEqual([...buf.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], "PNG signature");
      assert.ok(buf.length > 500);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("offline 2D sprite sheet synthesizer outputs valid PNG sheet + JSON atlas", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "zb-spr-"));
  try {
    const res = generateSpriteSheetFiles({
      preset: "hero_knight",
      name: "my_knight",
      projectDir: ".",
      primaryHex: "#38bdf8",
      accentHex: "#f59e0b",
      scale: 4,
      workspaceRoot: tmp
    });
    assert.equal(res.ok, true);
    assert.equal(res.sheetSize.width, 256);
    assert.equal(res.sheetSize.height, 64);
    assert.equal(res.frameCount, 4);
    const png = fs.readFileSync(res.pngPath);
    assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    const atlas = JSON.parse(fs.readFileSync(res.atlasPath, "utf8"));
    assert.equal(atlas.frames.length, 4);
    assert.equal(atlas.meta.image, "my_knight.png");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("offline seamless looping music synthesizer writes valid bar-aligned 44.1kHz WAV", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "zb-bgm-"));
  try {
    const res = generateMusicWavFile({
      preset: "arcade_hero",
      projectDir: ".",
      bars: 4,
      workspaceRoot: tmp
    });
    assert.equal(res.ok, true);
    assert.equal(res.seamlessLoop, true);
    assert.equal(res.sampleRate, 44100);
    const wav = fs.readFileSync(res.filePath);
    assert.equal(wav.toString("ascii", 0, 4), "RIFF");
    assert.equal(wav.toString("ascii", 8, 12), "WAVE");
    assert.ok(wav.length > 200_000);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("spatial level designer proves reachability and flags walled-off impossible maps", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "zb-lvl-"));
  try {
    const good = designAndVerifyLevel({
      name: "stage_1",
      genre: "platformer",
      projectDir: ".",
      workspaceRoot: tmp
    });
    assert.equal(good.ok, true);
    assert.equal(good.reachable, true);
    assert.ok(fs.existsSync(good.writtenTo));

    const impossibleDungeon = designAndVerifyLevel({
      name: "blocked_room",
      genre: "dungeon",
      asciiMap: [
        "#######",
        "#P.#.G#",
        "#..#..#",
        "#######"
      ].join("\n")
    });
    assert.equal(impossibleDungeon.ok, false);
    assert.equal(impossibleDungeon.reachable, false);
    assert.equal(impossibleDungeon.unreachableTargets.length, 1);
    assert.ok(impossibleDungeon.fixSuggestions.length >= 1);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("arcade_2d starter + itch.io ZIP exporter + autoFixHints + live desktop/mobile headless QA", async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "zb-2d-"));
  try {
    assert.equal(MCP_PROMPTS.length, 5);
    assert.equal(MCP_RESOURCES.length, 3);

    const game = scaffoldGameProject({
      name: "neon-citadel-2d",
      template: "arcade_2d",
      workspaceRoot: tmp
    });
    assert.equal(game.ok, true);
    assert.ok(fs.existsSync(path.join(game.projectDir, "assets", "sprites", "hero_cyber.png")));
    assert.ok(fs.existsSync(path.join(game.projectDir, "assets", "levels", "level_01.json")));

    // 1-Click itch.io ZIP export + game jam compliance checks
    fs.writeFileSync(path.join(game.projectDir, "nested-backup.zip"), Buffer.from("PK\x05\x06"));
    const exp = exportPlayableGameZip({ projectDir: "neon-citadel-2d", workspaceRoot: tmp });
    assert.equal(exp.ok, true);
    assert.equal(exp.missingAssetRefs.length, 0);
    assert.equal(exp.itchIoPathWarnings.length, 0);
    assert.equal(exp.jamCompliance.passed, true);
    assert.equal(exp.jamCompliance.compressionMethods, "Stored/Deflate");
    assert.equal(exp.jamCompliance.maxZipMiB, 512);
    assert.equal(exp.jamCompliance.maxUnpackedGiB, 2);
    assert.equal(exp.jamCompliance.withinSizeLimits, true);
    assert.deepEqual(exp.jamCompliance.nestedArchivesExcluded, ["nested-backup.zip"]);
    assert.match(exp.jamCompliance.aiDisclosureSnippet, /ZeroBloc MCP by NEANT TV/);
    const zipBuf = fs.readFileSync(exp.zipPath);
    assert.equal(zipBuf.readUInt32LE(0), 0x04034b50, "valid ZIP local file header");
    assert.ok(exp.files.includes("index.html"));
    assert.ok(exp.files.includes("assets/sprites/hero_cyber.png"));
    assert.equal(exp.files.includes("nested-backup.zip"), false);

    // Unexpanded workspace env placeholders fall back cleanly to process.cwd()
    const cwdResolved = resolveWorkspaceRoot("", {});
    assert.equal(resolveWorkspaceRoot("${ZEROBLOC_WORKSPACE_ROOT}", {}), cwdResolved);
    assert.equal(resolveWorkspaceRoot("", { ZEROBLOC_WORKSPACE_ROOT: "${ZEROBLOC_WORKSPACE_ROOT}" }), cwdResolved);

    if (!findChromeExecutable()) {
      t.skip("Chrome not installed");
      return;
    }

    // Live headless Chrome audit on desktop + mobile (100% offline — zero CDN!)
    const deskAudit = await auditGame({
      projectDir: "neon-citadel-2d",
      viewport: "desktop",
      waitMs: 1200,
      workspaceRoot: tmp
    });
    assert.equal(deskAudit.ok, true, JSON.stringify(deskAudit));
    assert.equal(deskAudit.failedRequests.length, 0);
    assert.equal(deskAudit.viewportOverflowPx, 0);
    assert.ok(deskAudit._inlineImages?.length === 1);

    const mobAudit = await auditGame({
      projectDir: "neon-citadel-2d",
      viewport: "mobile",
      waitMs: 1200,
      workspaceRoot: tmp
    });
    assert.equal(mobAudit.ok, true, JSON.stringify(mobAudit));
    assert.equal(mobAudit.viewportOverflowPx, 0);

    // Live scripted playtest moves the 2D hero & updates frame hash
    const pt = await runPlaytestSession({
      projectDir: "neon-citadel-2d",
      bootWaitMs: 1000,
      actions: [
        { type: "screenshot", label: "start" },
        { type: "hold", key: "KeyD", durationMs: 450 },
        { type: "tap", key: "Space" },
        { type: "hold", key: "KeyD", durationMs: 350 },
        { type: "screenshot", label: "moved" }
      ],
      workspaceRoot: tmp
    });
    assert.equal(pt.ok, true, JSON.stringify(pt));
    assert.equal(pt.framesChanged, true);
    assert.notEqual(pt.initialState?.playerPos?.x, pt.finalState?.playerPos?.x);

    // Verify smart autoFixHints detects case-mismatched 404 assets
    fs.writeFileSync(
      path.join(tmp, "broken-404.html"),
      `<!doctype html><canvas width="320" height="240"></canvas><img src="./assets/sprites/HERO_CYBER.png" />`
    );
    const brokenDir = path.join(tmp, "broken-demo");
    fs.mkdirSync(path.join(brokenDir, "assets"), { recursive: true });
    fs.writeFileSync(path.join(brokenDir, "assets", "hero.png"), fs.readFileSync(path.join(game.projectDir, "assets", "sprites", "hero_cyber.png")));
    fs.writeFileSync(path.join(brokenDir, "index.html"), `<!doctype html><canvas width="320" height="240"></canvas><script>fetch('./assets/missing_Hero.png');</script>`);
    const brokenAudit = await auditGame({ projectDir: "broken-demo", waitMs: 900, returnImage: false, workspaceRoot: tmp });
    assert.equal(brokenAudit.ok, false);
    assert.ok(brokenAudit.failedRequests.length >= 1);
    assert.ok(brokenAudit.autoFixHints.length >= 1);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
