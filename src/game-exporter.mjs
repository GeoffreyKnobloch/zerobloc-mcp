// ============================================================================
// ZeroBloc MCP by NEANT TV — 1-Click Share & itch.io ZIP Game Exporter
//   Audits relative asset paths (catching broken 404s & root-absolute `/...`
//   paths that break on itch.io iframes), strips dev junk, and writes a clean
//   drag-and-drop `.zip` bundle using built-in `node:zlib` (0 dependencies!).
// ============================================================================
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { crc32 } from "./png-codec.mjs";
import { resolveInWorkspace, sanitizeSlug } from "./security.mjs";

const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  ".github",
  ".cursor",
  ".vscode",
  "exports",
  "test",
  "tests",
  "shots",
  "screenshots",
  "__pycache__"
]);

const SKIP_FILES = new Set([
  ".DS_Store",
  "Thumbs.db",
  ".env",
  ".env.local",
  "AGENTS.md",
  "CLAUDE.md"
]);

function dosDateTime(date = new Date()) {
  const year = Math.max(1980, date.getFullYear());
  const dosDate = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  return { dosDate, dosTime };
}

export function buildZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  const { dosDate, dosTime } = dosDateTime();

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, "/"), "utf8");
    const raw = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data);
    const compressed = zlib.deflateRawSync(raw, { level: 6 });
    const useDeflate = compressed.length < raw.length;
    const payload = useDeflate ? compressed : raw;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(raw);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);

    localParts.push(local, nameBuf, payload);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(payload.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);

    centralParts.push(central, nameBuf);
    offset += local.length + nameBuf.length + payload.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

const NESTED_ARCHIVE_RE = /\.(?:zip|tgz|tar|gz|7z|rar|bz2|xz)$/i;
const ITCH_MAX_ZIP_BYTES = 512 * 1024 * 1024; // 512 MiB compressed
const ITCH_MAX_UNPACKED_BYTES = 2 * 1024 * 1024 * 1024; // 2 GiB unpacked

function collectExportFiles(rootDir, rel = "", out = [], skippedArchives = []) {
  const cur = rel ? path.join(rootDir, rel) : rootDir;
  for (const item of fs.readdirSync(cur, { withFileTypes: true })) {
    if (item.isDirectory()) {
      if (SKIP_DIRS.has(item.name) || item.name.startsWith(".")) continue;
      collectExportFiles(rootDir, rel ? `${rel}/${item.name}` : item.name, out, skippedArchives);
    } else if (item.isFile()) {
      const relPath = rel ? `${rel}/${item.name}` : item.name;
      if (NESTED_ARCHIVE_RE.test(item.name)) {
        skippedArchives.push(relPath);
        continue;
      }
      if (SKIP_FILES.has(item.name)) continue;
      out.push({ relPath, absPath: path.join(cur, item.name) });
    }
  }
  return { files: out, skippedArchives };
}

