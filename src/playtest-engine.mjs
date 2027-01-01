// ============================================================================
// ZeroBloc MCP by NEANT TV — Engine-Agnostic Muted Headless Chrome Playtester
//   Works on ANY browser game (Three.js, Babylon, Phaser, PixiJS, Godot HTML5,
//   Unity WebGL, Vite, plain HTML5 Canvas). Zero runtime dependencies!
//   * Always launches Chrome with `--headless=new --mute-audio` + clean
//     `Browser.close` teardown in `finally` (zero orphan browser processes)
//   * Captures console errors, uncaught exceptions, AND failed network/404s
//   * Supports inline multimodal JPEG/PNG image returns for AI vision models
//   * Detects blank/frozen frames via frame-hash diffing + canvas pixel probe
//   * Full input suite: hold, tap, combo, mouseMove, mouseClick, mouseDrag,
//     wheel, eval, wait, screenshot + desktop/mobile viewport presets
// ============================================================================
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { findChromeExecutable } from "./config.mjs";
import { assertLocalHttpUrl, resolveInWorkspace } from "./security.mjs";

const MIME = Object.freeze({
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".hdr": "application/octet-stream",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav"
});

const KEY_DEFS = Object.freeze({
  KeyW: { key: "w", code: "KeyW", keyCode: 87 },
  KeyA: { key: "a", code: "KeyA", keyCode: 65 },
  KeyS: { key: "s", code: "KeyS", keyCode: 83 },
  KeyD: { key: "d", code: "KeyD", keyCode: 68 },
  KeyE: { key: "e", code: "KeyE", keyCode: 69 },
  KeyF: { key: "f", code: "KeyF", keyCode: 70 },
  KeyJ: { key: "j", code: "KeyJ", keyCode: 74 },
  KeyK: { key: "k", code: "KeyK", keyCode: 75 },
  KeyL: { key: "l", code: "KeyL", keyCode: 76 },
  KeyQ: { key: "q", code: "KeyQ", keyCode: 81 },
  KeyR: { key: "r", code: "KeyR", keyCode: 82 },
  Space: { key: " ", code: "Space", keyCode: 32 },
  ShiftLeft: { key: "Shift", code: "ShiftLeft", keyCode: 16 },
  ControlLeft: { key: "Control", code: "ControlLeft", keyCode: 17 },
  ArrowUp: { key: "ArrowUp", code: "ArrowUp", keyCode: 38 },
  ArrowDown: { key: "ArrowDown", code: "ArrowDown", keyCode: 40 },
  ArrowLeft: { key: "ArrowLeft", code: "ArrowLeft", keyCode: 37 },
  ArrowRight: { key: "ArrowRight", code: "ArrowRight", keyCode: 39 },
  Enter: { key: "Enter", code: "Enter", keyCode: 13 },
  Escape: { key: "Escape", code: "Escape", keyCode: 27 },
  Tab: { key: "Tab", code: "Tab", keyCode: 9 },
  F2: { key: "F2", code: "F2", keyCode: 113 }
});

export const VIEWPORT_PRESETS = Object.freeze({
  desktop: { width: 1280, height: 720, mobile: false, dpr: 1 },
  "720p": { width: 1280, height: 720, mobile: false, dpr: 1 },
  "1080p": { width: 1920, height: 1080, mobile: false, dpr: 1 },
  mobile: { width: 390, height: 844, mobile: true, dpr: 2 },
  mobile_landscape: { width: 844, height: 390, mobile: true, dpr: 2 }
});

const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, Number(ms) || 0)));

function resolveViewport({ viewport = "desktop", width = 0, height = 0 } = {}) {
  const preset = VIEWPORT_PRESETS[String(viewport || "desktop").toLowerCase()] || VIEWPORT_PRESETS.desktop;
  return {
    width: width > 0 ? Math.max(320, Math.min(2560, Number(width))) : preset.width,
    height: height > 0 ? Math.max(240, Math.min(1600, Number(height))) : preset.height,
    mobile: preset.mobile,
    dpr: preset.dpr
  };
}

