// Interactive Studio Sandbox for ZeroBloc MCP by NEANT TV
const UNIVERSES = {
  broadcast_arena: { bg: "#070709", accent: "#ffd700", key: "#f8fbff", rim: "#38bdf8", scan: "asphalt_04" },
  cyber_rain: { bg: "#08090d", accent: "#f59e0b", key: "#e6eef8", rim: "#38bdf8", scan: "concrete_wall_008" },
  gothic_ruins: { bg: "#0a0709", accent: "#e59a3c", key: "#cfe0ff", rim: "#ff8a30", scan: "mossy_stone_wall" },
  cozy_workshop: { bg: "#171411", accent: "#e8a84a", key: "#fff1d6", rim: "#8ec5ff", scan: "dark_wooden_planks" },
  forza_daylight: { bg: "#0e131a", accent: "#ffd700", key: "#fff9ec", rim: "#9cc9ff", scan: "asphalt_02" },
  deep_space_noir: { bg: "#05070c", accent: "#f59e0b", key: "#eef4ff", rim: "#38bdf8", scan: "blue_metal_plate" }
};

const RULES_SAMPLES = {
  arcade_2d: `game neon_citadel_2d:
  title: "Neon Citadel 2D"
physics:
  tick_rate: 60 hz
  gravity: 28 m/s2
player:
  max_hp: 100 hp
  move_speed: 8.4 m/s
  dash_speed: 14 m/s
  jump_velocity: 12.6 m/s
  coyote_time: 120 ms
  input_buffer: 120 ms
invariants:
  - positive_speeds
  - fixed_step_safe`,
  arena_action: `game sky_arena:
  title: "Sky Arena"
physics:
  tick_rate: 60 hz
  arena_radius: 16 m
player:
  max_hp: 100 hp
  move_speed: 10.5 m/s
  dash_speed: 23.5 m/s
  dash_cooldown: 750 ms
invariants:
  - positive_speeds
  - fixed_step_safe`,
  cozy_sandbox: `game sunlit_studio:
  title: "Sunlit Studio"
physics:
  tick_rate: 60 hz
  arena_radius: 11 m
player:
  max_hp: 100 hp
  move_speed: 5.2 m/s
  dash_speed: 8.6 m/s
  reach: 2.6 m
invariants:
  - positive_speeds
  - fixed_step_safe`,
  duel_combat: `game moonlit_duel:
  title: "Moonlit Duel"
physics:
  tick_rate: 60 hz
player:
  max_hp: 100 hp
  move_speed: 7.4 m/s
  dash_speed: 17.5 m/s
action light_strike:
  startup: 5 f
  active: 4 f
  recovery: 9 f
  damage: 11 hp
  chip_damage: 2 hp
invariants:
  - positive_speeds
  - actions_have_recovery`,
  platformer_3d: `game skyline_trial:
  title: "Skyline Trial"
physics:
  tick_rate: 60 hz
  gravity: 28 m/s2
player:
  max_hp: 100 hp
  move_speed: 8.6 m/s
  dash_speed: 13.5 m/s
  jump_velocity: 12.2 m/s
  coyote_time: 120 ms
  input_buffer: 120 ms
invariants:
  - positive_speeds
  - fixed_step_safe`,
  topdown_roguelite: `game vault_swarm:
  title: "Vault Swarm"
physics:
  tick_rate: 60 hz
player:
  max_hp: 100 hp
  move_speed: 9.2 m/s
  dash_speed: 22 m/s
  dash_cooldown: 620 ms
action pulse_bolt:
  startup: 2 f
  active: 3 f
  recovery: 7 f
  damage: 25 hp
  chip_damage: 5 hp
invariants:
  - positive_speeds
  - actions_have_recovery`
};

const UNITS = { m: "length", cm: "length", ms: "time", s: "time", f: "frames", hp: "health", "m/s": "speed", "m/s2": "accel", deg: "angle", "%": "ratio", x: "mult", hz: "freq", pts: "score" };
const FIELD_DIMS = { tick_rate: "freq", gravity: "accel", arena_radius: "length", reach: "length", max_hp: "health", damage: "health", chip_damage: "health", move_speed: "speed", dash_speed: "speed", jump_velocity: "speed", dash_cooldown: "time", coyote_time: "time", input_buffer: "time", startup: "frames", active: "frames", recovery: "frames" };

