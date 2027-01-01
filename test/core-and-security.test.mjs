import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  resolveInWorkspace,
  assertLocalHttpUrl,
  ZeroBlocSecurityError,
  listUniversePresets,
  validateGameSpec
} from "../src/index.mjs";

test("workspace jail blocks traversal, UNC paths, and null bytes", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "zb-jail-"));
  try {
    const inside = resolveInWorkspace("my-game/src/main.js", root);
    assert.ok(inside.startsWith(fs.realpathSync(root)));

    assert.throws(
      () => resolveInWorkspace("../../etc/passwd", root),
      (e) => e instanceof ZeroBlocSecurityError && e.code === "OUTSIDE_WORKSPACE"
    );
    assert.throws(
      () => resolveInWorkspace("\\\\evil-server\\share\\file.glb", root),
      (e) => e instanceof ZeroBlocSecurityError && e.code === "INVALID_PATH"
    );
    assert.throws(
      () => resolveInWorkspace("bad\0path", root),
      (e) => e instanceof ZeroBlocSecurityError && e.code === "INVALID_PATH"
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("assertLocalHttpUrl permits localhost only and rejects remote origins", () => {
  assert.equal(assertLocalHttpUrl("http://127.0.0.1:4173/index.html"), "http://127.0.0.1:4173/index.html");
  assert.equal(assertLocalHttpUrl("http://localhost:5173/"), "http://localhost:5173/");
  assert.throws(
    () => assertLocalHttpUrl("https://example.com/"),
    (e) => e instanceof ZeroBlocSecurityError && e.code === "NON_LOCAL_URL"
  );
  assert.throws(
    () => assertLocalHttpUrl("file:///C:/Windows/win.ini"),
    (e) => e instanceof ZeroBlocSecurityError && e.code === "UNSUPPORTED_PROTOCOL"
  );
});

test("art universes are IP-clean and calibrated", () => {
  const presets = listUniversePresets();
  assert.equal(presets.length, 6);
  const blob = JSON.stringify(presets).toLowerCase();
  assert.doesNotMatch(blob, /\b(akito|primal_within|mystery_sins|rocket league)\b/);
});

test("spec validator accepts high-craft specs and rejects graybox slop", () => {
  const good = validateGameSpec({
    id: "void-runner",
    title: "Void Runner",
    rulesFile: "src/game/rules.neant",
    simulation: { tickHz: 60 },
    artDirection: {
      universe: "broadcast_arena",
      visualPillars: [
        "Sculpted PBR metallic ship hull with chamfered silhouettes",
        "Three-point calibrated floodlight arena with contact shadows"
      ]
    },
    coreLoop: {
      summary: "Boost through illuminated arena rings to stack combos before time expires.",
      controls: ["WASD Move", "Space Dash"]
    },
    assets: { pbrScans: ["asphalt_04"] }
  });
  assert.equal(good.ok, true);
  assert.equal(good.score, 100);

  const slop = validateGameSpec({
    id: "bad-cube",
    title: "Graybox Demo",
    artDirection: {
      universe: "broadcast_arena",
      mood: "temp cube prototype with graybox arena",
      visualPillars: ["just a placeholder box", "basic cube lighting"]
    },
    coreLoop: { summary: "Move a box around the flat floor", controls: ["WASD", "Space"] },
    assets: { models: [] }
  });
  assert.equal(slop.ok, false);
  assert.ok(slop.errors.some((e) => /Zero-Bloc Law/i.test(e)));
});

