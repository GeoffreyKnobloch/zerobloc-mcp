import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  findChromeExecutable,
  scaffoldGameProject,
  auditGame,
  runPlaytestSession
} from "../src/index.mjs";

const CHROME = findChromeExecutable();

test("muted headless Chrome audits and playtests a freshly scaffolded ZeroBloc game", { skip: !CHROME }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "zb-live-"));
  try {
    const project = scaffoldGameProject({
      name: "live-arena-check",
      template: "arena_action",
      workspaceRoot: tmp
    });
    const shotPath = path.join(tmp, "audit_frame.png");
    const audit = await auditGame({
      projectDir: project.projectDir,
      workspaceRoot: tmp,
      screenshotPath: shotPath,
      waitMs: 2200
    });

    assert.equal(audit.hasCanvas, true, `Expected live canvas: ${JSON.stringify(audit)}`);
    assert.equal(audit.consoleErrors.length, 0, `Console errors: ${audit.consoleErrors.join("; ")}`);
    assert.equal(audit.pageErrors.length, 0, `Page errors: ${audit.pageErrors.join("; ")}`);
    assert.equal(audit.failedRequests.length, 0, `Failed network requests: ${JSON.stringify(audit.failedRequests)}`);
    assert.ok(Array.isArray(audit._inlineImages) && audit._inlineImages.length === 1, "Expected inline vision screenshot");
    assert.ok(audit.sceneAudit, "Expected window.__ZEROBLOC_AUDIT__ result");
    assert.equal(audit.sceneAudit.ok, true, `Zero-Bloc audit failed: ${JSON.stringify(audit.sceneAudit)}`);
    assert.equal(audit.sceneAudit.rawBlocCount, 0);
    assert.ok(audit.sceneAudit.score >= 90);
    assert.ok(fs.existsSync(shotPath) && fs.statSync(shotPath).size > 2000);

    const playtest = await runPlaytestSession({
      projectDir: project.projectDir,
      workspaceRoot: tmp,
      screenshotDir: path.join(tmp, "shots"),
      actions: [
        { type: "screenshot", label: "boot" },
        { type: "combo", keys: ["KeyW", "KeyD"], durationMs: 550 },
        { type: "tap", key: "Space" },
        { type: "mouseMove", x: 640, y: 360 },
        { type: "screenshot", label: "moved" }
      ]
    });
    assert.equal(playtest.ok, true, `Playtest failed: ${JSON.stringify(playtest)}`);
    assert.equal(playtest.framesChanged, true, "Expected before/after screenshots to differ after movement");
    assert.ok(Array.isArray(playtest._inlineImages) && playtest._inlineImages.length === 2, "Expected 2 inline keyframes");
    assert.ok(playtest.finalState, "Expected live game state telemetry");
    // Verify player actually moved after holding W + Space + D!
    const movedDist = Math.hypot(
      (playtest.finalState.playerPos.x || 0) - (playtest.initialState.playerPos.x || 0),
      (playtest.finalState.playerPos.z || 0) - (playtest.initialState.playerPos.z || 0)
    );
    assert.ok(movedDist > 1.0, `Expected player to move > 1m during playtest, moved ${movedDist.toFixed(2)}m`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

