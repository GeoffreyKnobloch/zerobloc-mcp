// ============================================================================
// ZeroBloc MCP by NEANT TV — `.neant` Unit-Checked Game Rules Compiler (v1.0)
//   A 1-page declarative language built for BOTH learning developers and AI
//   coding agents:
//     * Every number MUST carry an explicit physical unit (`m`, `cm`, `ms`,
//       `s`, `f`, `hp`, `m/s`, `m/s2`, `deg`, `%`, `x`, `hz`, `pts`, `count`).
//     * The compiler checks units, catches typos, proves game-balance safety
//       invariants in < 10 ms, and emits clean TypeScript or ESM JavaScript!
// ============================================================================
import { performance } from "node:perf_hooks";

export const PHYSICAL_UNITS = Object.freeze({
  m: { dim: "length", toBase: 1, baseUnit: "m" },
  cm: { dim: "length", toBase: 0.01, baseUnit: "m" },
  ms: { dim: "time", toBase: 0.001, baseUnit: "s" },
  s: { dim: "time", toBase: 1, baseUnit: "s" },
  f: { dim: "frames", toBase: 1 / 60, baseUnit: "s" },
  hp: { dim: "health", toBase: 1, baseUnit: "hp" },
  "m/s": { dim: "speed", toBase: 1, baseUnit: "m/s" },
  "m/s2": { dim: "accel", toBase: 1, baseUnit: "m/s2" },
  deg: { dim: "angle", toBase: Math.PI / 180, baseUnit: "rad" },
  "%": { dim: "ratio", toBase: 0.01, baseUnit: "ratio" },
  x: { dim: "multiplier", toBase: 1, baseUnit: "x" },
  hz: { dim: "frequency", toBase: 1, baseUnit: "hz" },
  pts: { dim: "score", toBase: 1, baseUnit: "pts" },
  count: { dim: "count", toBase: 1, baseUnit: "count" }
});

const KNOWN_UNITS_LIST = Object.keys(PHYSICAL_UNITS).sort((a, b) => b.length - a.length);

// Canonical dimension expectations for standard game-rule field names
const FIELD_DIMENSIONS = Object.freeze({
  gravity: "accel",
  tick_rate: "frequency",
  move_speed: "speed",
  dash_speed: "speed",
  jump_velocity: "speed",
  pushback: "speed",
  arena_radius: "length",
  reach: "length",
  hitbox_radius: "length",
  camera_distance: "length",
  camera_height: "length",
  dash_cooldown: "time",
  coyote_time: "time",
  input_buffer: "time",
  hitstop: "frames_or_time",
  startup: "frames_or_time",
  active: "frames_or_time",
  recovery: "frames_or_time",
  hitstun: "frames_or_time",
  blockstun: "frames_or_time",
  max_hp: "health",
  damage: "health",
  chip_damage: "health",
  heal: "health",
  guard_mitigation: "ratio",
  combo_bonus: "multiplier",
  fov: "angle",
  score_per_goal: "score",
  max_entities: "count"
});

function parseScalar(rawToken, lineNo, fileName) {
  const token = rawToken.trim();
  if (!token) {
    return { ok: false, error: `${fileName}:${lineNo}: empty value` };
  }
  if ((token.startsWith('"') && token.endsWith('"')) || (token.startsWith("'") && token.endsWith("'"))) {
    return { ok: true, kind: "string", value: token.slice(1, -1), raw: token };
  }
  if (token === "true" || token === "false") {
    return { ok: true, kind: "boolean", value: token === "true", raw: token };
  }
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(token)) {
    return { ok: true, kind: "color", value: token.toLowerCase(), raw: token };
  }
  // Check number + unit
  const numMatch = /^(-?\d+(?:\.\d+)?)\s*([a-zA-Z0-9/%]+)?$/.exec(token);
  if (numMatch) {
    const num = Number(numMatch[1]);
    const unit = numMatch[2] || "";
    if (!unit) {
      return {
        ok: false,
        error: `${fileName}:${lineNo}: bare number "${token}" is forbidden in .neant — attach an explicit physical unit (${KNOWN_UNITS_LIST.join(", ")})`
      };
    }
    const spec = PHYSICAL_UNITS[unit];
    if (!spec) {
      return {
        ok: false,
        error: `${fileName}:${lineNo}: unknown unit "${unit}" in "${token}". Supported units: ${KNOWN_UNITS_LIST.join(", ")}`
      };
    }
    return {
      ok: true,
      kind: "quantity",
      value: num,
      unit,
      dim: spec.dim,
      baseValue: Number((num * spec.toBase).toFixed(6)),
      baseUnit: spec.baseUnit,
      raw: token
    };
  }
  // Identifier / enum value
  if (/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(token)) {
    return { ok: true, kind: "ident", value: token, raw: token };
  }
  return { ok: false, error: `${fileName}:${lineNo}: cannot parse value "${token}"` };
}

