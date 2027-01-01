// ============================================================================
// ZeroBloc MCP by NEANT TV — Universal Game Project Inspector & Bug Doctor
//   Works on ANY existing game folder (Three.js, Babylon, Phaser, PixiJS,
//   Godot HTML5, Unity WebGL, Vite, or plain HTML5). Maps engine, assets,
//   entry points, and flags high-impact beginner bugs automatically!
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { resolveInWorkspace } from "./security.mjs";

const IGNORE_DIRS = new Set(["node_modules", ".git", "dist", "build", ".next", ".vite", ".cache"]);
const CODE_EXTS = new Set([".js", ".mjs", ".ts", ".tsx", ".jsx", ".html"]);

function walkProject(dir, rootDir, out, depth = 0) {
  if (depth > 6 || out.files.length >= 600) return;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const ent of entries) {
    if (out.files.length >= 600) break;
    if (IGNORE_DIRS.has(ent.name)) continue;
    const abs = path.join(dir, ent.name);
    const rel = path.relative(rootDir, abs).replace(/\\/g, "/");
    if (ent.isDirectory()) {
      walkProject(abs, rootDir, out, depth + 1);
    } else if (ent.isFile()) {
      out.files.push({ rel, abs, ext: path.extname(ent.name).toLowerCase() });
    }
  }
}

export function inspectGameProject(projectDir = ".", workspaceRoot = process.cwd()) {
  const safeDir = resolveInWorkspace(projectDir || ".", workspaceRoot, { mustExist: true, allowRoot: true });
  const scan = { files: [] };
  walkProject(safeDir, safeDir, scan);

  const detectedEngines = new Set();
  const assets = { glb: [], textures: [], audio: [], rules: [] };
  const findings = [];
  let hasIndexHtml = false;
  let hasAgentsMd = false;
  let hasQualityGate = false;
  let hasResizeHandler = false;
  let hasFixedStepOrClamp = false;
  let hasRequestAnimFrame = false;

  const pkgPath = path.join(safeDir, "package.json");
  let pkgJson = null;
  if (fs.existsSync(pkgPath)) {
    try {
      pkgJson = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
      const deps = { ...(pkgJson.dependencies || {}), ...(pkgJson.devDependencies || {}) };
      if (deps.three) detectedEngines.add("three.js");
      if (deps["@babylonjs/core"] || deps.babylonjs) detectedEngines.add("babylon.js");
      if (deps.phaser) detectedEngines.add("phaser");
      if (deps["pixi.js"]) detectedEngines.add("pixi.js");
      if (deps.playcanvas) detectedEngines.add("playcanvas");
      if (deps.vite) detectedEngines.add("vite");
    } catch { /* ignore */ }
  }

  for (const f of scan.files) {
    const low = f.rel.toLowerCase();
    if (low === "index.html") hasIndexHtml = true;
    if (low === "agents.md" || low === "claude.md") hasAgentsMd = true;
    if (f.ext === ".glb" || f.ext === ".gltf") assets.glb.push(f.rel);
    else if ([".png", ".jpg", ".jpeg", ".webp", ".hdr", ".ktx2"].includes(f.ext)) assets.textures.push(f.rel);
    else if ([".wav", ".mp3", ".ogg"].includes(f.ext)) assets.audio.push(f.rel);
    else if (f.ext === ".neant") assets.rules.push(f.rel);

    if (CODE_EXTS.has(f.ext)) {
      let content = "";
      try {
        const stat = fs.statSync(f.abs);
        if (stat.size <= 300_000) content = fs.readFileSync(f.abs, "utf8");
      } catch {
        continue;
      }
      if (!content) continue;

      if (/from\s+["']three["']|THREE\./.test(content)) detectedEngines.add("three.js");
      if (/BABYLON\./.test(content)) detectedEngines.add("babylon.js");
      if (/Phaser\./.test(content)) detectedEngines.add("phaser");
      if (/PIXI\./.test(content)) detectedEngines.add("pixi.js");
      if (/__ZEROBLOC_AUDIT__/.test(content)) hasQualityGate = true;
      if (/addEventListener\s*\(\s*["']resize["']/.test(content)) hasResizeHandler = true;
      if (/requestAnimationFrame/.test(content)) hasRequestAnimFrame = true;
      if (/FixedStep|Math\.min\s*\(\s*0\.0|clamp\s*\(\s*(?:raw)?dt/i.test(content)) hasFixedStepOrClamp = true;

      // Common beginner anti-patterns
      const isGateFile = /qualityGate/i.test(f.rel);
      if (!isGateFile && /new\s+THREE\.MeshBasicMaterial\s*\(/.test(content) && !/isSkyOrFx/.test(content)) {
        findings.push({
          severity: "warn",
          file: f.rel,
          issue: "MeshBasicMaterial found — unlit meshes ignore scene lights/shadows. Prefer MeshStandardMaterial with PBR maps."
        });
      }
      if (!isGateFile && /new\s+THREE\.BoxGeometry\s*\(/.test(content) && !/map\s*:|roughnessMap|normalMap|createCraftedPbrMaterial/.test(content)) {
        findings.push({
          severity: "warn",
          file: f.rel,
          issue: "Untextured BoxGeometry detected — consider sculpted geometry, CC0 Poly Haven PBR textures (zerobloc_pbr_fetch), or a GLB model."
        });
      }
      if (/setInterval\s*\([^,]+,\s*(16|17|33)\s*\)/.test(content)) {
        findings.push({
          severity: "warn",
          file: f.rel,
          issue: "Game loop using setInterval(16ms) — switch to requestAnimationFrame + FixedStepAccumulator to avoid frame stutter."
        });
      }
    }
  }

  if (hasRequestAnimFrame && !hasFixedStepOrClamp) {
    findings.push({
      severity: "info",
      file: "(simulation)",
      issue: "No dt clamping or FixedStepAccumulator detected — tab switching can cause huge delta-time spikes that teleport physics objects."
    });
  }
  if (detectedEngines.has("three.js") && !hasResizeHandler) {
    findings.push({
      severity: "info",
      file: "(viewport)",
      issue: "No window resize listener detected — resizing the browser window will stretch the 3D canvas."
    });
  }
  if (assets.audio.length === 0) {
    findings.push({
      severity: "tip",
      file: "assets/sfx/",
      issue: "No audio files found — use zerobloc_generate_sfx to synthesize crisp royalty-free .wav SFX offline in milliseconds."
    });
  }
  if (assets.textures.length === 0 && detectedEngines.has("three.js")) {
    findings.push({
      severity: "tip",
      file: "assets/pbr/",
      issue: "No local PBR texture scans found — use zerobloc_pbr_search + zerobloc_pbr_fetch for free CC0 Poly Haven surfaces."
    });
  }

  return {
    ok: true,
    projectDir: safeDir,
    engines: Array.from(detectedEngines),
    fileCount: scan.files.length,
    hasIndexHtml,
    hasAgentsMd,
    hasQualityGate,
    scripts: pkgJson?.scripts || {},
    assets: {
      glbCount: assets.glb.length,
      textureCount: assets.textures.length,
      audioCount: assets.audio.length,
      rulesFiles: assets.rules,
      sampleGlbs: assets.glb.slice(0, 12)
    },
    findings
  };
}

