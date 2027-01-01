// ============================================================================
// ZeroBloc MCP by NEANT TV — Muted Headless Chrome Playtest & Audit Engine
//   Zero runtime dependencies (Node >= 22 native WebSocket + http + CDP).
//   Always launches Chrome with `--headless=new --mute-audio` and ALWAYS calls
//   CDP `Browser.close` in `finally` before killing the child process so zero
//   orphan browser processes or audio streams are ever left behind.
// ============================================================================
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
  KeyJ: { key: "j", code: "KeyJ", keyCode: 74 },
  KeyK: { key: "k", code: "KeyK", keyCode: 75 },
  KeyL: { key: "l", code: "KeyL", keyCode: 76 },
  KeyQ: { key: "q", code: "KeyQ", keyCode: 81 },
  KeyR: { key: "r", code: "KeyR", keyCode: 82 },
  Space: { key: " ", code: "Space", keyCode: 32 },
  ShiftLeft: { key: "Shift", code: "ShiftLeft", keyCode: 16 },
  ArrowUp: { key: "ArrowUp", code: "ArrowUp", keyCode: 38 },
  ArrowDown: { key: "ArrowDown", code: "ArrowDown", keyCode: 40 },
  ArrowLeft: { key: "ArrowLeft", code: "ArrowLeft", keyCode: 37 },
  ArrowRight: { key: "ArrowRight", code: "ArrowRight", keyCode: 39 },
  Enter: { key: "Enter", code: "Enter", keyCode: 13 },
  Escape: { key: "Escape", code: "Escape", keyCode: 27 },
  F2: { key: "F2", code: "F2", keyCode: 113 }
});

const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, Number(ms) || 0)));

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
      if (req.method === "HEAD") {
        res.end();
      } else {
        fs.createReadStream(fp).pipe(res);
      }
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