export function parseNeantRules(source, fileName = "rules.neant") {
  const lines = String(source || "").replace(/\r\n/g, "\n").split("\n");
  const errors = [];
  const sections = [];
  let current = null;

  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1;
    const rawLine = lines[i];
    const noComment = rawLine.replace(/#(?![0-9a-fA-F]{3}\b|[0-9a-fA-F]{6}\b).*$/, "");
    if (!noComment.trim()) continue;

    const indent = noComment.length - noComment.trimStart().length;
    const trimmed = noComment.trim();

    if (indent === 0) {
      const headerMatch = /^([a-z_][a-z0-9_]*)(?:\s+([a-zA-Z0-9_-]+))?\s*:$/.exec(trimmed);
      if (!headerMatch) {
        errors.push(`${fileName}:${lineNo}: invalid top-level block "${trimmed}". Expected "<block> [id]:"`);
        current = null;
        continue;
      }
      current = {
        kind: headerMatch[1],
        id: headerMatch[2] || null,
        line: lineNo,
        entries: {}
      };
      sections.push(current);
      continue;
    }

    if (!current) {
      errors.push(`${fileName}:${lineNo}: indented property outside any top-level block`);
      continue;
    }

    if (current.kind === "invariants") {
      const invName = trimmed.replace(/^-\s*/, "").trim();
      if (!/^[a-z_][a-z0-9_]*$/.test(invName)) {
        errors.push(`${fileName}:${lineNo}: invalid invariant name "${invName}"`);
      } else {
        if (!Array.isArray(current.entries._list)) current.entries._list = [];
        current.entries._list.push({ name: invName, line: lineNo });
      }
      continue;
    }

    const kvMatch = /^([a-z_][a-z0-9_]*)\s*:\s*(.+)$/.exec(trimmed);
    if (!kvMatch) {
      errors.push(`${fileName}:${lineNo}: expected "key: value", got "${trimmed}"`);
      continue;
    }
    const [, key, valStr] = kvMatch;
    const parsed = parseScalar(valStr, lineNo, fileName);
    if (!parsed.ok) {
      errors.push(parsed.error);
      continue;
    }
    current.entries[key] = { ...parsed, line: lineNo };
  }

  return {
    ok: errors.length === 0,
    errors,
    lineCount: lines.length,
    sections
  };
}

function checkDimension(expected, actualDim) {
  if (expected === "frames_or_time") return actualDim === "frames" || actualDim === "time";
  return expected === actualDim;
}

