// ============================================================================
// ZeroBloc MCP by NEANT TV — Configuration & Cross-Platform Tool Discovery
//   Zero runtime dependencies. Pure Node.js >= 22 ESM.
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

export function normalizePathForCompare(p) {
  const resolved = path.resolve(String(p || ""));
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

function isUnexpandedPlaceholder(val) {
  return /^\$\{[^}]+\}$/.test(val) || /^%[A-Z0-9_]+%$/i.test(val);
}

export function resolveWorkspaceRoot(explicitRoot = "", env = process.env) {
  const explicit = String(explicitRoot || "").trim();
  const fromEnv = String(env.ZEROBLOC_WORKSPACE_ROOT || "").trim();
  const raw = (explicit && !isUnexpandedPlaceholder(explicit))
    ? explicit
    : (fromEnv && !isUnexpandedPlaceholder(fromEnv))
      ? fromEnv
      : process.cwd();
  const abs = path.resolve(raw);
  if (fs.existsSync(abs)) {
    return fs.realpathSync(abs);
  }
  return abs;
}

export function createConfig({ workspaceRoot = "", chromePath = "", blenderPath = "", falKey = "", env = process.env } = {}) {
  return Object.freeze({
    workspaceRoot: resolveWorkspaceRoot(workspaceRoot, env),
    chromePath: String(chromePath || env.ZEROBLOC_CHROME_PATH || env.CHROME_PATH || "").trim(),
    blenderPath: String(blenderPath || env.ZEROBLOC_BLENDER_PATH || env.BLENDER_PATH || "").trim(),
    falKey: String(falKey || env.FAL_KEY || "").trim(),
    allowNetworkPbr: String(env.ZEROBLOC_OFFLINE || "").trim() !== "1"
  });
}

function commandOnPath(cmd) {
  const finder = process.platform === "win32" ? "where" : "which";
  const res = spawnSync(finder, [cmd], { encoding: "utf8", windowsHide: true, timeout: 4000 });
  if (res.status === 0 && res.stdout) {
    const first = res.stdout.split(/\r?\n/).map((l) => l.trim()).find(Boolean);
    if (first && fs.existsSync(first)) return first;
  }
  return "";
}

export function findChromeExecutable(explicitPath = "") {
  if (explicitPath && fs.existsSync(explicitPath)) return explicitPath;
  const envPath = String(process.env.ZEROBLOC_CHROME_PATH || process.env.CHROME_PATH || "").trim();
  if (envPath && fs.existsSync(envPath)) return envPath;

  const candidates = [];
  if (process.platform === "win32") {
    const pf = process.env["ProgramFiles"] || "C:\\Program Files";
    const pf86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
    const local = process.env.LOCALAPPDATA || "";
    candidates.push(
      path.join(pf, "Google", "Chrome", "Application", "chrome.exe"),
      path.join(pf86, "Google", "Chrome", "Application", "chrome.exe"),
      local ? path.join(local, "Google", "Chrome", "Application", "chrome.exe") : "",
      path.join(pf, "Microsoft", "Edge", "Application", "msedge.exe"),
      path.join(pf86, "Microsoft", "Edge", "Application", "msedge.exe"),
      path.join(pf, "BraveSoftware", "Brave-Browser", "Application", "brave.exe")
    );
  } else if (process.platform === "darwin") {
    candidates.push(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"
    );
  } else {
    candidates.push(
      "/usr/bin/google-chrome",
      "/usr/bin/google-chrome-stable",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
      "/snap/bin/chromium",
      "/usr/bin/microsoft-edge"
    );
  }

  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }

  for (const bin of ["google-chrome", "chromium", "chromium-browser", "chrome", "msedge"]) {
    const found = commandOnPath(bin);
    if (found) return found;
  }
  return "";
}

export function findBlenderExecutable(explicitPath = "") {
  if (explicitPath && fs.existsSync(explicitPath)) return explicitPath;
  const envPath = String(process.env.ZEROBLOC_BLENDER_PATH || process.env.BLENDER_PATH || "").trim();
  if (envPath && fs.existsSync(envPath)) return envPath;

  const candidates = [];
  if (process.platform === "win32") {
    const pf = process.env["ProgramFiles"] || "C:\\Program Files";
    const bfDir = path.join(pf, "Blender Foundation");
    if (fs.existsSync(bfDir)) {
      try {
        const dirs = fs.readdirSync(bfDir, { withFileTypes: true })
          .filter((d) => d.isDirectory() && /^Blender/i.test(d.name))
          .map((d) => d.name)
          .sort()
          .reverse();
        for (const d of dirs) {
          candidates.push(path.join(bfDir, d, "blender.exe"));
        }
      } catch { /* ignore */ }
    }
  } else if (process.platform === "darwin") {
    candidates.push("/Applications/Blender.app/Contents/MacOS/Blender");
  } else {
    candidates.push("/usr/bin/blender", "/usr/local/bin/blender", "/snap/bin/blender");
  }

  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  return commandOnPath("blender");
}