function resolveKeySpec(token) {
  const s = String(token || "").trim();
  if (KEY_DEFS[s]) return KEY_DEFS[s];
  if (s.length === 1) {
    const up = s.toUpperCase();
    if (KEY_DEFS[`Key${up}`]) return KEY_DEFS[`Key${up}`];
    return { key: s, code: `Key${up}`, keyCode: up.charCodeAt(0) };
  }
  const low = s.toLowerCase();
  if (low === "space") return KEY_DEFS.Space;
  if (low === "shift") return KEY_DEFS.ShiftLeft;
  if (low === "ctrl" || low === "control") return KEY_DEFS.ControlLeft;
  if (low === "esc") return KEY_DEFS.Escape;
  return { key: s, code: s, keyCode: 0 };
}

export function startStaticGameServer(rootDir, { port = 0, host = "127.0.0.1" } = {}) {
  const absRoot = path.resolve(rootDir);
  const server = http.createServer((req, res) => {
    const rawUrl = req.url || "/";
    const urlPath = decodeURIComponent(rawUrl.split("?")[0] || "/");
    const safeRel = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, "");
    let fp = path.join(absRoot, safeRel === path.sep || safeRel === "." ? "index.html" : safeRel);
    if (fs.existsSync(fp) && fs.statSync(fp).isDirectory()) {
      fp = path.join(fp, "index.html");
    }
    if (fs.existsSync(fp) && fs.statSync(fp).isFile()) {
      const ext = path.extname(fp).toLowerCase();
      res.writeHead(200, {
        "Content-Type": MIME[ext] || "application/octet-stream",
        "Cache-Control": "no-store",
        "Access-Control-Allow-Origin": "*"
      });
      if (req.method === "HEAD") res.end();
      else fs.createReadStream(fp).pipe(res);
      return;
    }
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(`Not found: ${urlPath}`);
  });

  return new Promise((resolve, reject) => {
    server.on("error", reject);
    server.listen(port, host, () => {
      const addr = server.address();
      resolve({
        server,
        port: addr.port,
        origin: `http://${host}:${addr.port}`,
        close: () => new Promise((done) => server.close(() => done()))
      });
    });
  });
}

function createCdpClient(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let nextId = 1;
    const pending = new Map();
    const listeners = new Map();

    ws.addEventListener("open", () => {
      resolve({
        send(method, params = {}, sessionId = undefined) {
          return new Promise((res, rej) => {
            const id = nextId++;
            const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
            const timer = setTimeout(() => {
              if (pending.has(id)) {
                pending.delete(id);
                rej(new Error(`CDP timeout on ${method}`));
              }
            }, 25000);
            pending.set(id, {
              resolve: (val) => { clearTimeout(timer); res(val); },
              reject: (err) => { clearTimeout(timer); rej(err); }
            });
            ws.send(JSON.stringify(payload));
          });
        },
        on(sessionId, method, fn) {
          const key = `${sessionId || "*"}::${method}`;
          if (!listeners.has(key)) listeners.set(key, new Set());
          listeners.get(key).add(fn);
          return () => listeners.get(key)?.delete(fn);
        },
        close() {
          try { ws.close(); } catch { /* ignore */ }
        }
      });
    });

    ws.addEventListener("error", (err) => reject(err));
    ws.addEventListener("message", (ev) => {
      let msg;
      try { msg = JSON.parse(String(ev.data)); } catch { return; }
      if (msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) p.reject(new Error(`CDP ${msg.error.code}: ${msg.error.message}`));
        else p.resolve(msg.result);
        return;
      }
      if (msg.method) {
        const spec = listeners.get(`${msg.sessionId || "*"}::${msg.method}`);
        if (spec) for (const fn of spec) { try { fn(msg.params); } catch { /* ignore */ } }
        const glob = listeners.get(`*::${msg.method}`);
        if (glob) for (const fn of glob) { try { fn(msg.params, msg.sessionId); } catch { /* ignore */ } }
      }
    });
  });
}

async function waitForChromeWs(port, timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) {
        const data = await res.json();
        if (data?.webSocketDebuggerUrl) return data.webSocketDebuggerUrl;
      }
    } catch { /* retry */ }
    await sleep(120);
  }
  throw new Error(`Timed out waiting for headless Chrome DevTools on port ${port}`);
}

