// ============================================================================
// ZeroBloc MCP by NEANT TV — Canonical Realpath Workspace Jail & Validation
//   Every file read/write is confined inside the configured workspace root.
//   Blocks path traversal (..), UNC/network shares, null bytes, and symlinks
//   pointing outside the workspace.
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { normalizePathForCompare } from "./config.mjs";

export class ZeroBlocSecurityError extends Error {
  constructor(code, message, details = undefined) {
    super(message);
    this.name = "ZeroBlocSecurityError";
    this.code = code;
    this.details = details;
  }
}

export function isPathInsideRoot(candidatePath, rootPath) {
  const normCandidate = normalizePathForCompare(candidatePath);
  const normRoot = normalizePathForCompare(rootPath);
  const rel = path.relative(normRoot, normCandidate);
  if (!rel) return true;
  if (rel.startsWith("..") || path.isAbsolute(rel)) return false;
  return true;
}

export function sanitizeSlug(raw, fallback = "my-game") {
  const cleaned = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return cleaned.length >= 2 ? cleaned : fallback;
}

export function assertSafeSlug(raw, label = "id") {
  const s = String(raw || "").trim();
  if (!/^[a-z0-9][a-z0-9_-]{1,47}$/.test(s)) {
    throw new ZeroBlocSecurityError(
      "INVALID_SLUG",
      `Invalid ${label} "${s}". Use 2..48 lowercase letters, digits, hyphens, or underscores.`
    );
  }
  return s;
}

/**
 * Resolves a path strictly inside `workspaceRoot`.
 * Handles non-existent target paths (for writes/scaffolding) by resolving the
 * deepest existing ancestor via `fs.realpathSync` so symlink escapes fail closed.
 */
export function resolveInWorkspace(rawInput, workspaceRoot, { mustExist = false, allowRoot = true } = {}) {
  const rootAbs = path.resolve(String(workspaceRoot || process.cwd()));
  const canonicalRoot = fs.existsSync(rootAbs) ? fs.realpathSync(rootAbs) : rootAbs;

  const input = String(rawInput ?? "").trim();
  if (input.includes("\0") || /^\\\\|^\/\//.test(input)) {
    throw new ZeroBlocSecurityError("INVALID_PATH", `Network/UNC or malformed path is forbidden: ${input}`);
  }

  const candidate = !input || input === "."
    ? canonicalRoot
    : (path.isAbsolute(input) ? path.resolve(input) : path.resolve(canonicalRoot, input));

  if (!isPathInsideRoot(candidate, canonicalRoot)) {
    throw new ZeroBlocSecurityError(
      "OUTSIDE_WORKSPACE",
      `Access denied: "${candidate}" is outside workspace root "${canonicalRoot}".`
    );
  }

  if (mustExist && !fs.existsSync(candidate)) {
    throw new ZeroBlocSecurityError("NOT_FOUND", `Path not found inside workspace: ${candidate}`);
  }

  // Walk up until an existing directory/file is found, then canonicalize via realpathSync
  let probe = candidate;
  const tailSegments = [];
  while (!fs.existsSync(probe)) {
    const parent = path.dirname(probe);
    if (parent === probe) break;
    tailSegments.unshift(path.basename(probe));
    probe = parent;
  }

  const canonicalBase = fs.existsSync(probe) ? fs.realpathSync(probe) : probe;
  const canonicalTarget = tailSegments.length > 0
    ? path.join(canonicalBase, ...tailSegments)
    : canonicalBase;

  if (!isPathInsideRoot(canonicalTarget, canonicalRoot)) {
    throw new ZeroBlocSecurityError(
      "SYMLINK_ESCAPE",
      `Access denied: resolved target "${canonicalTarget}" escapes workspace root "${canonicalRoot}".`
    );
  }

  if (!allowRoot && normalizePathForCompare(canonicalTarget) === normalizePathForCompare(canonicalRoot)) {
    throw new ZeroBlocSecurityError(
      "ROOT_NOT_ALLOWED",
      `Target path must be a subdirectory or file inside "${canonicalRoot}", not the root itself.`
    );
  }

  return canonicalTarget;
}

export function assertLocalHttpUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || "").trim());
  } catch {
    throw new ZeroBlocSecurityError("INVALID_URL", `Invalid URL: ${rawUrl}`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ZeroBlocSecurityError("UNSUPPORTED_PROTOCOL", `Only http/https URLs are supported, got: ${parsed.protocol}`);
  }
  const host = parsed.hostname.toLowerCase();
  const isLocal = host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1";
  if (!isLocal) {
    throw new ZeroBlocSecurityError(
      "NON_LOCAL_URL",
      `For safety, playtest/audit only targets local dev servers (localhost / 127.0.0.1). Refused: ${parsed.origin}`
    );
  }
  return parsed.toString();
}