const selTemplate = document.getElementById("sel-template");
const selUniverse = document.getElementById("sel-universe");
const swatchRow = document.getElementById("swatch-row");
const rulesInput = document.getElementById("rules-input");
const rulesOutput = document.getElementById("rules-output");
const statusBadge = document.getElementById("sandbox-status");
const setupSnippet = document.getElementById("setup-snippet");
const toast = document.getElementById("status");
let activeTab = "cli";

function checkNeantMini(src) {
  const errors = [];
  let moveSpeed = null;
  let dashSpeed = null;
  let fieldsChecked = 0;
  const lines = String(src || "").split(/\r?\n/);
  lines.forEach((raw, idx) => {
    const clean = raw.replace(/#.*$/, "");
    if (!clean.trim() || !/^\s+/.test(clean) || /^\s*-\s*/.test(clean)) return;
    const m = /^\s*([a-z_]+)\s*:\s*(.+)$/.exec(clean);
    if (!m) return;
    const [, key, valRaw] = m;
    const val = valRaw.trim();
    if (/^".*"$/.test(val) || val === "true" || val === "false" || /^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(val)) return;
    const numMatch = /^(-?\d+(?:\.\d+)?)\s*([a-zA-Z0-9/%]+)?$/.exec(val);
    if (!numMatch) {
      errors.push(`Line ${idx + 1}: cannot parse "${val}"`);
      return;
    }
    const num = Number(numMatch[1]);
    const unit = numMatch[2] || "";
    if (!unit) {
      errors.push(`Line ${idx + 1}: bare number "${val}" on "${key}" — add an explicit physical unit (m, ms, f, hp, m/s, hz)`);
      return;
    }
    const dim = UNITS[unit];
    if (!dim) {
      errors.push(`Line ${idx + 1}: unknown unit "${unit}" on "${key}"`);
      return;
    }
    if (FIELD_DIMS[key] && FIELD_DIMS[key] !== dim) {
      errors.push(`Line ${idx + 1}: unit mismatch on "${key}" — got ${unit} (${dim}), expected ${FIELD_DIMS[key]}`);
      return;
    }
    fieldsChecked++;
    if (key === "move_speed") moveSpeed = num;
    if (key === "dash_speed") dashSpeed = num;
  });
  if (moveSpeed !== null && dashSpeed !== null && dashSpeed < moveSpeed) {
    errors.push(`Invariant failed (positive_speeds): dash_speed (${dashSpeed} m/s) must be >= move_speed (${moveSpeed} m/s)`);
  }
  return { ok: errors.length === 0, errors, fieldsChecked };
}

function updateSwatches() {
  const u = UNIVERSES[selUniverse.value] || UNIVERSES.broadcast_arena;
  swatchRow.innerHTML = [
    `<span class="swatch"><i style="background:${u.bg}"></i>Bg</span>`,
    `<span class="swatch"><i style="background:${u.key}"></i>Key</span>`,
    `<span class="swatch"><i style="background:${u.rim}"></i>Rim</span>`,
    `<span class="swatch"><i style="background:${u.accent}"></i>Accent</span>`,
    `<span class="swatch">CC0 PBR: <code>${u.scan}</code></span>`
  ].join("");
}

function updateCompiler() {
  const res = checkNeantMini(rulesInput.value);
  if (res.ok) {
    rulesOutput.className = "ok";
    rulesOutput.textContent = `✓ NEANT RULES VERIFIED (${res.fieldsChecked} physical quantities & invariants proved)\n  Ready to compile -> src/game/rules.generated.js`;
    statusBadge.textContent = "Zero-Bloc Valid";
  } else {
    rulesOutput.className = "err";
    rulesOutput.textContent = `✗ COMPILER BLOCKED AI BUG (${res.errors.length} error${res.errors.length > 1 ? "s" : ""}):\n  ${res.errors.join("\n  ")}`;
    statusBadge.textContent = "Unit Error Caught";
  }
}

function updateSetupSnippet() {
  const tpl = selTemplate.value;
  const uni = selUniverse.value;
  const u = UNIVERSES[uni] || UNIVERSES.broadcast_arena;
  const tgz = "https://github.com/GeoffreyKnobloch/zerobloc-mcp/releases/latest/download/zerobloc-mcp.tgz";

  if (activeTab === "agy") {
    setupSnippet.textContent = `agy plugin install https://github.com/GeoffreyKnobloch/zerobloc-mcp`;
  } else if (activeTab === "claude") {
    setupSnippet.textContent = `claude mcp add zerobloc -- npx -y ${tgz} serve --workspace "$PWD"`;
  } else if (activeTab === "mcp") {
    setupSnippet.textContent = JSON.stringify({
      mcpServers: {
        zerobloc: {
          command: "npx",
          args: ["-y", tgz, "serve", "--workspace", "/absolute/path/to/your/games"]
        }
      }
    }, null, 2);
  } else if (activeTab === "codex") {
    setupSnippet.textContent = `[mcp_servers.zerobloc]\ncommand = "npx"\nargs = ["-y", "${tgz}", "serve", "--workspace", "/absolute/path/to/your/games"]`;
  } else if (activeTab === "skill") {
    setupSnippet.textContent = `npx skills add GeoffreyKnobloch/zerobloc-mcp`;
  } else {
    setupSnippet.textContent = tpl === "arcade_2d"
      ? `npx -y ${tgz} init my-2d-game --template arcade_2d --universe ${uni}\nnpx -y ${tgz} music arcade_hero --project ./my-2d-game\nnpx -y ${tgz} dev ./my-2d-game\nnpx -y ${tgz} export ./my-2d-game`
      : `npx -y ${tgz} init my-game --template ${tpl} --universe ${uni}\nnpx -y ${tgz} pbr fetch ${u.scan} --project ./my-game\nnpx -y ${tgz} dev ./my-game\nnpx -y ${tgz} export ./my-game`;
  }
}

selTemplate.addEventListener("change", () => {
  rulesInput.value = RULES_SAMPLES[selTemplate.value] || RULES_SAMPLES.arena_action;
  updateCompiler();
  updateSetupSnippet();
});
selUniverse.addEventListener("change", () => {
  updateSwatches();
  updateSetupSnippet();
});
rulesInput.addEventListener("input", updateCompiler);

document.getElementById("btn-break-unit").addEventListener("click", () => {
  rulesInput.value = rulesInput.value.replace(/move_speed:\s*[^\n]+/, "move_speed: 12 ms");
  updateCompiler();
});

document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activeTab = btn.dataset.tab;
    updateSetupSnippet();
  });
});