export function validateAndProveNeantRules(ast, fileName = "rules.neant") {
  const errors = [];
  const proofs = [];
  const data = {
    game: null,
    physics: {},
    camera: {},
    player: {},
    actions: {},
    entities: {},
    invariants: []
  };

  for (const sec of ast.sections) {
    if (sec.kind === "invariants") {
      for (const item of sec.entries._list || []) {
        data.invariants.push(item.name);
      }
      continue;
    }

    // Check field physical dimensions
    const plain = {};
    for (const [k, v] of Object.entries(sec.entries)) {
      const expectedDim = FIELD_DIMENSIONS[k];
      if (expectedDim && v.kind === "quantity" && !checkDimension(expectedDim, v.dim)) {
        errors.push(
          `${fileName}:${v.line}: unit mismatch on "${k}" — got "${v.raw}" (${v.dim}), expected ${expectedDim}`
        );
      }
      plain[k] = v.kind === "quantity"
        ? { value: v.value, unit: v.unit, base: v.baseValue, baseUnit: v.baseUnit }
        : v.value;
    }

    if (sec.kind === "game") {
      data.game = { id: sec.id || "game", ...plain };
    } else if (sec.kind === "physics") {
      Object.assign(data.physics, plain);
    } else if (sec.kind === "camera") {
      Object.assign(data.camera, plain);
    } else if (sec.kind === "player") {
      Object.assign(data.player, plain);
    } else if (sec.kind === "action") {
      if (!sec.id) errors.push(`${fileName}:${sec.line}: action block requires an id (e.g. "action light_strike:")`);
      else data.actions[sec.id] = plain;
    } else {
      const bucket = data.entities[sec.kind] || {};
      bucket[sec.id || "default"] = plain;
      data.entities[sec.kind] = bucket;
    }
  }

  if (!data.game) {
    errors.push(`${fileName}: missing required "game <id>:" block`);
  }

  // Run built-in & declared executable proofs
  const requested = new Set(data.invariants);

  if (requested.has("positive_speeds") || Object.keys(data.player).length > 0) {
    const move = data.player.move_speed?.base ?? 1;
    const dash = data.player.dash_speed?.base ?? move;
    if (move <= 0 || dash < move) {
      errors.push(`Invariant failed (positive_speeds): move_speed (${move} m/s) must be > 0 and dash_speed (${dash} m/s) >= move_speed`);
    } else {
      proofs.push({ name: "positive_speeds", summary: `move=${move} m/s <= dash=${dash} m/s` });
    }
  }

  if (requested.has("fixed_step_safe") || data.physics.tick_rate) {
    const hz = data.physics.tick_rate?.base ?? 60;
    if (hz < 30 || hz > 240) {
      errors.push(`Invariant failed (fixed_step_safe): tick_rate (${hz} hz) must be between 30 hz and 240 hz`);
    } else {
      proofs.push({ name: "fixed_step_safe", summary: `tick_rate=${hz} hz (dt=${(1000 / hz).toFixed(2)} ms)` });
    }
  }

  if (requested.has("actions_have_recovery") || Object.keys(data.actions).length > 0) {
    let checked = 0;
    for (const [name, act] of Object.entries(data.actions)) {
      checked++;
      const startup = act.startup?.base ?? 0;
      const active = act.active?.base ?? 0;
      const recovery = act.recovery?.base ?? 0;
      const damage = act.damage?.base ?? 0;
      if (startup <= 0 || active <= 0 || recovery <= 0) {
        errors.push(`Invariant failed (actions_have_recovery): action "${name}" must have positive startup, active, and recovery`);
      }
      if (damage < 0) {
        errors.push(`Invariant failed (non_negative_damage): action "${name}" has negative damage (${damage} hp)`);
      }
      if (act.chip_damage && act.damage && act.chip_damage.base >= act.damage.base) {
        errors.push(`Invariant failed (chip_less_than_damage): action "${name}" chip_damage must be < damage`);
      }
    }
    if (checked > 0 && errors.length === 0) {
      proofs.push({ name: "actions_have_recovery", summary: `${checked} action(s) verified with positive frame windows & safe damage` });
    }
  }

  if (requested.has("hp_positive") || data.player.max_hp) {
    const maxHp = data.player.max_hp?.base ?? 100;
    if (maxHp <= 0) {
      errors.push(`Invariant failed (hp_positive): player.max_hp (${maxHp} hp) must be > 0`);
    } else {
      proofs.push({ name: "hp_positive", summary: `max_hp=${maxHp} hp` });
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    proofs,
    blueprint: data
  };
}

export function emitCompiledModule(blueprint, { format = "js", fileName = "rules.neant", proofs = [] } = {}) {
  const header = [
    `// AUTO-GENERATED by ZeroBloc .neant Rules Compiler from ${fileName}`,
    `// Verified invariants (${proofs.length}): ${proofs.map((p) => p.name).join(", ") || "none"}`,
    ""
  ].join("\n");

  const json = JSON.stringify(blueprint, null, 2);
  if (format === "ts") {
    return `${header}export const GAME_RULES = Object.freeze(${json} as const);\nexport type GameRules = typeof GAME_RULES;\n`;
  }
  return `${header}export const GAME_RULES = Object.freeze(${json});\n`;
}

export function compileNeantRules(source, { fileName = "rules.neant", format = "js" } = {}) {
  const t0 = performance.now();
  const parsed = parseNeantRules(source, fileName);
  if (!parsed.ok) {
    return {
      ok: false,
      elapsedMs: Number((performance.now() - t0).toFixed(2)),
      errors: parsed.errors,
      proofs: [],
      blueprint: null,
      code: ""
    };
  }
  const checked = validateAndProveNeantRules(parsed, fileName);
  if (!checked.ok) {
    return {
      ok: false,
      elapsedMs: Number((performance.now() - t0).toFixed(2)),
      errors: checked.errors,
      proofs: checked.proofs,
      blueprint: null,
      code: ""
    };
  }
  const code = emitCompiledModule(checked.blueprint, { format, fileName, proofs: checked.proofs });
  return {
    ok: true,
    elapsedMs: Number((performance.now() - t0).toFixed(2)),
    errors: [],
    proofs: checked.proofs,
    blueprint: checked.blueprint,
    code
  };
}

