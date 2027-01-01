import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { compileNeantRules, scaffoldGameProject, validateGameSpec } from "../src/index.mjs";

test(".neant rules compiler enforces explicit physical units and catches mismatches", () => {
  const bareNumber = compileNeantRules(`
game test_game:
  title: "Test"
player:
  move_speed: 10
`);
  assert.equal(bareNumber.ok, false);
  assert.ok(bareNumber.errors.some((e) => /bare number/i.test(e)));

  const wrongDim = compileNeantRules(`
game test_game:
  title: "Test"
player:
  move_speed: 10 ms
`);
  assert.equal(wrongDim.ok, false);
  assert.ok(wrongDim.errors.some((e) => /unit mismatch/i.test(e)));

  const brokenBalance = compileNeantRules(`
game duel:
  title: "Duel"
player:
  max_hp: 100 hp
  move_speed: 12 m/s
  dash_speed: 8 m/s
invariants:
  - positive_speeds
`);
  assert.equal(brokenBalance.ok, false);
  assert.ok(brokenBalance.errors.some((e) => /positive_speeds/i.test(e)));

  const valid = compileNeantRules(`
game duel:
  title: "Duel"
physics:
  tick_rate: 60 hz
player:
  max_hp: 100 hp
  move_speed: 7.5 m/s
  dash_speed: 16 m/s
action strike:
  startup: 5 f
  active: 4 f
  recovery: 9 f
  damage: 14 hp
  chip_damage: 3 hp
invariants:
  - positive_speeds
  - fixed_step_safe
  - actions_have_recovery
  - hp_positive
`, { format: "ts" });
  assert.equal(valid.ok, true);
  assert.ok(valid.proofs.length >= 4);
  assert.match(valid.code, /export type GameRules/);
});

test("scaffoldGameProject builds valid, syntax-clean projects for all 6 templates", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "zb-tpl-"));
  try {
    for (const template of ["arena_action", "cozy_sandbox", "duel_combat", "platformer_3d", "topdown_roguelite", "arcade_2d"]) {
      const res = scaffoldGameProject({
        name: `demo-${template}`,
        template,
        workspaceRoot: tmp
      });
      assert.equal(res.ok, true);
      assert.ok(fs.existsSync(path.join(res.projectDir, "index.html")));
      assert.ok(fs.existsSync(path.join(res.projectDir, "AGENTS.md")));
      assert.ok(fs.existsSync(path.join(res.projectDir, ".cursor", "rules", "zerobloc.mdc")));

      const spec = JSON.parse(fs.readFileSync(path.join(res.projectDir, "src", "game", "spec.json"), "utf8"));
      const check = validateGameSpec(spec);
      assert.equal(check.ok, true, `Template ${template} spec errors: ${check.errors.join(", ")}`);

      // Verify every generated JS module parses cleanly under Node ESM syntax check
      const jsFiles = template === "arcade_2d"
        ? [
            "src/engine/feel.js",
            "src/engine/universes.js",
            "src/engine/tweakStore.js",
            "src/game/rules.generated.js",
            "src/game/main.js"
          ]
        : [
            "src/engine/feel.js",
            "src/engine/universes.js",
            "src/engine/tweakStore.js",
            "src/engine/materials.js",
            "src/engine/sculptedKit.js",
            "src/engine/qualityGate.js",
            "src/game/rules.generated.js",
            "src/game/main.js"
          ];
      for (const rel of jsFiles) {
        const fp = path.join(res.projectDir, rel);
        const syn = spawnSync(process.execPath, ["--check", fp], { encoding: "utf8" });
        assert.equal(syn.status, 0, `Syntax check failed for ${template}/${rel}: ${syn.stderr}`);
      }
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