async function withHeadlessBrowser({ chromePath = "", viewport = "desktop", width = 0, height = 0 }, fn) {
  const chrome = findChromeExecutable(chromePath);
  if (!chrome) {
    throw new Error("Chrome / Edge / Chromium executable not found. Install Chrome or set ZEROBLOC_CHROME_PATH.");
  }

  const vp = resolveViewport({ viewport, width, height });
  const cdpPort = 19222 + Math.floor(Math.random() * 12000);
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "zerobloc-chrome-"));
  const chromeArgs = [
    "--headless=new",
    "--mute-audio",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-background-networking",
    "--enable-unsafe-webgpu",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
    ...(process.platform === "linux" && (process.env.CI || process.env.ZEROBLOC_SWIFTSHADER === "1")
      ? ["--use-gl=angle", "--use-angle=swiftshader"]
      : []),
    `--window-size=${vp.width},${vp.height}`,
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${profileDir}`,
    "about:blank"
  ];
  const proc = spawn(chrome, chromeArgs, { stdio: "ignore", windowsHide: true });

  let cdp = null;
  try {
    const wsUrl = await waitForChromeWs(cdpPort, 25000);
    cdp = await createCdpClient(wsUrl);
    const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
    await cdp.send("Page.enable", {}, sessionId);
    await cdp.send("Runtime.enable", {}, sessionId);
    await cdp.send("Network.enable", {}, sessionId);
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: vp.width,
      height: vp.height,
      deviceScaleFactor: vp.dpr,
      mobile: vp.mobile
    }, sessionId);
    return await fn({ cdp, sessionId, chrome, vp });
  } finally {
    try { await cdp?.send("Browser.close"); } catch { /* ignore */ }
    try { cdp?.close(); } catch { /* ignore */ }
    await sleep(180);
    try { if (!proc.killed) proc.kill(); } catch { /* ignore */ }
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

function attachDiagnosticListeners(cdp, sessionId) {
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  const reqUrls = new Map();

  cdp.on(sessionId, "Runtime.exceptionThrown", (ev) => {
    pageErrors.push(ev?.exceptionDetails?.exception?.description || ev?.exceptionDetails?.text || "Uncaught exception");
  });
  cdp.on(sessionId, "Runtime.consoleAPICalled", (ev) => {
    if (ev?.type === "error") {
      const text = (ev.args || []).map((a) => a.value ?? a.description ?? "").join(" ").trim();
      if (text) consoleErrors.push(text);
    }
  });
  cdp.on(sessionId, "Network.requestWillBeSent", (ev) => {
    if (ev?.requestId && ev?.request?.url) reqUrls.set(ev.requestId, ev.request.url);
  });
  cdp.on(sessionId, "Network.responseReceived", (ev) => {
    const status = Number(ev?.response?.status || 0);
    const url = ev?.response?.url || reqUrls.get(ev?.requestId) || "";
    // Ignore optional favicon 404 or optional Poly Haven HEAD probe 404
    if (status >= 400 && !/\/favicon\.ico$/i.test(url) && !/\/assets\/pbr\/[^/]+\/[^/]+_diff\.jpg$/i.test(url)) {
      failedRequests.push({ url, status, errorText: ev?.response?.statusText || `HTTP ${status}` });
    }
  });
  cdp.on(sessionId, "Network.loadingFailed", (ev) => {
    if (ev?.canceled) return;
    const url = reqUrls.get(ev?.requestId) || "";
    if (!url || /\/favicon\.ico$/i.test(url)) return;
    failedRequests.push({ url, status: 0, errorText: ev?.errorText || "Network error" });
  });

  return { consoleErrors, pageErrors, failedRequests };
}

async function evalJson(cdp, sessionId, expression) {
  const res = await cdp.send(
    "Runtime.evaluate",
    { expression, returnByValue: true, awaitPromise: true },
    sessionId
  );
  if (res?.exceptionDetails) {
    throw new Error(res.exceptionDetails.text || "Browser evaluation error");
  }
  return res?.result?.value;
}

async function sampleFpsAndCanvas(cdp, sessionId, durationMs = 1100) {
  return evalJson(
    cdp,
    sessionId,
    `(async () => {
      const deltas = [];
      let prev = performance.now();
      const end = prev + ${Math.max(300, Math.min(4000, Number(durationMs) || 1100))};
      await new Promise((resolve) => {
        function tick(now) {
          deltas.push(now - prev);
          prev = now;
          if (now >= end) resolve();
          else requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      });
      deltas.sort((a, b) => a - b);
      const avg = deltas.length ? deltas.reduce((s, x) => s + x, 0) / deltas.length : 0;
      const p95 = deltas.length ? deltas[Math.min(deltas.length - 1, Math.floor(deltas.length * 0.95))] : 0;
      const canvas = document.querySelector("canvas");
      const rect = canvas ? canvas.getBoundingClientRect() : null;
      const overflowX = Math.max(0, Math.round((document.documentElement.scrollWidth || 0) - window.innerWidth));
      const audit = typeof window.__ZEROBLOC_AUDIT__ === "function" ? window.__ZEROBLOC_AUDIT__() : null;
      const state = typeof window.__ZEROBLOC_STATE__ === "function" ? window.__ZEROBLOC_STATE__() : null;
      return {
        frames: deltas.length,
        avgFps: avg > 0 ? Number((1000 / avg).toFixed(1)) : 0,
        avgFrameMs: Number(avg.toFixed(2)),
        p95FrameMs: Number(p95.toFixed(2)),
        hasCanvas: Boolean(canvas && rect && rect.width >= 64 && rect.height >= 64),
        canvasSize: rect ? { width: Math.round(rect.width), height: Math.round(rect.height) } : null,
        viewportOverflowPx: overflowX,
        sceneAudit: audit,
        gameState: state
      };
    })()`
  );
}

async function captureFrame(cdp, sessionId, { savePath = "", inlineFormat = "jpeg", quality = 80 } = {}) {
  let savedBytes = 0;
  let hash = "";
  if (savePath) {
    const pngShot = await cdp.send("Page.captureScreenshot", { format: "png" }, sessionId);
    const pngBuf = Buffer.from(pngShot.data, "base64");
    fs.mkdirSync(path.dirname(savePath), { recursive: true });
    fs.writeFileSync(savePath, pngBuf);
    savedBytes = pngBuf.length;
    hash = crypto.createHash("sha256").update(pngBuf).digest("hex").slice(0, 16);
  }
  const inlineShot = await cdp.send(
    "Page.captureScreenshot",
    inlineFormat === "png" ? { format: "png" } : { format: "jpeg", quality },
    sessionId
  );
  const inlineBuf = Buffer.from(inlineShot.data, "base64");
  if (!hash) hash = crypto.createHash("sha256").update(inlineBuf).digest("hex").slice(0, 16);
  return {
    hash,
    bytes: savedBytes || inlineBuf.length,
    inline: {
      mimeType: inlineFormat === "png" ? "image/png" : "image/jpeg",
      data: inlineShot.data
    }
  };
}

function listLocalFilesLower(rootDir, rel = "", out = []) {
  if (!rootDir || !fs.existsSync(rootDir)) return out;
  const cur = rel ? path.join(rootDir, rel) : rootDir;
  let items = [];
  try { items = fs.readdirSync(cur, { withFileTypes: true }); } catch { return out; }
  for (const item of items) {
    if (item.isDirectory()) {
      if (item.name === "node_modules" || item.name.startsWith(".")) continue;
      listLocalFilesLower(rootDir, rel ? `${rel}/${item.name}` : item.name, out);
    } else if (item.isFile()) {
      out.push(rel ? `${rel}/${item.name}` : item.name);
    }
  }
  return out;
}

function buildAutoFixHints({ failedRequests = [], consoleErrors = [], pageErrors = [], telemetry = {}, projectRoot = "" }) {
  const hints = [];
  const allFiles = projectRoot ? listLocalFilesLower(projectRoot) : [];

  for (const fail of failedRequests) {
    const rawUrl = String(fail?.url || "");
    let pathname = "";
    try { pathname = decodeURIComponent(new URL(rawUrl).pathname).replace(/^\/+/, ""); } catch {}
    if (pathname) {
      const base = path.posix.basename(pathname).toLowerCase();
      const match = allFiles.find((f) => f.toLowerCase() === pathname.toLowerCase() || path.posix.basename(f).toLowerCase() === base);
      if (match) {
        hints.push(`404 on "${pathname}" -> found "${match}" in project folder. Fix filename/path casing to "./${match}".`);
      } else {
        hints.push(`404 on "${pathname}" -> file missing. Generate it offline with zerobloc_generate_textures / zerobloc_generate_sprites / zerobloc_generate_sfx or fetch via zerobloc_pbr_fetch.`);
      }
    }
  }

  const allErrs = [...consoleErrors, ...pageErrors].map((e) => String(e?.message || e || "")).join("\n");
  if (/THREE is not defined/i.test(allErrs)) {
    hints.push("THREE is not defined -> ensure index.html defines an importmap for 'three' or imports * as THREE from 'three'.");
  }
  if (/WebGL|context lost/i.test(allErrs)) {
    hints.push("WebGL error -> check GPU context flags or switch to an offline Canvas 2D template (arcade_2d) for zero-GPU environments.");
  }
  if (telemetry.hasCanvas === false) {
    hints.push("No <canvas> element found on page -> ensure your game mounts a <canvas> inside index.html before animation starts.");
  }
  if ((telemetry.viewportOverflowPx || 0) > 2) {
    hints.push(`Horizontal overflow detected (${telemetry.viewportOverflowPx}px) -> add max-width: 100vw; overflow: hidden on html, body and responsive HUD widths.`);
  }
  return hints;
}

export async function auditGame({
  projectDir = "",
  url = "",
  workspaceRoot = process.cwd(),
  chromePath = "",
  viewport = "desktop",
  width = 0,
  height = 0,
  waitMs = 2000,
  screenshotPath = "",
  returnImage = true
} = {}) {
  let staticSrv = null;
  let targetUrl = "";
  let safeProjectRoot = "";

  if (url) {
    targetUrl = assertLocalHttpUrl(url);
  } else {
    safeProjectRoot = resolveInWorkspace(projectDir || ".", workspaceRoot, { mustExist: true, allowRoot: true });
    staticSrv = await startStaticGameServer(safeProjectRoot);
    targetUrl = `${staticSrv.origin}/index.html`;
  }

  const savedScreenshot = screenshotPath
    ? resolveInWorkspace(screenshotPath, workspaceRoot, { mustExist: false, allowRoot: false })
    : "";

  try {
    return await withHeadlessBrowser({ chromePath, viewport, width, height }, async ({ cdp, sessionId, chrome, vp }) => {
      const diag = attachDiagnosticListeners(cdp, sessionId);

      await cdp.send("Page.navigate", { url: targetUrl }, sessionId);
      const minWait = Math.max(400, Math.min(10000, Number(waitMs) || 2000));
      const deadline = Date.now() + Math.max(minWait, 4500);
      await sleep(Math.min(minWait, 900));
      while (Date.now() < deadline) {
        const ready = await evalJson(cdp, sessionId, `Boolean(document.querySelector('canvas') && (typeof window.__ZEROBLOC_AUDIT__ === 'function' || document.readyState === 'complete'))`);
        if (ready) break;
        await sleep(250);
      }
      await sleep(500);

      const telemetry = await sampleFpsAndCanvas(cdp, sessionId, 1100);
      const shot = (savedScreenshot || returnImage)
        ? await captureFrame(cdp, sessionId, { savePath: savedScreenshot })
        : null;

      const sceneOk = telemetry.sceneAudit ? Boolean(telemetry.sceneAudit.ok) : true;
      const errorsCount = diag.consoleErrors.length + diag.pageErrors.length + diag.failedRequests.length;
      const ok = Boolean(telemetry.hasCanvas && sceneOk && errorsCount === 0);
      const autoFixHints = buildAutoFixHints({
        failedRequests: diag.failedRequests,
        consoleErrors: diag.consoleErrors,
        pageErrors: diag.pageErrors,
        telemetry,
        projectRoot: safeProjectRoot
      });

      const result = {
        ok,
        targetUrl,
        viewport: vp,
        chromeExecutable: chrome,
        consoleErrors: diag.consoleErrors,
        pageErrors: diag.pageErrors,
        failedRequests: diag.failedRequests,
        autoFixHints,
        ...telemetry,
        frameHash: shot?.hash || null,
        screenshotPath: savedScreenshot || null
      };
      if (returnImage && shot?.inline) {
        result._inlineImages = [{ label: "audit_frame", ...shot.inline }];
      }
      return result;
    });
  } finally {
    if (staticSrv) await staticSrv.close();
  }
}

export async function runPlaytestSession({
  projectDir = "",
  url = "",
  actions = [],
  workspaceRoot = process.cwd(),
  chromePath = "",
  viewport = "desktop",
  width = 0,
  height = 0,
  bootWaitMs = 1800,
  screenshotDir = "",
  returnImages = true
} = {}) {
  let staticSrv = null;
  let targetUrl = "";
  let safeProjectRoot = "";

  if (url) {
    targetUrl = assertLocalHttpUrl(url);
  } else {
    safeProjectRoot = resolveInWorkspace(projectDir || ".", workspaceRoot, { mustExist: true, allowRoot: true });
    staticSrv = await startStaticGameServer(safeProjectRoot);
    targetUrl = `${staticSrv.origin}/index.html`;
  }

  const outDir = screenshotDir
    ? resolveInWorkspace(screenshotDir, workspaceRoot, { mustExist: false, allowRoot: true })
    : "";

  const defaultActions = actions.length > 0
    ? actions
    : [
        { type: "screenshot", label: "01_boot" },
        { type: "hold", key: "KeyW", durationMs: 600 },
        { type: "tap", key: "Space" },
        { type: "hold", key: "KeyD", durationMs: 500 },
        { type: "screenshot", label: "02_after_input" }
      ];

  try {
    return await withHeadlessBrowser({ chromePath, viewport, width, height }, async ({ cdp, sessionId, vp }) => {
      const diag = attachDiagnosticListeners(cdp, sessionId);

      await cdp.send("Page.navigate", { url: targetUrl }, sessionId);
      const minBoot = Math.max(400, Math.min(10000, Number(bootWaitMs) || 1800));
      const bootDeadline = Date.now() + Math.max(minBoot, 5000);
      await sleep(Math.min(minBoot, 800));
      while (Date.now() < bootDeadline) {
        const ready = await evalJson(cdp, sessionId, `Boolean(document.querySelector('canvas') && (typeof window.__ZEROBLOC_STATE__ === 'function' || document.readyState === 'complete'))`);
        if (ready) break;
        await sleep(250);
      }
      await sleep(450);

      // Focus canvas cleanly
      await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: vp.width / 2, y: vp.height / 2, button: "left", clickCount: 1 }, sessionId);
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: vp.width / 2, y: vp.height / 2, button: "left", clickCount: 1 }, sessionId);

      const initialState = await evalJson(cdp, sessionId, `typeof window.__ZEROBLOC_STATE__ === "function" ? window.__ZEROBLOC_STATE__() : null`);
      const screenshots = [];
      const inlineImages = [];
      const evalResults = [];
      const actionLog = [];

      const sendKey = async (type, spec) => {
        await cdp.send("Input.dispatchKeyEvent", {
          type,
          key: spec.key,
          code: spec.code,
          windowsVirtualKeyCode: spec.keyCode,
          nativeVirtualKeyCode: spec.keyCode
        }, sessionId);
      };

      for (let idx = 0; idx < defaultActions.length; idx++) {
        const act = defaultActions[idx] || {};
        const type = String(act.type || "wait").toLowerCase();

        if (type === "wait") {
          const dur = Math.min(5000, Number(act.durationMs) || 300);
          await sleep(dur);
          actionLog.push({ idx, type, durationMs: dur });
        } else if (type === "tap" || type === "hold") {
          const spec = resolveKeySpec(act.key || "Space");
          const dur = type === "hold" ? Math.min(4000, Number(act.durationMs) || 400) : 70;
          await sendKey("keyDown", spec);
          await sleep(dur);
          await sendKey("keyUp", spec);
          actionLog.push({ idx, type, key: spec.code, durationMs: dur });
        } else if (type === "combo") {
          const keys = (Array.isArray(act.keys) ? act.keys : []).map(resolveKeySpec);
          const dur = Math.min(4000, Number(act.durationMs) || 450);
          for (const k of keys) await sendKey("keyDown", k);
          await sleep(dur);
          for (const k of keys.slice().reverse()) await sendKey("keyUp", k);
          actionLog.push({ idx, type, keys: keys.map((k) => k.code), durationMs: dur });
        } else if (type === "mousemove") {
          const x = Math.round(Number(act.x ?? vp.width / 2));
          const y = Math.round(Number(act.y ?? vp.height / 2));
          await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y }, sessionId);
          actionLog.push({ idx, type, x, y });
        } else if (type === "mouseclick") {
          const x = Math.round(Number(act.x ?? vp.width / 2));
          const y = Math.round(Number(act.y ?? vp.height / 2));
          const button = act.button || "left";
          await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button, clickCount: 1 }, sessionId);
          await sleep(50);
          await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button, clickCount: 1 }, sessionId);
          actionLog.push({ idx, type, x, y, button });
        } else if (type === "mousedrag") {
          const fromX = Math.round(Number(act.fromX ?? vp.width * 0.4));
          const fromY = Math.round(Number(act.fromY ?? vp.height * 0.5));
          const toX = Math.round(Number(act.toX ?? vp.width * 0.65));
          const toY = Math.round(Number(act.toY ?? vp.height * 0.5));
          const steps = Math.max(2, Math.min(24, Number(act.steps) || 8));
          const button = act.button || "left";
          await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: fromX, y: fromY, button, clickCount: 1 }, sessionId);
          for (let s = 1; s <= steps; s++) {
            const t = s / steps;
            await cdp.send("Input.dispatchMouseEvent", {
              type: "mouseMoved",
              x: Math.round(fromX + (toX - fromX) * t),
              y: Math.round(fromY + (toY - fromY) * t),
              button,
              buttons: button === "right" ? 2 : 1
            }, sessionId);
            await sleep(25);
          }
          await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: toX, y: toY, button, clickCount: 1 }, sessionId);
          actionLog.push({ idx, type, fromX, fromY, toX, toY, steps });
        } else if (type === "wheel") {
          const x = Math.round(Number(act.x ?? vp.width / 2));
          const y = Math.round(Number(act.y ?? vp.height / 2));
          const deltaY = Number(act.deltaY ?? -120);
          await cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY }, sessionId);
          actionLog.push({ idx, type, x, y, deltaY });
        } else if (type === "eval" && act.expression) {
          const val = await evalJson(cdp, sessionId, String(act.expression));
          evalResults.push({ label: act.label || `eval_${idx + 1}`, value: val });
          actionLog.push({ idx, type, label: act.label || `eval_${idx + 1}` });
        } else if (type === "screenshot") {
          const label = String(act.label || `frame_${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, "_");
          const savePath = outDir ? path.join(outDir, `${label}.png`) : "";
          const cap = await captureFrame(cdp, sessionId, { savePath });
          screenshots.push({ label, path: savePath || null, bytes: cap.bytes, hash: cap.hash });
          if (returnImages && inlineImages.length < 3) {
            inlineImages.push({ label, ...cap.inline });
          }
          actionLog.push({ idx, type, label, path: savePath || null, hash: cap.hash });
        }
      }

      const finalTelemetry = await sampleFpsAndCanvas(cdp, sessionId, 900);
      const uniqueHashes = new Set(screenshots.map((s) => s.hash).filter(Boolean));
      const framesChanged = screenshots.length >= 2 ? uniqueHashes.size > 1 : null;
      const errorsCount = diag.consoleErrors.length + diag.pageErrors.length + diag.failedRequests.length;
      const ok = Boolean(
        finalTelemetry.hasCanvas &&
        errorsCount === 0 &&
        (!finalTelemetry.sceneAudit || finalTelemetry.sceneAudit.ok)
      );

      const autoFixHints = buildAutoFixHints({
        failedRequests: diag.failedRequests,
        consoleErrors: diag.consoleErrors,
        pageErrors: diag.pageErrors,
        telemetry: finalTelemetry,
        projectRoot: safeProjectRoot
      });

      const result = {
        ok,
        targetUrl,
        viewport: vp,
        initialState,
        finalState: finalTelemetry.gameState,
        sceneAudit: finalTelemetry.sceneAudit,
        avgFps: finalTelemetry.avgFps,
        p95FrameMs: finalTelemetry.p95FrameMs,
        viewportOverflowPx: finalTelemetry.viewportOverflowPx,
        framesChanged,
        actionsExecuted: actionLog,
        evalResults,
        screenshots,
        consoleErrors: diag.consoleErrors,
        pageErrors: diag.pageErrors,
        failedRequests: diag.failedRequests,
        autoFixHints
      };
      if (returnImages && inlineImages.length > 0) {
        result._inlineImages = inlineImages;
      }
      return result;
    });
  } finally {
    if (staticSrv) await staticSrv.close();
  }
}