async function waitForChromeWs(port, timeoutMs = 15000) {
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

async function withHeadlessBrowser({ chromePath = "", width = 1280, height = 720 }, fn) {
  const chrome = findChromeExecutable(chromePath);
  if (!chrome) {
    throw new Error("Chrome / Edge / Chromium executable not found. Install Chrome or set ZEROBLOC_CHROME_PATH.");
  }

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
    `--window-size=${width},${height}`,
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
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false
    }, sessionId);
    return await fn({ cdp, sessionId, chrome });
  } finally {
    try { await cdp?.send("Browser.close"); } catch { /* ignore */ }
    try { cdp?.close(); } catch { /* ignore */ }
    await sleep(180);
    try { if (!proc.killed) proc.kill(); } catch { /* ignore */ }
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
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

async function sampleFpsAndCanvas(cdp, sessionId, durationMs = 1200) {
  return evalJson(
    cdp,
    sessionId,
    `(async () => {
      const deltas = [];
      let prev = performance.now();
      const end = prev + ${Math.max(300, Math.min(4000, Number(durationMs) || 1200))};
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
      const audit = typeof window.__ZEROBLOC_AUDIT__ === "function" ? window.__ZEROBLOC_AUDIT__() : null;
      const state = typeof window.__ZEROBLOC_STATE__ === "function" ? window.__ZEROBLOC_STATE__() : null;
      return {
        frames: deltas.length,
        avgFps: avg > 0 ? Number((1000 / avg).toFixed(1)) : 0,
        avgFrameMs: Number(avg.toFixed(2)),
        p95FrameMs: Number(p95.toFixed(2)),
        hasCanvas: Boolean(canvas && rect && rect.width >= 64 && rect.height >= 64),
        canvasSize: rect ? { width: Math.round(rect.width), height: Math.round(rect.height) } : null,
        sceneAudit: audit,
        gameState: state
      };
    })()`
  );
}

export async function auditGame({
  projectDir = "",
  url = "",
  workspaceRoot = process.cwd(),
  chromePath = "",
  waitMs = 2000,
  screenshotPath = "",
  width = 1280,
  height = 720
} = {}) {
  let staticSrv = null;
  let targetUrl = "";

  if (url) {
    targetUrl = assertLocalHttpUrl(url);
  } else {
    const safeDir = resolveInWorkspace(projectDir || ".", workspaceRoot, { mustExist: true, allowRoot: true });
    staticSrv = await startStaticGameServer(safeDir);
    targetUrl = `${staticSrv.origin}/index.html`;
  }

  const savedScreenshot = screenshotPath
    ? resolveInWorkspace(screenshotPath, workspaceRoot, { mustExist: false, allowRoot: false })
    : "";

  try {
    return await withHeadlessBrowser({ chromePath, width, height }, async ({ cdp, sessionId, chrome }) => {
      const consoleErrors = [];
      const pageErrors = [];
      cdp.on(sessionId, "Runtime.exceptionThrown", (ev) => {
        pageErrors.push(ev?.exceptionDetails?.exception?.description || ev?.exceptionDetails?.text || "Uncaught exception");
      });
      cdp.on(sessionId, "Runtime.consoleAPICalled", (ev) => {
        if (ev?.type === "error") {
          const text = (ev.args || []).map((a) => a.value ?? a.description ?? "").join(" ").trim();
          if (text) consoleErrors.push(text);
        }
      });

      await cdp.send("Page.navigate", { url: targetUrl }, sessionId);
      await sleep(Math.max(400, Math.min(10000, Number(waitMs) || 2000)));

      const telemetry = await sampleFpsAndCanvas(cdp, sessionId, 1100);

      let screenshotSavedTo = null;
      if (savedScreenshot) {
        const shot = await cdp.send("Page.captureScreenshot", { format: "png" }, sessionId);
        fs.mkdirSync(path.dirname(savedScreenshot), { recursive: true });
        fs.writeFileSync(savedScreenshot, Buffer.from(shot.data, "base64"));
        screenshotSavedTo = savedScreenshot;
      }

      const sceneOk = telemetry.sceneAudit ? Boolean(telemetry.sceneAudit.ok) : true;
      const errorsCount = consoleErrors.length + pageErrors.length;
      const ok = Boolean(telemetry.hasCanvas && sceneOk && errorsCount === 0);

      return {
        ok,
        targetUrl,
        chromeExecutable: chrome,
        consoleErrors,
        pageErrors,
        ...telemetry,
        screenshotPath: screenshotSavedTo
      };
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
  bootWaitMs = 1800,
  screenshotDir = "",
  width = 1280,
  height = 720
} = {}) {
  let staticSrv = null;
  let targetUrl = "";

  if (url) {
    targetUrl = assertLocalHttpUrl(url);
  } else {
    const safeDir = resolveInWorkspace(projectDir || ".", workspaceRoot, { mustExist: true, allowRoot: true });
    staticSrv = await startStaticGameServer(safeDir);
    targetUrl = `${staticSrv.origin}/index.html`;
  }

  const outDir = screenshotDir
    ? resolveInWorkspace(screenshotDir, workspaceRoot, { mustExist: false, allowRoot: true })
    : "";

  const defaultActions = actions.length > 0
    ? actions
    : [
        { type: "screenshot", label: "01_boot" },
        { type: "hold", key: "KeyW", durationMs: 650 },
        { type: "tap", key: "Space" },
        { type: "hold", key: "KeyD", durationMs: 550 },
        { type: "screenshot", label: "02_after_move" }
      ];

  try {
    return await withHeadlessBrowser({ chromePath, width, height }, async ({ cdp, sessionId }) => {
      const consoleErrors = [];
      const pageErrors = [];
      cdp.on(sessionId, "Runtime.exceptionThrown", (ev) => {
        pageErrors.push(ev?.exceptionDetails?.exception?.description || ev?.exceptionDetails?.text || "Uncaught exception");
      });
      cdp.on(sessionId, "Runtime.consoleAPICalled", (ev) => {
        if (ev?.type === "error") {
          const text = (ev.args || []).map((a) => a.value ?? a.description ?? "").join(" ").trim();
          if (text) consoleErrors.push(text);
        }
      });

      await cdp.send("Page.navigate", { url: targetUrl }, sessionId);
      await sleep(Math.max(400, Math.min(10000, Number(bootWaitMs) || 1800)));

      // Focus canvas cleanly
      await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: width / 2, y: height / 2, button: "left", clickCount: 1 }, sessionId);
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: width / 2, y: height / 2, button: "left", clickCount: 1 }, sessionId);

      const initialState = await evalJson(cdp, sessionId, `typeof window.__ZEROBLOC_STATE__ === "function" ? window.__ZEROBLOC_STATE__() : null`);
      const screenshots = [];
      const actionLog = [];

      for (let idx = 0; idx < defaultActions.length; idx++) {
        const act = defaultActions[idx] || {};
        const type = String(act.type || "wait").toLowerCase();
        if (type === "wait") {
          await sleep(Math.min(5000, Number(act.durationMs) || 300));
          actionLog.push({ idx, type, durationMs: act.durationMs || 300 });
        } else if (type === "tap" || type === "hold") {
          const spec = resolveKeySpec(act.key || "Space");
          const dur = type === "hold" ? Math.min(4000, Number(act.durationMs) || 400) : 70;
          await cdp.send("Input.dispatchKeyEvent", {
            type: "keyDown",
            key: spec.key,
            code: spec.code,
            windowsVirtualKeyCode: spec.keyCode,
            nativeVirtualKeyCode: spec.keyCode
          }, sessionId);
          await sleep(dur);
          await cdp.send("Input.dispatchKeyEvent", {
            type: "keyUp",
            key: spec.key,
            code: spec.code,
            windowsVirtualKeyCode: spec.keyCode,
            nativeVirtualKeyCode: spec.keyCode
          }, sessionId);
          actionLog.push({ idx, type, key: spec.code, durationMs: dur });
        } else if (type === "screenshot") {
          const label = String(act.label || `frame_${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, "_");
          const shot = await cdp.send("Page.captureScreenshot", { format: "png" }, sessionId);
          let saved = null;
          if (outDir) {
            fs.mkdirSync(outDir, { recursive: true });
            saved = path.join(outDir, `${label}.png`);
            fs.writeFileSync(saved, Buffer.from(shot.data, "base64"));
          }
          screenshots.push({ label, path: saved, bytes: Buffer.byteLength(shot.data, "base64") });
          actionLog.push({ idx, type, label, path: saved });
        }
      }

      const finalTelemetry = await sampleFpsAndCanvas(cdp, sessionId, 900);
      const ok = Boolean(finalTelemetry.hasCanvas && consoleErrors.length === 0 && pageErrors.length === 0 && (!finalTelemetry.sceneAudit || finalTelemetry.sceneAudit.ok));

      return {
        ok,
        targetUrl,
        initialState,
        finalState: finalTelemetry.gameState,
        sceneAudit: finalTelemetry.sceneAudit,
        avgFps: finalTelemetry.avgFps,
        p95FrameMs: finalTelemetry.p95FrameMs,
        actionsExecuted: actionLog,
        screenshots,
        consoleErrors,
        pageErrors
      };
    });
  } finally {
    if (staticSrv) await staticSrv.close();
  }
}