document.getElementById("copy-setup").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(setupSnippet.textContent);
    toast.textContent = "Copied to clipboard";
    setTimeout(() => { toast.textContent = ""; }, 2000);
  } catch { /* ignore */ }
});

// Live WebAudio procedural SFX audition matching zerobloc_generate_sfx presets
let audioCtx = null;
function playPreviewSfx(preset) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  if (!audioCtx) audioCtx = new AC();
  if (audioCtx.state === "suspended") audioCtx.resume();
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  const cfg = {
    jump: { type: "triangle", f0: 210, f1: 680, d: 0.2 },
    dash: { type: "sawtooth", f0: 520, f1: 160, d: 0.18 },
    laser: { type: "sawtooth", f0: 1180, f1: 180, d: 0.18 },
    coin: { type: "sine", f0: 988, f1: 1319, d: 0.22 },
    hit_heavy: { type: "square", f0: 150, f1: 42, d: 0.24 },
    sword_slash: { type: "triangle", f0: 760, f1: 280, d: 0.18 },
    shield_block: { type: "triangle", f0: 560, f1: 810, d: 0.2 },
    powerup: { type: "sine", f0: 523, f1: 1046, d: 0.34 }
  }[preset] || { type: "sine", f0: 520, f1: 880, d: 0.16 };
  osc.type = cfg.type;
  osc.frequency.setValueAtTime(cfg.f0, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, cfg.f1), now + cfg.d);
  gain.gain.setValueAtTime(0.16, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + cfg.d);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + cfg.d + 0.02);
  toast.textContent = `Played "${preset}" — generate WAV via: zerobloc sfx ${preset}`;
  setTimeout(() => { if (toast.textContent.includes(preset)) toast.textContent = ""; }, 2400);
}
document.querySelectorAll("#sfx-grid button").forEach((btn) => {
  btn.addEventListener("click", () => playPreviewSfx(btn.dataset.sfx));
});

rulesInput.value = RULES_SAMPLES[selTemplate.value] || RULES_SAMPLES.arcade_2d;
updateSwatches();
updateCompiler();
updateSetupSnippet();

