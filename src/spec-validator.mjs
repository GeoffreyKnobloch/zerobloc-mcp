// ============================================================================
// ZeroBloc MCP by NEANT TV — Zero-Bloc Game Spec Validator
//   Enforces clear architecture, calibrated art direction, real PBR/asset
//   plans, and zero graybox/placeholder slop BEFORE code generation.
// ============================================================================
import { VALID_UNIVERSE_IDS } from "./universes.mjs";

export const VALID_TEMPLATES = Object.freeze([
  "arena_action",
  "cozy_sandbox",
  "duel_combat",
  "platformer_3d",
  "topdown_roguelite",
  "arcade_2d"
]);

export const VALID_GENRES = Object.freeze([
  "arena_action",
  "cozy_sandbox",
  "duel_combat",
  "arcade_2d",
  "action_rpg",
  "racing",
  "platformer",
  "roguelite",
  "puzzle_3d",
  "fps",
  "strategy",
  "sandbox"
]);

const PLACEHOLDER_PATTERN = /\b(placeholder|graybox|greybox|temp\s*cube|raw\s*bloc|untextured\s*box|dummy\s*cube|wireframe\s*only)\b/i;

export function validateGameSpec(spec) {
  const errors = [];
  const warnings = [];

  if (!spec || typeof spec !== "object" || Array.isArray(spec)) {
    return { ok: false, score: 0, errors: ["Spec must be a JSON object."], warnings };
  }

  const id = String(spec.id || "").trim();
  if (!/^[a-z0-9][a-z0-9_-]{1,47}$/.test(id)) {
    errors.push("spec.id must be 2..48 lowercase slug characters (a-z, 0-9, -, _).");
  }

  const title = String(spec.title || "").trim();
  if (title.length < 2) {
    errors.push("spec.title is required (at least 2 characters).");
  }

  const universe = String(spec.artDirection?.universe || "").trim();
  if (!VALID_UNIVERSE_IDS.includes(universe)) {
    errors.push(`spec.artDirection.universe "${universe}" is invalid. Valid presets: ${VALID_UNIVERSE_IDS.join(", ")}.`);
  }

  const pillars = spec.artDirection?.visualPillars;
  if (!Array.isArray(pillars) || pillars.length < 2 || pillars.some((p) => String(p || "").trim().length < 8)) {
    errors.push("spec.artDirection.visualPillars requires at least 2 concrete visual craft pillars.");
  }

  const loopSummary = String(spec.coreLoop?.summary || "").trim();
  if (loopSummary.length < 15) {
    errors.push("spec.coreLoop.summary must clearly explain what the player does every 10 seconds (>= 15 chars).");
  }

  const controls = spec.coreLoop?.controls;
  if (!Array.isArray(controls) || controls.length < 2) {
    errors.push("spec.coreLoop.controls requires at least 2 explicit player inputs.");
  }

  const pbrScans = Array.isArray(spec.assets?.pbrScans) ? spec.assets.pbrScans : [];
  const models = Array.isArray(spec.assets?.models) ? spec.assets.models : [];
  const sculptedParts = Array.isArray(spec.assets?.sculptedAssemblies) ? spec.assets.sculptedAssemblies : [];
  if (pbrScans.length + models.length + sculptedParts.length === 0) {
    errors.push("Zero-Bloc Law: spec.assets must declare at least 1 CC0 PBR scan, GLB model, or sculpted assembly.");
  }

  if (pbrScans.length === 0) {
    warnings.push("No CC0 Poly Haven PBR scans declared yet — run `zerobloc pbr search` to add real-world surfaces.");
  }

  const positiveText = JSON.stringify({
    title,
    tagline: spec.tagline,
    mood: spec.artDirection?.mood,
    visualPillars: pillars,
    coreLoop: spec.coreLoop,
    assets: spec.assets
  });

  if (PLACEHOLDER_PATTERN.test(positiveText)) {
    errors.push("Zero-Bloc Law: graybox / placeholder / raw cube plans are rejected. Describe real PBR surfaces and sculpted geometry.");
  }

  const tickHz = Number(spec.simulation?.tickHz ?? 60);
  if (!Number.isFinite(tickHz) || tickHz < 30 || tickHz > 240) {
    errors.push("spec.simulation.tickHz must be a fixed timestep between 30 and 240 Hz (60 or 120 recommended).");
  }

  if (!spec.rulesFile) {
    warnings.push("Consider adding a unit-checked `src/game/rules.neant` file so AI edits never mix ms/s or m/cm.");
  }

  const penalty = errors.length * 25 + warnings.length * 5;
  const score = Math.max(0, Math.min(100, 100 - penalty));

  return {
    ok: errors.length === 0,
    score,
    errors,
    warnings
  };
}