function checkLocalAssetRefs(rootDir, files) {
  const missingRefs = [];
  const absolutePathWarnings = [];
  const relSet = new Set(files.map((f) => f.relPath));

  const refRegex = /(?:src|href)\s*=\s*["']([^"']+)["']|(?:load|fetch|Audio)\(\s*["']([^"']+\.(?:png|jpg|jpeg|webp|svg|glb|gltf|hdr|wav|mp3|ogg|json))["']/gi;

  for (const f of files) {
    if (!/\.(html|js|mjs|css)$/i.test(f.relPath)) continue;
    const text = fs.readFileSync(f.absPath, "utf8");
    const baseDir = path.posix.dirname(f.relPath);
    let m;
    while ((m = refRegex.exec(text)) !== null) {
      const ref = (m[1] || m[2] || "").trim();
      if (!ref || /^(https?:|data:|blob:|mailto:|#|\/\/)/i.test(ref)) continue;
      const cleanRef = ref.split("?")[0].split("#")[0];
      if (cleanRef.startsWith("/")) {
        absolutePathWarnings.push({
          file: f.relPath,
          ref: cleanRef,
          fix: `Change "${cleanRef}" to ".${cleanRef}" so the game works inside itch.io & GitHub Pages subpaths.`
        });
        continue;
      }
      const rootRel = path.posix.normalize(cleanRef).replace(/^\.\//, "");
      const fileRel = path.posix.normalize(baseDir === "." ? cleanRef : path.posix.join(baseDir, cleanRef)).replace(/^\.\//, "");
      const existsRoot = relSet.has(rootRel) || fs.existsSync(path.join(rootDir, rootRel));
      const existsFile = relSet.has(fileRel) || fs.existsSync(path.join(rootDir, fileRel));
      if (!existsRoot && !existsFile) {
        missingRefs.push({ file: f.relPath, ref: cleanRef, expectedPath: rootRel });
      }
    }
  }

  return { missingRefs, absolutePathWarnings };
}

export function exportPlayableGameZip({
  projectDir = ".",
  outputPath = "",
  workspaceRoot = process.cwd()
} = {}) {
  const absProject = resolveInWorkspace(projectDir || ".", workspaceRoot, { mustExist: true, allowRoot: true });
  const indexHtml = path.join(absProject, "index.html");
  if (!fs.existsSync(indexHtml)) {
    return {
      ok: false,
      error: `Missing index.html at root of "${absProject}". HTML5 web/itch.io exports require index.html at the archive root.`
    };
  }

  const { files, skippedArchives } = collectExportFiles(absProject);
  const { missingRefs, absolutePathWarnings } = checkLocalAssetRefs(absProject, files);

  const slug = sanitizeSlug(path.basename(absProject), "my-zerobloc-game");
  const zipDest = outputPath
    ? resolveInWorkspace(outputPath, workspaceRoot, { mustExist: false, allowRoot: false })
    : resolveInWorkspace(path.join(absProject, "exports", `${slug}-itch.zip`), workspaceRoot, { mustExist: false, allowRoot: false });

  let rawBytes = 0;
  const entries = files.map((f) => {
    const data = fs.readFileSync(f.absPath);
    rawBytes += data.length;
    return { name: f.relPath, data };
  });

  const zipBuf = buildZipBuffer(entries);
  fs.mkdirSync(path.dirname(zipDest), { recursive: true });
  fs.writeFileSync(zipDest, zipBuf);

  const sha256 = crypto.createHash("sha256").update(zipBuf).digest("hex");
  const withinZipLimit = zipBuf.length <= ITCH_MAX_ZIP_BYTES;
  const withinUnpackedLimit = rawBytes <= ITCH_MAX_UNPACKED_BYTES;
  const jamPassed = missingRefs.length === 0 && absolutePathWarnings.length === 0 && withinZipLimit && withinUnpackedLimit;

  return {
    ok: missingRefs.length === 0 && withinZipLimit && withinUnpackedLimit,
    zipPath: zipDest,
    fileCount: entries.length,
    rawBytes,
    zipBytes: zipBuf.length,
    sha256,
    missingAssetRefs: missingRefs,
    itchIoPathWarnings: absolutePathWarnings,
    jamCompliance: {
      passed: jamPassed,
      indexHtmlAtRoot: true,
      compressionMethods: "Stored/Deflate",
      nestedArchivesExcluded: skippedArchives,
      zipMiB: Number((zipBuf.length / (1024 * 1024)).toFixed(3)),
      maxZipMiB: 512,
      unpackedMiB: Number((rawBytes / (1024 * 1024)).toFixed(3)),
      maxUnpackedGiB: 2,
      withinSizeLimits: withinZipLimit && withinUnpackedLimit,
      aiDisclosureSnippet: "Helper tools used: ZeroBloc MCP by NEANT TV (MIT open-source procedural PBR texture, 2D sprite, WAV SFX/BGM, level reachability, headless browser QA, and itch.io ZIP packaging utility — https://github.com/GeoffreyKnobloch/zerobloc-mcp)."
    },
    files: entries.map((e) => e.name),
    shareGuide: {
      itchIo: "Go to https://itch.io/game/new -> Kind of project: HTML -> Upload this ZIP -> Check 'This file will be played in the browser' -> Save & view page!",
      cloudflarePages: "Drag-and-drop this ZIP (or project folder) onto https://dash.cloudflare.com -> Workers & Pages -> Create -> Direct Upload.",
      netlifyDrop: "Drag-and-drop this ZIP onto https://app.netlify.com/drop for an instant shareable link."
    }
  };
}
