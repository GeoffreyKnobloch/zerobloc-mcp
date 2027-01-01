// ============================================================================
// ZeroBloc MCP by NEANT TV — Headless Blender 4.x/5.x GLB Studio Polisher
//   Wraps scripts/zerobloc_polish.py to turn raw AI or downloaded `.glb` files
//   into clean, game-ready assets (pivot Y=0, metric height, normals, delight,
//   anti-plastic roughness, LOD0 + LOD1, 4-angle 2x2 studio contact sheet).
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { findBlenderExecutable } from "./config.mjs";
import { resolveInWorkspace } from "./security.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const BLENDER_POLISH_SCRIPT = path.resolve(__dirname, "..", "scripts", "zerobloc_polish.py");

function runProcess(cmd, args, timeoutMs = 180000) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      try { child.kill("SIGTERM"); } catch { /* ignore */ }
    }, timeoutMs);
    child.stdout.on("data", (d) => { stdout += d.toString("utf8"); });
    child.stderr.on("data", (d) => { stderr += d.toString("utf8"); });
    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({ ok: false, exitCode: -1, timedOut, stdout, stderr: `${stderr}\n${err.message}`.trim() });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ ok: !timedOut && code === 0, exitCode: code ?? -1, timedOut, stdout, stderr });
    });
  });
}

export async function polishGlbWithBlender({
  mode = "polish",
  inputPath = "",
  outputPath,
  targetHeight = 1.8,
  maxTris = 18000,
  delight = false,
  organicPbr = false,
  lods = true,
  contactSheetPath = "",
  workspaceRoot = process.cwd(),
  blenderPath = ""
} = {}) {
  const blender = findBlenderExecutable(blenderPath);
  if (!blender) {
    return {
      ok: false,
      error: "BLENDER_NOT_FOUND",
      message: "Blender 4.x or 5.x executable not found. Install free Blender (https://www.blender.org/download/) or set ZEROBLOC_BLENDER_PATH."
    };
  }

  const safeMode = mode === "self_test" ? "self_test" : "polish";
  const safeInput = safeMode === "polish"
    ? resolveInWorkspace(inputPath, workspaceRoot, { mustExist: true, allowRoot: false })
    : "";
  const safeOutput = resolveInWorkspace(
    outputPath || (safeInput ? safeInput.replace(/\.raw\.glb$/i, ".glb").replace(/\.glb$/i, ".polished.glb") : "assets/models/test_pedestal.glb"),
    workspaceRoot,
    { mustExist: false, allowRoot: false }
  );
  const safeSheet = contactSheetPath
    ? resolveInWorkspace(contactSheetPath, workspaceRoot, { mustExist: false, allowRoot: false })
    : safeOutput.replace(/\.glb$/i, ".contact_sheet.png");
  const reportFile = safeOutput.replace(/\.glb$/i, ".report.json");

  fs.mkdirSync(path.dirname(safeOutput), { recursive: true });
  fs.mkdirSync(path.dirname(safeSheet), { recursive: true });

  const args = [
    "--background",
    "--python",
    BLENDER_POLISH_SCRIPT,
    "--",
    "--mode",
    safeMode,
    "--output",
    safeOutput,
    "--target-height",
    String(Math.max(0.05, Number(targetHeight) || 1.8)),
    "--max-tris",
    String(Math.max(500, Math.min(200000, Number(maxTris) || 18000))),
    "--turntable",
    safeSheet,
    "--report",
    reportFile
  ];
  if (safeInput) args.push("--input", safeInput);
  if (delight) args.push("--delight");
  if (organicPbr) args.push("--organic-pbr");
  if (lods) args.push("--lods");

  const res = await runProcess(blender, args);
  let report = null;
  if (fs.existsSync(reportFile)) {
    try { report = JSON.parse(fs.readFileSync(reportFile, "utf8")); } catch { /* ignore */ }
  }

  return {
    ok: res.ok && fs.existsSync(safeOutput),
    blenderExecutable: blender,
    outputPath: safeOutput,
    lod1Path: lods ? safeOutput.replace(/\.glb$/i, "_lod1.glb") : null,
    contactSheetPath: fs.existsSync(safeSheet) ? safeSheet : null,
    report,
    exitCode: res.exitCode,
    stderrTail: res.ok ? "" : res.stderr.slice(-800)
  };
}

