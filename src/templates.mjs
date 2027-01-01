// ============================================================================
// ZeroBloc MCP by NEANT TV — Playable Zero-Bloc 3D & 2D Game Starter Templates
//   Scaffolds clean, readable, educational ES module games in 6 genres:
//     * `arena_action`      — Sculpted hover-striker speed/dash energy arena
//     * `cozy_sandbox`      — Warm sunlit oak workshop exploration & props
//     * `duel_combat`       — Frame-accurate 3D martial duel via rules.neant
//     * `platformer_3d`     — 3D obstacle course w/ coyote time & double jump
//     * `topdown_roguelite` — Top-down vault shooter w/ aim & drone waves
//     * `arcade_2d`         — 100% offline animated pixel-art 2D platformer
//   Every project includes Pause/Restart/Best Score, Mobile Touch Controls,
//   live [F2] Studio Tweak Drawer, Quality Gate, AGENTS.md & .cursor/rules!
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { ART_UNIVERSES, getUniversePreset } from "./universes.mjs";
import { compileNeantRules } from "./rules-compiler.mjs";
import { assertSafeSlug, resolveInWorkspace, sanitizeSlug } from "./security.mjs";
import { VALID_TEMPLATES } from "./spec-validator.mjs";
import {
  buildArcade2DIndexHtml,
  buildArcade2DMainJs,
  buildArcade2DRulesNeant,
  writeArcade2DAssets
} from "./template-2d.mjs";

const TEMPLATE_DEFAULTS = Object.freeze({
  arena_action: {
    universe: "broadcast_arena",
    tagline: "High-speed sculpted hover-striker arena with spring camera, dash impulses & combo beacons.",
    summary: "Pilot a sculpted hover-striker across an illuminated obsidian arena, chain boost dashes through energy beacons before the combo timer decays, and tune handling live with F2.",
    controls: ["WASD / Arrows: Move", "Space: Boost Dash", "Mouse Drag / Q-E: Orbit Camera", "F2: Studio Tweak Drawer"]
  },
  cozy_sandbox: {
    universe: "cozy_workshop",
    tagline: "Warm sunlit oak studio sanctuary with interactive sculpted props and atmospheric lighting.",
    summary: "Explore a handcrafted sunlit timber workshop, interact with studio artifacts to light resonance crystals, and customize daylight warmth and camera feel live with F2.",
    controls: ["WASD / Arrows: Walk", "E / Space: Interact with Relic", "Q / R: Rotate Camera", "F2: Studio Tweak Drawer"]
  },
  duel_combat: {
    universe: "gothic_ruins",
    tagline: "Frame-accurate 3D martial duel in moonlit stone ruins powered by unit-checked rules.neant.",
    summary: "Face a reactive sparring construct inside a moonlit basalt ring using Light Strike, Heavy Strike, Dash, and Guard with real hitstop freeze-frames compiled from rules.neant.",
    controls: ["WASD: Footwork", "J: Light Strike", "K: Heavy Strike", "L / Space: Dash", "Shift: Guard", "F2: Studio Tweak Drawer"]
  },
  platformer_3d: {
    universe: "forza_daylight",
    tagline: "Sculpted 3D floating-island obstacle course with coyote time, jump buffering & double jump.",
    summary: "Leap across elevated sculpted basalt platforms and moving bridges with forgiving coyote time, jump buffering, and double jumps to reach glowing summit beacons.",
    controls: ["WASD / Arrows: Move", "Space: Jump / Double Jump", "Shift: Sprint", "F2: Studio Tweak Drawer"]
  },
  topdown_roguelite: {
    universe: "cyber_rain",
    tagline: "Top-down sculpted vault shooter with cursor aiming, dodge-dash i-frames, wave drones & hitstop.",
    summary: "Aim toward your cursor to fire energy bolts, dodge-dash through incoming sentinel drones with invulnerability frames, and clear escalating arena waves.",
    controls: ["WASD / Arrows: Move", "Mouse / J: Aim & Fire", "Space: Dodge Dash", "Esc: Pause", "R: Restart", "F2: Studio Tweak Drawer"]
  },
  arcade_2d: {
    universe: "cyber_rain",
    tagline: "100% offline animated pixel-art 2D platformer with coyote time, sprite sheets, WAV SFX & verified level.",
    summary: "Run, double-jump, stomp patrolling slimes, and collect spinning gold coins across a reachability-proven 2D platforming stage to reach the summit crystal.",
    controls: ["A/D or Arrows: Move", "Space / W: Jump & Double Jump", "Esc: Pause", "R: Restart", "F2: Studio Tweak Drawer"]
  }
});

function buildRulesNeant({ id, title, template }) {
  if (template === "arcade_2d") {
    return buildArcade2DRulesNeant({ id, title });
  }

  if (template === "duel_combat") {
    return `# ${title} — Declarative Unit-Checked Game Rules (.neant)
# Edit any number with its physical unit, then run: zerobloc rules src/game/rules.neant src/game/rules.generated.js

game ${id}:
  title: "${title}"
  mode: duel_combat

physics:
  tick_rate: 60 hz
  gravity: 24 m/s2
  arena_radius: 13.5 m

camera:
  camera_distance: 11.5 m
  camera_height: 5.2 m
  fov: 48 deg

player:
  max_hp: 100 hp
  move_speed: 7.4 m/s
  dash_speed: 17.5 m/s
  dash_cooldown: 650 ms
  guard_mitigation: 78 %

action light_strike:
  startup: 5 f
  active: 4 f
  recovery: 9 f
  hitstop: 4 f
  damage: 11 hp
  chip_damage: 2 hp
  reach: 2.8 m
  pushback: 4.5 m/s

action heavy_strike:
  startup: 12 f
  active: 5 f
  recovery: 16 f
  hitstop: 9 f
  damage: 24 hp
  chip_damage: 5 hp
  reach: 3.4 m
  pushback: 9.2 m/s

invariants:
  - positive_speeds
  - fixed_step_safe
  - actions_have_recovery
  - hp_positive
`;
  }

  if (template === "cozy_sandbox") {
    return `# ${title} — Declarative Unit-Checked Game Rules (.neant)
# Edit any number with its physical unit, then run: zerobloc rules src/game/rules.neant src/game/rules.generated.js

game ${id}:
  title: "${title}"
  mode: cozy_sandbox

physics:
  tick_rate: 60 hz
  gravity: 18 m/s2
  arena_radius: 11 m

camera:
  camera_distance: 9.5 m
  camera_height: 5.6 m
  fov: 46 deg

player:
  max_hp: 100 hp
  move_speed: 5.2 m/s
  dash_speed: 8.6 m/s
  dash_cooldown: 450 ms
  reach: 2.6 m
  score_per_goal: 100 pts

invariants:
  - positive_speeds
  - fixed_step_safe
  - hp_positive
`;
  }

  if (template === "platformer_3d") {
    return `# ${title} — Declarative Unit-Checked Game Rules (.neant)
# Edit any number with its physical unit, then run: zerobloc rules src/game/rules.neant src/game/rules.generated.js

game ${id}:
  title: "${title}"
  mode: platformer_3d

physics:
  tick_rate: 60 hz
  gravity: 28 m/s2
  arena_radius: 22 m

camera:
  camera_distance: 10.5 m
  camera_height: 5.8 m
  fov: 52 deg

player:
  max_hp: 100 hp
  move_speed: 8.6 m/s
  dash_speed: 13.5 m/s
  jump_velocity: 12.2 m/s
  coyote_time: 120 ms
  input_buffer: 120 ms
  score_per_goal: 250 pts

invariants:
  - positive_speeds
  - fixed_step_safe
  - hp_positive
`;
  }

  if (template === "topdown_roguelite") {
    return `# ${title} — Declarative Unit-Checked Game Rules (.neant)
# Edit any number with its physical unit, then run: zerobloc rules src/game/rules.neant src/game/rules.generated.js

game ${id}:
  title: "${title}"
  mode: topdown_roguelite

physics:
  tick_rate: 60 hz
  gravity: 22 m/s2
  arena_radius: 16 m

camera:
  camera_distance: 12 m
  camera_height: 15.5 m
  fov: 44 deg

player:
  max_hp: 100 hp
  move_speed: 9.2 m/s
  dash_speed: 22 m/s
  dash_cooldown: 620 ms
  score_per_goal: 100 pts

action pulse_bolt:
  startup: 2 f
  active: 3 f
  recovery: 7 f
  hitstop: 2 f
  damage: 25 hp
  chip_damage: 5 hp
  reach: 16 m
  pushback: 6 m/s

invariants:
  - positive_speeds
  - fixed_step_safe
  - actions_have_recovery
  - hp_positive
`;
  }

  return `# ${title} — Declarative Unit-Checked Game Rules (.neant)
# Edit any number with its physical unit, then run: zerobloc rules src/game/rules.neant src/game/rules.generated.js

game ${id}:
  title: "${title}"
  mode: arena_action

physics:
  tick_rate: 60 hz
  gravity: 22 m/s2
  arena_radius: 16 m

camera:
  camera_distance: 11 m
  camera_height: 6.2 m
  fov: 50 deg

player:
  max_hp: 100 hp
  move_speed: 10.5 m/s
  dash_speed: 23.5 m/s
  dash_cooldown: 750 ms
  hitstop: 3 f
  score_per_goal: 150 pts
  combo_bonus: 1.5 x

invariants:
  - positive_speeds
  - fixed_step_safe
  - hp_positive
`;
}

function buildSpecJson({ id, title, template, universePreset }) {
  const meta = TEMPLATE_DEFAULTS[template] || TEMPLATE_DEFAULTS.arena_action;
  return {
    id,
    title,
    template,
    tagline: meta.tagline,
    rulesFile: "src/game/rules.neant",
    simulation: {
      tickHz: 60,
      deterministicRng: true
    },
    artDirection: {
      universe: universePreset.id,
      mood: universePreset.tagline,
      visualPillars: [
        "Sculpted multi-part PBR silhouettes with real normal, roughness & micro-grain maps",
        "Three-point calibrated studio lighting, soft contact shadows & self-evident minimal HUD"
      ]
    },
    coreLoop: {
      summary: meta.summary,
      controls: meta.controls
    },
    assets: {
      pbrScans: [...universePreset.recommendedPbrScans],
      hdri: universePreset.recommendedHdri,
      sculptedAssemblies: [
        template === "cozy_sandbox"
          ? "workshop_hero_and_furniture_kit"
          : template === "duel_combat"
            ? "sculpted_duelist_constructs_and_ring"
            : template === "platformer_3d"
              ? "floating_basalt_platforms_and_runner"
              : template === "topdown_roguelite"
                ? "vault_striker_and_sentinel_drones"
                : template === "arcade_2d"
                  ? "animated_pixel_sprites_and_parallax_stage"
                  : "hover_striker_and_energy_beacons"
      ],
      models: []
    }
  };
}

function buildFeelModule() {
  return `// ============================================================================
// ZeroBloc Engine — Game-Feel, Fixed-Step, Spring, Hitstop & Synth Audio
//   Read this file to learn how smooth 3D games separate simulation from
//   rendering and make every movement or hit feel responsive.
// ============================================================================

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dampExp(current, target, lambda, dt) {
  const clampedDt = clamp(dt, 0, 0.25);
  return current + (target - current) * (1 - Math.exp(-Math.max(0, lambda) * clampedDt));
}

export class FixedStepAccumulator {
  constructor(tickHz = 60, maxSubsteps = 5) {
    this.fixedDt = 1 / Math.max(30, Math.min(240, tickHz));
    this.maxSubsteps = maxSubsteps;
    this.accumulator = 0;
  }

  advance(rawDt, stepFn) {
    const dt = clamp(rawDt, 0, 0.1);
    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= this.fixedDt && steps < this.maxSubsteps) {
      stepFn(this.fixedDt);
      this.accumulator -= this.fixedDt;
      steps++;
    }
    return this.accumulator / this.fixedDt;
  }
}

export class SpringDamper1D {
  constructor(initialValue = 0, omega = 16, dampingRatio = 0.85) {
    this.value = initialValue;
    this.velocity = 0;
    this.omega = omega;
    this.dampingRatio = dampingRatio;
  }

  impulse(deltaVel) {
    this.velocity += deltaVel;
  }

  step(target, dt) {
    const h = clamp(dt, 0, 0.05);
    const x = this.value - target;
    const acc = -2 * this.dampingRatio * this.omega * this.velocity - this.omega * this.omega * x;
    this.velocity += acc * h;
    this.value += this.velocity * h;
    return this.value;
  }
}

export class HitstopController {
  constructor() {
    this.freezeSec = 0;
    this.trauma = 0;
  }

  trigger(framesAt60Hz = 4, trauma = 0.35) {
    this.freezeSec = Math.max(this.freezeSec, Math.max(0, framesAt60Hz) / 60);
    this.trauma = clamp(this.trauma + trauma, 0, 1);
  }

  step(dt) {
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    if (this.freezeSec > 0) {
      this.freezeSec = Math.max(0, this.freezeSec - dt);
      return { frozen: true, shake: this.trauma * this.trauma };
    }
    return { frozen: false, shake: this.trauma * this.trauma };
  }
}

export class DeterministicRng {
  constructor(seed = 1337) {
    this.state = seed >>> 0;
  }

  next() {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(lo, hi) {
    return lo + (hi - lo) * this.next();
  }
}

export class ProceduralAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (this.muted) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!this.ctx) this.ctx = new AC();
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    } catch { /* headless or blocked audio */ }
  }

  tone({ freq = 420, endFreq = 220, duration = 0.14, type = "triangle", gain = 0.14 } = {}) {
    if (this.muted || !this.ctx || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(amp).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  playDash() { this.tone({ freq: 240, endFreq: 680, duration: 0.16, type: "sawtooth", gain: 0.09 }); }
  playCollect() {
    this.tone({ freq: 520, endFreq: 880, duration: 0.12, type: "triangle", gain: 0.14 });
    setTimeout(() => this.tone({ freq: 780, endFreq: 1180, duration: 0.14, type: "sine", gain: 0.11 }), 45);
  }
  playHit(heavy = false) {
    this.tone({
      freq: heavy ? 160 : 280,
      endFreq: heavy ? 48 : 90,
      duration: heavy ? 0.22 : 0.11,
      type: heavy ? "sawtooth" : "square",
      gain: heavy ? 0.16 : 0.11
    });
  }
}
`;
}

function buildUniversesBrowserModule() {
  return `// ============================================================================
// ZeroBloc Engine — 6 Calibrated Art Universes (Lighting, Fog & Palette)
// ============================================================================
export const ART_UNIVERSES = ${JSON.stringify(ART_UNIVERSES, null, 2)};

export function getUniverse(id) {
  return ART_UNIVERSES[id] || ART_UNIVERSES.broadcast_arena;
}
`;
}

function buildTweakStoreModule() {
  return `// ============================================================================
// ZeroBloc Engine — Live [F2] Studio Tweak Drawer
//   Adjust game feel, lighting, and camera parameters in real time while playing.
// ============================================================================
export function createTweakStore(schema, onChange) {
  const values = {};
  for (const [k, def] of Object.entries(schema)) {
    values[k] = def.defaultValue;
  }

  function set(key, val) {
    const def = schema[key];
    if (!def) return;
    if (def.type === "number") {
      const n = Number(val);
      if (Number.isFinite(n)) {
        values[key] = Math.max(def.min, Math.min(def.max, n));
      }
    } else if (def.type === "select") {
      if (def.options.includes(val)) values[key] = val;
    } else if (def.type === "boolean") {
      values[key] = Boolean(val);
    }
    if (typeof onChange === "function") onChange(values, key);
  }

  return { schema, values, set };
}

export function mountTweakDrawer(store) {
  const drawer = document.createElement("aside");
  drawer.id = "zerobloc-tweak-drawer";
  drawer.setAttribute("aria-label", "Studio Tweak Drawer");
  drawer.style.cssText = [
    "position:fixed;top:64px;right:16px;width:280px;max-height:calc(100vh - 96px);overflow:auto;",
    "background:rgba(10,12,18,0.92);backdrop-filter:blur(10px);border:1px solid rgba(255,215,0,0.32);",
    "border-radius:12px;padding:14px 16px;color:#f8fafc;font:13px/1.45 system-ui,sans-serif;",
    "z-index:50;display:none;box-shadow:0 18px 48px rgba(0,0,0,0.55);"
  ].join("");

  const header = document.createElement("div");
  header.style.cssText = "display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid rgba(255,255,255,0.12);";
  header.innerHTML = '<strong style="letter-spacing:0.08em;text-transform:uppercase;color:#ffd700;font-size:11px;">Studio Tweaks (F2)</strong>';
  const closeBtn = document.createElement("button");
  closeBtn.textContent = "×";
  closeBtn.style.cssText = "background:none;border:none;color:#94a3b8;font-size:18px;cursor:pointer;padding:0 4px;";
  closeBtn.onclick = () => { drawer.style.display = "none"; };
  header.appendChild(closeBtn);
  drawer.appendChild(header);

  for (const [key, def] of Object.entries(store.schema)) {
    const row = document.createElement("div");
    row.style.cssText = "margin-bottom:10px;";
    const label = document.createElement("label");
    label.style.cssText = "display:flex;justify-content:space-between;font-size:12px;color:#cbd5e1;margin-bottom:4px;";
    const valSpan = document.createElement("span");
    valSpan.style.cssText = "font-family:ui-monospace,Consolas,monospace;color:#ffd700;";
    valSpan.textContent = String(store.values[key]);
    label.textContent = def.label;
    label.appendChild(valSpan);
    row.appendChild(label);

    if (def.type === "number") {
      const input = document.createElement("input");
      input.type = "range";
      input.min = String(def.min);
      input.max = String(def.max);
      input.step = String(def.step ?? 0.1);
      input.value = String(store.values[key]);
      input.style.cssText = "width:100%;accent-color:#ffd700;";
      input.oninput = () => {
        store.set(key, Number(input.value));
        valSpan.textContent = Number(store.values[key]).toFixed(def.step && def.step < 1 ? 2 : 1);
      };
      row.appendChild(input);
    } else if (def.type === "select") {
      const select = document.createElement("select");
      select.style.cssText = "width:100%;background:#131823;color:#f8fafc;border:1px solid #334155;border-radius:6px;padding:5px 8px;";
      for (const opt of def.options) {
        const o = document.createElement("option");
        o.value = opt;
        o.textContent = opt;
        if (opt === store.values[key]) o.selected = true;
        select.appendChild(o);
      }
      select.onchange = () => {
        store.set(key, select.value);
        valSpan.textContent = select.value;
      };
      row.appendChild(select);
    }
    drawer.appendChild(row);
  }

  document.body.appendChild(drawer);
  return {
    toggle() {
      drawer.style.display = drawer.style.display === "none" ? "block" : "none";
    }
  };
}
`;
}

function buildMaterialsModule() {
  return `// ============================================================================
// ZeroBloc Engine — PBR Material Forge (CC0 Poly Haven Scans + Micro-Grain PBR)
//   Automatically loads local CC0 Poly Haven scans from ./assets/pbr/<id>/
//   when present, and generates realistic micro-grained PBR normal/roughness
//   maps so no surface is ever a flat untextured plastic cube.
// ============================================================================
import * as THREE from "three";

function makeCanvasPair(size, drawFn) {
  const albedoCanvas = document.createElement("canvas");
  const roughCanvas = document.createElement("canvas");
  const bumpCanvas = document.createElement("canvas");
  albedoCanvas.width = roughCanvas.width = bumpCanvas.width = size;
  albedoCanvas.height = roughCanvas.height = bumpCanvas.height = size;
  drawFn(
    albedoCanvas.getContext("2d"),
    roughCanvas.getContext("2d"),
    bumpCanvas.getContext("2d"),
    size
  );
  const configure = (canvas, isColor) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };
  return {
    map: configure(albedoCanvas, true),
    roughnessMap: configure(roughCanvas, false),
    bumpMap: configure(bumpCanvas, false)
  };
}

function seededNoise(i, j, seed = 42) {
  const n = Math.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

export function createCraftedPbrMaterial(preset = "obsidian_slate", { repeat = 4, tint = null } = {}) {
  const pair = makeCanvasPair(512, (a, r, b, s) => {
    if (preset === "oak_timber") {
      a.fillStyle = "#8a5e3c";
      a.fillRect(0, 0, s, s);
      r.fillStyle = "#a8a8a8";
      r.fillRect(0, 0, s, s);
      b.fillStyle = "#808080";
      b.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 2) {
        const grain = Math.sin(y * 0.24) * 14 + (seededNoise(y, 1, 7) - 0.5) * 18;
        a.fillStyle = \`rgb(\${134 + grain | 0},\${92 + grain * 0.7 | 0},\${58 + grain * 0.5 | 0})\`;
        a.fillRect(0, y, s, 2);
        const rv = 150 + (seededNoise(y, 3, 7) * 45 | 0);
        r.fillStyle = \`rgb(\${rv},\${rv},\${rv})\`;
        r.fillRect(0, y, s, 2);
        const bv = 128 + (grain * 1.4 | 0);
        b.fillStyle = \`rgb(\${bv},\${bv},\${bv})\`;
        b.fillRect(0, y, s, 2);
      }
      a.fillStyle = "rgba(40,22,10,0.45)";
      b.fillStyle = "#222222";
      for (let p = 0; p < s; p += 64) {
        a.fillRect(0, p, s, 2);
        b.fillRect(0, p, s, 3);
      }
      return;
    }

    if (preset === "radiant_gold") {
      a.fillStyle = "#d9a938";
      a.fillRect(0, 0, s, s);
      r.fillStyle = "#484848";
      r.fillRect(0, 0, s, s);
      b.fillStyle = "#808080";
      b.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y++) {
        const streak = (seededNoise(y, 2, 19) - 0.5) * 20;
        a.fillStyle = \`rgb(\${224 + streak | 0},\${176 + streak * 0.8 | 0},\${58 + streak * 0.4 | 0})\`;
        a.fillRect(0, y, s, 1);
        const rv = 62 + (seededNoise(y, 9, 19) * 32 | 0);
        r.fillStyle = \`rgb(\${rv},\${rv},\${rv})\`;
        r.fillRect(0, y, s, 1);
      }
      return;
    }

    if (preset === "gothic_basalt") {
      a.fillStyle = "#232229";
      a.fillRect(0, 0, s, s);
      r.fillStyle = "#b8b8b8";
      r.fillRect(0, 0, s, s);
      b.fillStyle = "#7a7a7a";
      b.fillRect(0, 0, s, s);
      const tile = 64;
      for (let gy = 0; gy < s; gy += tile) {
        const offset = (gy / tile) % 2 === 0 ? 0 : tile / 2;
        for (let gx = -tile; gx < s + tile; gx += tile) {
          const tone = 30 + (seededNoise(gx, gy, 11) * 22 | 0);
          a.fillStyle = \`rgb(\${tone},\${tone - 1},\${tone + 5})\`;
          a.fillRect(gx + offset + 2, gy + 2, tile - 4, tile - 4);
          const rv = 155 + (seededNoise(gx + 5, gy, 11) * 55 | 0);
          r.fillStyle = \`rgb(\${rv},\${rv},\${rv})\`;
          r.fillRect(gx + offset + 2, gy + 2, tile - 4, tile - 4);
          b.fillStyle = "#aaaaaa";
          b.fillRect(gx + offset + 3, gy + 3, tile - 6, tile - 6);
        }
      }
      return;
    }

    if (preset === "brushed_titanium") {
      a.fillStyle = "#6c7684";
      a.fillRect(0, 0, s, s);
      r.fillStyle = "#666666";
      r.fillRect(0, 0, s, s);
      b.fillStyle = "#808080";
      b.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x++) {
        const v = 104 + ((seededNoise(x, 4, 29) - 0.5) * 24 | 0);
        a.fillStyle = \`rgb(\${v},\${v + 6},\${v + 14})\`;
        a.fillRect(x, 0, 1, s);
        const rv = 78 + (seededNoise(x, 8, 29) * 38 | 0);
        r.fillStyle = \`rgb(\${rv},\${rv},\${rv})\`;
        r.fillRect(x, 0, 1, s);
      }
      return;
    }

    // Default: obsidian_slate (matte granular architectural stone + subtle gold/steel seam grid)
    a.fillStyle = "#141821";
    a.fillRect(0, 0, s, s);
    r.fillStyle = "#b8b8b8";
    r.fillRect(0, 0, s, s);
    b.fillStyle = "#808080";
    b.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 4) {
      for (let x = 0; x < s; x += 4) {
        const n = seededNoise(x, y, 5);
        const c = 18 + (n * 18 | 0);
        a.fillStyle = \`rgb(\${c},\${c + 3},\${c + 9})\`;
        a.fillRect(x, y, 4, 4);
        const rv = 158 + (n * 54 | 0);
        r.fillStyle = \`rgb(\${rv},\${rv},\${rv})\`;
        r.fillRect(x, y, 4, 4);
        const bv = 112 + (n * 32 | 0);
        b.fillStyle = \`rgb(\${bv},\${bv},\${bv})\`;
        b.fillRect(x, y, 4, 4);
      }
    }
    a.strokeStyle = "rgba(255,215,0,0.16)";
    a.lineWidth = 2;
    a.strokeRect(2, 2, s - 4, s - 4);
    b.strokeStyle = "#343434";
    b.lineWidth = 3;
    b.strokeRect(2, 2, s - 4, s - 4);
  });

  for (const tex of [pair.map, pair.roughnessMap, pair.bumpMap]) {
    tex.repeat.set(repeat, repeat);
  }

  const isMetal = preset === "radiant_gold" || preset === "brushed_titanium";
  const mat = new THREE.MeshStandardMaterial({
    map: pair.map,
    roughnessMap: pair.roughnessMap,
    bumpMap: pair.bumpMap,
    bumpScale: 0.04,
    metalness: preset === "radiant_gold" ? 0.88 : preset === "brushed_titanium" ? 0.72 : 0.14,
    roughness: isMetal ? 0.34 : 0.82
  });
  if (tint) mat.color.set(tint);
  mat.userData.zeroblocPbrPreset = preset;
  return mat;
}

/**
 * Optionally upgrades any material with a downloaded CC0 Poly Haven scan inside
 * ./assets/pbr/<scanId>/<scanId>_diff.jpg (+ _nor.jpg + _arm.jpg).
 * Fails silently to the procedural PBR maps if the user hasn't fetched it yet.
 */
export async function tryUpgradeWithPolyHavenScan(material, scanId, repeat = 4) {
  const loader = new THREE.TextureLoader();
  const base = \`./assets/pbr/\${scanId}/\${scanId}\`;
  try {
    const res = await fetch(\`\${base}_diff.jpg\`, { method: "HEAD" });
    if (!res.ok) return false;
    const [diff, nor, arm] = await Promise.all([
      loader.loadAsync(\`\${base}_diff.jpg\`),
      loader.loadAsync(\`\${base}_nor.jpg\`).catch(() => null),
      loader.loadAsync(\`\${base}_arm.jpg\`).catch(() => null)
    ]);
    diff.colorSpace = THREE.SRGBColorSpace;
    for (const tex of [diff, nor, arm].filter(Boolean)) {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeat, repeat);
      tex.anisotropy = 4;
    }
    material.map = diff;
    if (nor) {
      material.normalMap = nor;
      material.bumpMap = null;
    }
    if (arm) {
      material.aoMap = arm;
      material.roughnessMap = arm;
      material.metalnessMap = arm;
    }
    material.needsUpdate = true;
    material.userData.polyHavenScan = scanId;
    return true;
  } catch {
    return false;
  }
}
`;
}

function buildSculptedKitModule() {
  return `// ============================================================================
// ZeroBloc Engine — Sculpted Multi-Part 3D Assemblies (Zero Graybox Cubes!)
//   Demonstrates how to compose beveled, chamfered, lathed, and layered meshes
//   with authentic PBR materials so prototypes look crafted from frame 1.
// ============================================================================
import * as THREE from "three";

function markCrafted(root, label) {
  root.name = label;
  root.userData.zeroblocCrafted = true;
  root.traverse((obj) => {
    if (obj.isMesh) {
      obj.userData.zeroblocCrafted = true;
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return root;
}

export function createBeveledFloor(radius, floorMat, trimMat) {
  const group = new THREE.Group();
  // Planar-UV circular arena deck (crisp square tiling with zero polar stretching!)
  const topGeo = new THREE.CircleGeometry(radius, 64);
  topGeo.rotateX(-Math.PI / 2);
  const deck = new THREE.Mesh(topGeo, floorMat);
  deck.receiveShadow = true;
  deck.castShadow = false;
  group.add(deck);

  // Beveled stone plinth skirt beneath the deck
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius + 0.55, 0.42, 48), floorMat);
  skirt.position.y = -0.22;
  skirt.receiveShadow = true;
  group.add(skirt);

  const outerRim = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.12, 0.14, 14, 64), trimMat);
  outerRim.rotation.x = Math.PI / 2;
  outerRim.position.y = 0.08;
  group.add(outerRim);

  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.45, 0.05, 10, 48), trimMat);
  innerRing.rotation.x = Math.PI / 2;
  innerRing.position.y = 0.03;
  group.add(innerRing);

  return markCrafted(group, "SculptedArenaDeck");
}

export function createSculptedPillar(stoneMat, goldMat, height = 5.4) {
  const group = new THREE.Group();
  const profile = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.92, 0),
    new THREE.Vector2(0.84, 0.35),
    new THREE.Vector2(0.62, 0.65),
    new THREE.Vector2(0.54, height * 0.82),
    new THREE.Vector2(0.78, height * 0.9),
    new THREE.Vector2(0.86, height),
    new THREE.Vector2(0.01, height)
  ];
  const shaft = new THREE.Mesh(new THREE.LatheGeometry(profile, 8), stoneMat);
  group.add(shaft);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.06, 10, 24), goldMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = height * 0.84;
  group.add(collar);

  const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), goldMat);
  crown.position.y = height + 0.42;
  group.add(crown);

  return markCrafted(group, "SculptedPillar");
}

export function createHoverStriker(hullMat, goldMat, accentHex = "#38bdf8") {
  const group = new THREE.Group();

  // Extruded chamfered fuselage
  const shape = new THREE.Shape();
  shape.moveTo(0, 1.35);
  shape.lineTo(0.72, 0.25);
  shape.lineTo(0.95, -0.88);
  shape.lineTo(0.38, -1.12);
  shape.lineTo(-0.38, -1.12);
  shape.lineTo(-0.95, -0.88);
  shape.lineTo(-0.72, 0.25);
  shape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.34,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.09,
    bevelThickness: 0.09
  });
  hullGeo.rotateX(Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.position.y = 0.68;
  group.add(hull);

  // Sculpted cockpit canopy
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.55,
    metalness: 0.9,
    roughness: 0.14
  });
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 12), canopyMat);
  canopy.scale.set(0.85, 0.52, 1.45);
  canopy.position.set(0, 0.86, 0.08);
  group.add(canopy);

  // Gold wing trim rails
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.25, 6), goldMat);
    fin.rotation.x = -Math.PI / 2;
    fin.position.set(side * 0.78, 0.54, -0.25);
    group.add(fin);
  }

  // Rear thruster ring
  const thruster = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.06, 12, 24), goldMat);
  thruster.position.set(0, 0.54, -1.16);
  group.add(thruster);

  return markCrafted(group, "SculptedHoverStriker");
}

export function createEnergyBeacon(goldMat, glowHex = "#ffd700") {
  const group = new THREE.Group();
  const coreMat = new THREE.MeshStandardMaterial({
    color: glowHex,
    emissive: new THREE.Color(glowHex),
    emissiveIntensity: 1.45,
    roughness: 0.2,
    metalness: 0.65
  });
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.56, 0), coreMat);
  crystal.position.y = 1.15;
  group.add(crystal);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.055, 12, 32), goldMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 1.15;
  group.add(ring);

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.68, 0.26, 8), goldMat);
  plinth.position.y = 0.13;
  group.add(plinth);

  group.userData.crystal = crystal;
  group.userData.ring = ring;
  return markCrafted(group, "SculptedEnergyBeacon");
}

export function createMartialConstruct(armorMat, accentMat, glowHex = "#ffd700") {
  const group = new THREE.Group();
  const visorMat = new THREE.MeshStandardMaterial({
    color: glowHex,
    emissive: new THREE.Color(glowHex),
    emissiveIntensity: 1.35,
    roughness: 0.18,
    metalness: 0.8
  });

  // Sculpted armored torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.26, 0.88, 8), armorMat);
  torso.position.y = 1.24;
  group.add(torso);

  const crest = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.05, 8, 16), accentMat);
  crest.rotation.x = Math.PI / 2;
  crest.position.y = 1.56;
  group.add(crest);

  // Helm + luminous visor
  const helm = new THREE.Mesh(new THREE.OctahedronGeometry(0.27, 1), armorMat);
  helm.position.y = 1.92;
  group.add(helm);
  const visor = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.035, 8, 16, Math.PI), visorMat);
  visor.position.set(0, 1.93, 0.1);
  group.add(visor);

  // Articulated legs
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.82, 8), armorMat);
    leg.position.set(side * 0.2, 0.42, 0);
    group.add(leg);
  }

  // Right weapon arm pivot
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0.46, 1.42, 0);
  const pauldron = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), accentMat);
  weaponPivot.add(pauldron);
  const blade = new THREE.Mesh(new THREE.ConeGeometry(0.09, 1.55, 6), visorMat);
  blade.rotation.x = Math.PI / 2;
  blade.position.set(0, -0.05, 0.88);
  weaponPivot.add(blade);
  group.add(weaponPivot);

  group.userData.weaponPivot = weaponPivot;
  return markCrafted(group, "SculptedMartialConstruct");
}

export function createFloatingPlatform(radius, height, stoneMat, goldMat) {
  const group = new THREE.Group();
  const topGeo = new THREE.CircleGeometry(radius, 24);
  topGeo.rotateX(-Math.PI / 2);
  const top = new THREE.Mesh(topGeo, stoneMat);
  top.position.y = height * 0.5;
  group.add(top);

  const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.72, height, 12), stoneMat);
  group.add(body);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.04, 0.06, 8, 32), goldMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = height * 0.48;
  group.add(rim);

  return markCrafted(group, "SculptedFloatingPlatform");
}

export function createSentinelDrone(metalMat, goldMat, glowHex = "#ef4444") {
  const group = new THREE.Group();
  const eyeMat = new THREE.MeshStandardMaterial({
    color: glowHex,
    emissive: new THREE.Color(glowHex),
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.7
  });
  const shell = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 1), metalMat);
  shell.position.y = 1.05;
  group.add(shell);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.06, 8, 24), goldMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 1.05;
  group.add(ring);

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), eyeMat);
  core.position.set(0, 1.05, 0.48);
  group.add(core);
  return markCrafted(group, "SculptedSentinelDrone");
}

export function createWorkshopProps(woodMat, goldMat, stoneMat) {
  const group = new THREE.Group();

  // Sculpted studio workbench with tapered legs & brass lamp
  const bench = new THREE.Group();
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.48, 0.14, 12), woodMat);
  top.position.y = 0.84;
  bench.add(top);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.06, 0.84, 8), woodMat);
    leg.position.set(Math.cos(a) * 0.95, 0.42, Math.sin(a) * 0.95);
    bench.add(leg);
  }
  const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.28, 16, 1, true), goldMat);
  lampShade.position.set(0.6, 1.45, -0.2);
  bench.add(lampShade);
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.56, 8), goldMat);
  lampStem.position.set(0.6, 1.16, -0.2);
  bench.add(lampStem);
  bench.position.set(0, 0, -3.4);
  group.add(bench);

  // Sculpted stone hearth / ceramic urns around the workshop
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + 0.55;
    const urnProfile = [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.36, 0),
      new THREE.Vector2(0.48, 0.45),
      new THREE.Vector2(0.28, 0.88),
      new THREE.Vector2(0.34, 1.02)
    ];
    const urn = new THREE.Mesh(new THREE.LatheGeometry(urnProfile, 16), i % 2 === 0 ? stoneMat : goldMat);
    urn.position.set(Math.cos(angle) * 6.8, 0, Math.sin(angle) * 6.8);
    group.add(urn);
  }

  return markCrafted(group, "SculptedWorkshopProps");
}
`;
}

function buildQualityGateModule() {
  return `// ============================================================================
// ZeroBloc Engine — Live Scene Anti-Slop Quality Gate
//   Exposed at window.__ZEROBLOC_AUDIT__() so both you and your AI agent
//   (via zerobloc_audit_game) can verify ZERO raw graybox cubes exist!
// ============================================================================
const RAW_PRIMITIVE_TYPES = new Set([
  "BoxGeometry",
  "SphereGeometry",
  "CylinderGeometry",
  "ConeGeometry",
  "PlaneGeometry"
]);

export function auditSceneQuality(scene, renderer) {
  let meshCount = 0;
  let lightCount = 0;
  let shadowCasters = 0;
  let rawBlocCount = 0;
  let unlitWorldCount = 0;
  const issues = [];

  scene.traverse((obj) => {
    if (obj.isLight) {
      lightCount++;
      return;
    }
    if (!obj.isMesh || !obj.visible) return;
    meshCount++;
    if (obj.castShadow) shadowCasters++;

    const geoType = obj.geometry?.type || "";
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const hasPbrMaps = mats.some((m) => m && (m.map || m.normalMap || m.roughnessMap || m.bumpMap));
    const isUnlitBasic = mats.some((m) => m && m.type === "MeshBasicMaterial");
    const crafted = Boolean(obj.userData?.zeroblocCrafted || obj.userData?.glbOrigin);

    if (RAW_PRIMITIVE_TYPES.has(geoType) && !crafted && !hasPbrMaps) {
      rawBlocCount++;
      issues.push(\`Raw untextured primitive bloc detected: "\${obj.name || geoType}" (\${geoType})\`);
    }
    if (isUnlitBasic && !obj.userData?.isSkyOrFx) {
      unlitWorldCount++;
      issues.push(\`Flat unlit MeshBasicMaterial world mesh: "\${obj.name || geoType}"\`);
    }
  });

  if (lightCount < 2) {
    issues.push(\`Scene has only \${lightCount} light(s) — add at least key + hemisphere/rim lighting.\`);
  }
  if (shadowCasters === 0) {
    issues.push("No meshes cast shadows — enable castShadow on heroes and props.");
  }

  const drawCalls = renderer?.info?.render?.calls ?? 0;
  if (drawCalls > 400) {
    issues.push(\`High draw call count (\${drawCalls}) — consider InstancedMesh for repeated props.\`);
  }

  const penalty = rawBlocCount * 28 + unlitWorldCount * 16 + (lightCount < 2 ? 20 : 0) + (shadowCasters === 0 ? 15 : 0);
  const score = Math.max(0, Math.min(100, 100 - penalty));
  const ok = rawBlocCount === 0 && unlitWorldCount === 0 && lightCount >= 2 && score >= 80;

  return {
    ok,
    score,
    meshCount,
    lightCount,
    shadowCasters,
    rawBlocCount,
    unlitWorldCount,
    drawCalls,
    issues
  };
}
`;
}

function buildMainGameJs({ title, template, universePreset }) {
  return `// ============================================================================
// ${title} — ZeroBloc 3D Starter (${template})
//   Built with ZeroBloc MCP by NEANT TV (https://neant.tv)
//   Controls: WASD / Arrows to move, Space / J / K / L for actions, F2 Tweaks
// ============================================================================
import * as THREE from "three";
import { GAME_RULES } from "./rules.generated.js";
import { ART_UNIVERSES, getUniverse } from "../engine/universes.js";
import {
  clamp,
  dampExp,
  FixedStepAccumulator,
  SpringDamper1D,
  HitstopController,
  DeterministicRng,
  ProceduralAudio
} from "../engine/feel.js";
import { createTweakStore, mountTweakDrawer } from "../engine/tweakStore.js";
import { createCraftedPbrMaterial, tryUpgradeWithPolyHavenScan } from "../engine/materials.js";
import {
  createBeveledFloor,
  createSculptedPillar,
  createHoverStriker,
  createEnergyBeacon,
  createMartialConstruct,
  createFloatingPlatform,
  createSentinelDrone,
  createWorkshopProps
} from "../engine/sculptedKit.js";
import { auditSceneQuality } from "../engine/qualityGate.js";

const TEMPLATE = ${JSON.stringify(template)};
const canvas = document.getElementById("game-canvas");
const hudMetric = document.getElementById("hud-metric");
const hudHint = document.getElementById("hud-hint");

// 1. Renderer with ACES Filmic HDR Tone Mapping & Soft Shadows
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

// 2. Scene, Camera & Calibrated 3-Point Universe Lighting
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  GAME_RULES.camera?.fov?.value || 50,
  window.innerWidth / window.innerHeight,
  0.1,
  180
);

const hemiLight = new THREE.HemisphereLight(0xffffff, 0x222222, 0.7);
const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.camera.near = 2;
keyLight.shadow.camera.far = 90;
const d = 22;
keyLight.shadow.camera.left = -d;
keyLight.shadow.camera.right = d;
keyLight.shadow.camera.top = d;
keyLight.shadow.camera.bottom = -d;
keyLight.shadow.bias = -0.0005;

const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.1);
const warmFill = new THREE.PointLight(0xffd700, 1.0, 42, 1.2);
scene.add(hemiLight, keyLight, rimLight, warmFill);

function applyUniverse(universeId, exposureOverride = null) {
  const u = getUniverse(universeId);
  scene.background = new THREE.Color(u.sky.mid);
  scene.fog = new THREE.FogExp2(u.sky.fog, u.sky.fogDensity);
  hemiLight.color.set(u.lights.hemiSky);
  hemiLight.groundColor.set(u.lights.hemiGround);
  hemiLight.intensity = u.lights.hemiIntensity;
  keyLight.color.set(u.lights.keyColor);
  keyLight.intensity = u.lights.keyIntensity;
  keyLight.position.set(...u.lights.keyPos);
  rimLight.color.set(u.lights.rimColor);
  rimLight.intensity = u.lights.rimIntensity;
  rimLight.position.set(...u.lights.rimPos);
  warmFill.color.set(u.lights.warmColor);
  warmFill.intensity = u.lights.warmIntensity;
  warmFill.position.set(...u.lights.warmPos);
  renderer.toneMappingExposure = exposureOverride ?? u.toneMappingExposure;
}

// 3. Live [F2] Studio Tweak Store
const tweaks = createTweakStore(
  {
    universe: { type: "select", label: "Art Universe", options: Object.keys(ART_UNIVERSES), defaultValue: ${JSON.stringify(universePreset.id)} },
    moveSpeed: { type: "number", label: "Move Speed (m/s)", min: 3, max: 24, step: 0.5, defaultValue: GAME_RULES.player?.move_speed?.base || 10 },
    dashSpeed: { type: "number", label: "Dash Impulse (m/s)", min: 6, max: 36, step: 0.5, defaultValue: GAME_RULES.player?.dash_speed?.base || 22 },
    cameraSpring: { type: "number", label: "Camera Stiffness", min: 4, max: 26, step: 0.5, defaultValue: 12 },
    exposure: { type: "number", label: "HDR Exposure", min: 0.6, max: 1.6, step: 0.05, defaultValue: ${universePreset.toneMappingExposure} }
  },
  (vals, changedKey) => {
    if (changedKey === "universe" || changedKey === "exposure") {
      applyUniverse(vals.universe, vals.exposure);
    }
  }
);
const drawer = mountTweakDrawer(tweaks);
applyUniverse(tweaks.values.universe, tweaks.values.exposure);

// 4. Sculpted World & PBR Surfaces (Zero Untextured Graybox Cubes!)
const arenaRadius = GAME_RULES.physics?.arena_radius?.base || 15;
const floorPreset = TEMPLATE === "cozy_sandbox" ? "oak_timber" : TEMPLATE === "duel_combat" ? "gothic_basalt" : "obsidian_slate";
const floorMat = createCraftedPbrMaterial(floorPreset, { repeat: 6 });
const stoneMat = createCraftedPbrMaterial(TEMPLATE === "cozy_sandbox" ? "oak_timber" : "gothic_basalt", { repeat: 2 });
const metalMat = createCraftedPbrMaterial("brushed_titanium", { repeat: 2 });
const goldMat = createCraftedPbrMaterial("radiant_gold", { repeat: 2 });

// Optional auto-upgrade if the developer fetched CC0 Poly Haven scans via zerobloc pbr fetch
const primaryScan = getUniverse(tweaks.values.universe).recommendedPbrScans[0];
if (primaryScan) tryUpgradeWithPolyHavenScan(floorMat, primaryScan, 6);

scene.add(createBeveledFloor(arenaRadius, floorMat, goldMat));

const pillarCount = TEMPLATE === "cozy_sandbox" ? 6 : 8;
for (let i = 0; i < pillarCount; i++) {
  const angle = (i / pillarCount) * Math.PI * 2;
  const pillar = createSculptedPillar(stoneMat, goldMat, TEMPLATE === "cozy_sandbox" ? 4.4 : 5.8);
  pillar.position.set(Math.cos(angle) * (arenaRadius - 0.8), 0, Math.sin(angle) * (arenaRadius - 0.8));
  scene.add(pillar);
}

// 5. Template-Specific Hero & Interactive Entities
const rng = new DeterministicRng(2027);
const audio = new ProceduralAudio();
const hitstop = new HitstopController();
const fixedStep = new FixedStepAccumulator(GAME_RULES.physics?.tick_rate?.base || 60);
const camXSpring = new SpringDamper1D(0, 12, 0.88);
const camZSpring = new SpringDamper1D(12, 12, 0.88);

const state = {
  score: 0,
  combo: 1,
  comboTimer: 0,
  playerHp: GAME_RULES.player?.max_hp?.base || 100,
  rivalHp: GAME_RULES.player?.max_hp?.base || 100,
  pos: new THREE.Vector3(0, 0, TEMPLATE === "duel_combat" ? 4.2 : 0),
  vel: new THREE.Vector3(),
  yaw: 0,
  dashCooldown: 0,
  attackTimer: 0,
  attackKind: "",
  guarding: false,
  interacted: 0,
  grounded: true,
  jumpsLeft: 2,
  coyoteTimer: 0,
  jumpBufferTimer: 0,
  fireCooldown: 0,
  wave: 1,
  aimX: 0,
  aimZ: -1,
  paused: false,
  bestScore: Number(localStorage.getItem("zerobloc_best_" + TEMPLATE) || 0),
  elapsed: 0
};

let heroMesh;
let rivalMesh = null;
const beacons = [];
const platforms = [];
const drones = [];
const projectiles = [];

if (TEMPLATE === "duel_combat") {
  heroMesh = createMartialConstruct(metalMat, goldMat, "#ffd700");
  rivalMesh = createMartialConstruct(stoneMat, goldMat, "#ef4444");
  rivalMesh.position.set(0, 0, -4.2);
  scene.add(heroMesh, rivalMesh);
} else if (TEMPLATE === "cozy_sandbox") {
  heroMesh = createMartialConstruct(metalMat, goldMat, "#7ab38b");
  scene.add(heroMesh);
  scene.add(createWorkshopProps(floorMat, goldMat, stoneMat));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.3;
    const beacon = createEnergyBeacon(goldMat, "#e8a84a");
    beacon.position.set(Math.cos(a) * 5.2, 0, Math.sin(a) * 5.2);
    beacon.userData.lit = false;
    beacons.push(beacon);
    scene.add(beacon);
  }
} else if (TEMPLATE === "platformer_3d") {
  heroMesh = createMartialConstruct(metalMat, goldMat, "#ffd700");
  scene.add(heroMesh);
  const layout = [
    { x: 0, y: 1.4, z: -5.2, r: 2.3, moveAmp: 0 },
    { x: 4.4, y: 2.9, z: -8.6, r: 2.1, moveAmp: 1.4 },
    { x: 0.4, y: 4.5, z: -12.0, r: 2.4, moveAmp: 0 },
    { x: -4.6, y: 3.2, z: -6.8, r: 2.0, moveAmp: 1.2 }
  ];
  for (const p of layout) {
    const mesh = createFloatingPlatform(p.r, 0.7, stoneMat, goldMat);
    mesh.position.set(p.x, p.y - 0.35, p.z);
    scene.add(mesh);
    platforms.push({ ...p, baseX: p.x, mesh });
  }
  const summit = createEnergyBeacon(goldMat, "#ffd700");
  summit.position.set(0.4, 4.5, -12.0);
  beacons.push(summit);
  scene.add(summit);
} else if (TEMPLATE === "topdown_roguelite") {
  heroMesh = createHoverStriker(metalMat, goldMat, "#f59e0b");
  scene.add(heroMesh);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.5;
    const drone = createSentinelDrone(stoneMat, goldMat, "#ef4444");
    drone.position.set(Math.cos(a) * 10.5, 0, Math.sin(a) * 10.5);
    drone.userData.hp = 50;
    drones.push(drone);
    scene.add(drone);
  }
} else {
  heroMesh = createHoverStriker(metalMat, goldMat, "#38bdf8");
  scene.add(heroMesh);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const r = arenaRadius * 0.56;
    const beacon = createEnergyBeacon(goldMat, "#ffd700");
    beacon.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    beacons.push(beacon);
    scene.add(beacon);
  }
}

// 6. Clean Input Handler (Keyboard + Pause/Restart + Mobile Touch)
const keys = new Set();
const pauseOverlay = document.getElementById("pause-overlay");
function setPaused(val) {
  state.paused = Boolean(val);
  if (pauseOverlay) pauseOverlay.classList.toggle("open", state.paused);
}
function restartMatch() {
  state.score = 0;
  state.combo = 1;
  state.playerHp = GAME_RULES.player?.max_hp?.base || 100;
  state.rivalHp = GAME_RULES.player?.max_hp?.base || 100;
  state.pos.set(0, 0, 0);
  state.vel.set(0, 0, 0);
  state.grounded = true;
  state.jumpsLeft = 2;
  setPaused(false);
}

window.addEventListener("keydown", (e) => {
  audio.unlock();
  if (e.code === "F2") {
    e.preventDefault();
    drawer.toggle();
    return;
  }
  if (e.code === "Escape") {
    setPaused(!state.paused);
    return;
  }
  if (e.code === "KeyR" && !e.ctrlKey && !e.metaKey) {
    restartMatch();
    return;
  }
  if (state.paused) return;
  keys.add(e.code);
  if (TEMPLATE === "platformer_3d" && e.code === "Space") {
    state.jumpBufferTimer = GAME_RULES.player?.input_buffer?.base || 0.12;
  } else if (e.code === "Space" || e.code === "KeyL") {
    triggerDash();
  }
  if (TEMPLATE === "duel_combat" && e.code === "KeyJ") triggerStrike("light_strike");
  if (TEMPLATE === "duel_combat" && e.code === "KeyK") triggerStrike("heavy_strike");
  if (TEMPLATE === "topdown_roguelite" && e.code === "KeyJ") triggerBolt();
  if (TEMPLATE === "cozy_sandbox" && (e.code === "KeyE" || e.code === "Space")) triggerInteract();
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("mousemove", (e) => {
  if (TEMPLATE !== "topdown_roguelite" || state.paused) return;
  const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
  const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
  const len = Math.hypot(nx, ny);
  if (len > 0.05) { state.aimX = nx / len; state.aimZ = ny / len; }
});
window.addEventListener("mousedown", (e) => {
  if (e.target && e.target.closest && e.target.closest("button, .touch-controls, #pause-overlay")) return;
  audio.unlock();
  if (TEMPLATE === "topdown_roguelite" && !state.paused) triggerBolt();
});
document.getElementById("btn-tweaks")?.addEventListener("click", () => drawer.toggle());
document.getElementById("btn-pause")?.addEventListener("click", () => setPaused(!state.paused));
document.getElementById("btn-restart")?.addEventListener("click", () => restartMatch());
document.getElementById("btn-resume")?.addEventListener("click", () => setPaused(false));

for (const btn of document.querySelectorAll(".touch-btn")) {
  const code = btn.getAttribute("data-key");
  const down = (ev) => {
    ev.preventDefault();
    audio.unlock();
    if (state.paused) return;
    keys.add(code);
    if (code === "Space") {
      if (TEMPLATE === "platformer_3d") state.jumpBufferTimer = GAME_RULES.player?.input_buffer?.base || 0.12;
      else if (TEMPLATE === "cozy_sandbox") triggerInteract();
      else triggerDash();
    } else if (code === "KeyJ") {
      if (TEMPLATE === "duel_combat") triggerStrike("light_strike");
      else if (TEMPLATE === "topdown_roguelite") triggerBolt();
    }
  };
  const up = (ev) => { ev.preventDefault(); keys.delete(code); };
  btn.addEventListener("pointerdown", down);
  btn.addEventListener("pointerup", up);
  btn.addEventListener("pointercancel", up);
  btn.addEventListener("pointerleave", up);
}

function triggerBolt() {
  if (state.fireCooldown > 0) return;
  state.fireCooldown = 0.18;
  const boltMat = new THREE.MeshStandardMaterial({
    color: "#ffd700",
    emissive: new THREE.Color("#ffd700"),
    emissiveIntensity: 1.8,
    roughness: 0.2,
    metalness: 0.5
  });
  const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), boltMat);
  mesh.userData.zeroblocCrafted = true;
  mesh.castShadow = true;
  mesh.position.set(state.pos.x, 0.85, state.pos.z);
  scene.add(mesh);
  projectiles.push({ mesh, vx: state.aimX * 26, vz: state.aimZ * 26, life: 1.1 });
  audio.playDash();
}

function triggerDash() {
  if (state.dashCooldown > 0) return;
  const cdSec = GAME_RULES.player?.dash_cooldown?.base || 0.7;
  state.dashCooldown = cdSec;
  const dirX = Math.sin(state.yaw);
  const dirZ = Math.cos(state.yaw);
  state.vel.x = dirX * tweaks.values.dashSpeed;
  state.vel.z = dirZ * tweaks.values.dashSpeed;
  hitstop.trigger(2, 0.22);
  audio.playDash();
}

function triggerStrike(kind) {
  if (state.attackTimer > 0 || !rivalMesh) return;
  const act = GAME_RULES.actions?.[kind];
  if (!act) return;
  const totalSec = (act.startup.base || 0.08) + (act.active.base || 0.08) + (act.recovery.base || 0.16);
  state.attackTimer = totalSec;
  state.attackKind = kind;
  const dist = state.pos.distanceTo(rivalMesh.position);
  if (dist <= (act.reach?.base || 3.2)) {
    const dmg = act.damage?.base || 12;
    state.rivalHp = Math.max(0, state.rivalHp - dmg);
    state.score += dmg * 10;
    const push = state.pos.clone().sub(rivalMesh.position).normalize().multiplyScalar(-(act.pushback?.base || 5) * 0.16);
    rivalMesh.position.add(push);
    hitstop.trigger(act.hitstop?.value || 5, kind === "heavy_strike" ? 0.55 : 0.28);
    audio.playHit(kind === "heavy_strike");
    if (state.rivalHp <= 0) {
      state.rivalHp = GAME_RULES.player?.max_hp?.base || 100;
      state.combo++;
    }
  }
}

function triggerInteract() {
  const reach = GAME_RULES.player?.reach?.base || 2.8;
  for (const b of beacons) {
    if (state.pos.distanceTo(b.position) <= reach + 1.2) {
      b.userData.lit = !b.userData.lit;
      state.interacted++;
      state.score += GAME_RULES.player?.score_per_goal?.base || 100;
      hitstop.trigger(2, 0.15);
      audio.playCollect();
      break;
    }
  }
}

// 7. Fixed-Step Simulation (60 Hz)
function simulateStep(dt) {
  if (state.paused) return;
  state.elapsed += dt;
  state.dashCooldown = Math.max(0, state.dashCooldown - dt);
  state.attackTimer = Math.max(0, state.attackTimer - dt);
  state.guarding = keys.has("ShiftLeft") || keys.has("ShiftRight");

  let ix = 0;
  let iz = 0;
  if (keys.has("KeyW") || keys.has("ArrowUp")) iz -= 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) iz += 1;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) ix -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) ix += 1;
  const len = Math.hypot(ix, iz);
  if (len > 0) {
    ix /= len;
    iz /= len;
    const targetYaw = Math.atan2(ix, iz);
    const diff = Math.atan2(Math.sin(targetYaw - state.yaw), Math.cos(targetYaw - state.yaw));
    state.yaw += diff * clamp(dt * 12, 0, 1);
  }

  const speed = tweaks.values.moveSpeed * (state.guarding ? 0.55 : 1);
  state.vel.x = dampExp(state.vel.x, ix * speed, 9, dt);
  state.vel.z = dampExp(state.vel.z, iz * speed, 9, dt);
  state.pos.x += state.vel.x * dt;
  state.pos.z += state.vel.z * dt;

  // Keep cleanly inside sculpted arena ring
  const distFromCenter = Math.hypot(state.pos.x, state.pos.z);
  const maxR = arenaRadius - 1.4;
  if (distFromCenter > maxR) {
    const scale = maxR / distFromCenter;
    state.pos.x *= scale;
    state.pos.z *= scale;
  }

  // Arena beacon collection loop
  if (TEMPLATE === "arena_action") {
    state.comboTimer = Math.max(0, state.comboTimer - dt);
    if (state.comboTimer === 0) state.combo = 1;
    for (const b of beacons) {
      if (state.pos.distanceTo(b.position) < 1.9) {
        const pts = Math.round((GAME_RULES.player?.score_per_goal?.base || 150) * state.combo);
        state.score += pts;
        state.combo = Math.min(8, state.combo + 1);
        state.comboTimer = 4.5;
        const nextAngle = rng.range(0, Math.PI * 2);
        const nextRad = rng.range(3.2, arenaRadius - 3.2);
        b.position.set(Math.cos(nextAngle) * nextRad, 0, Math.sin(nextAngle) * nextRad);
        hitstop.trigger(3, 0.34);
        audio.playCollect();
      }
    }
  }

  // Rival sparring construct movement in duel_combat
  if (TEMPLATE === "duel_combat" && rivalMesh) {
    const toHero = state.pos.clone().sub(rivalMesh.position);
    const dHero = toHero.length();
    if (dHero > 2.6) {
      toHero.normalize();
      rivalMesh.position.x += toHero.x * 3.2 * dt;
      rivalMesh.position.z += toHero.z * 3.2 * dt;
    }
    rivalMesh.rotation.y = Math.atan2(state.pos.x - rivalMesh.position.x, state.pos.z - rivalMesh.position.z);
  }

  // 3D Platformer vertical physics: gravity, coyote time, jump buffering & double jump
  if (TEMPLATE === "platformer_3d") {
    const grav = GAME_RULES.physics?.gravity?.base || 28;
    const jumpVel = GAME_RULES.player?.jump_velocity?.base || 12.2;
    state.coyoteTimer = state.grounded ? (GAME_RULES.player?.coyote_time?.base || 0.12) : Math.max(0, state.coyoteTimer - dt);
    state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - dt);

    if (state.jumpBufferTimer > 0 && (state.coyoteTimer > 0 || state.jumpsLeft > 0)) {
      state.vel.y = jumpVel;
      state.grounded = false;
      state.coyoteTimer = 0;
      state.jumpBufferTimer = 0;
      state.jumpsLeft = Math.max(0, state.jumpsLeft - 1);
      audio.playDash();
    }

    state.vel.y -= grav * dt;
    state.pos.y += state.vel.y * dt;
    let landedY = 0;
    let supported = state.pos.y <= 0;

    for (const p of platforms) {
      if (p.moveAmp > 0) {
        p.x = p.baseX + Math.sin(state.elapsed * 1.4) * p.moveAmp;
        p.mesh.position.x = p.x;
      }
      const d = Math.hypot(state.pos.x - p.x, state.pos.z - p.z);
      if (d <= p.r && state.pos.y <= p.y + 0.15 && state.pos.y >= p.y - 0.65 && state.vel.y <= 0) {
        landedY = Math.max(landedY, p.y);
        supported = true;
      }
    }
    if (supported && state.vel.y <= 0) {
      state.pos.y = landedY;
      state.vel.y = 0;
      state.grounded = true;
      state.jumpsLeft = 2;
    } else {
      state.grounded = false;
    }
    for (const b of beacons) {
      if (state.pos.distanceTo(b.position) < 1.9) {
        state.score += GAME_RULES.player?.score_per_goal?.base || 250;
        state.combo++;
        state.pos.set(0, 0, 0);
        hitstop.trigger(4, 0.35);
        audio.playCollect();
      }
    }
  }

  // Top-down roguelite bolts & sentinel drone waves
  if (TEMPLATE === "topdown_roguelite") {
    state.fireCooldown = Math.max(0, state.fireCooldown - dt);
    state.yaw = Math.atan2(state.aimX, state.aimZ);
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.z += p.vz * dt;
      p.life -= dt;
      let hit = false;
      for (const d of drones) {
        if (d.position.distanceTo(p.mesh.position) < 1.15) {
          d.userData.hp -= 25;
          d.position.x += p.vx * 0.04;
          d.position.z += p.vz * 0.04;
          hitstop.trigger(2, 0.2);
          audio.playHit(false);
          hit = true;
          if (d.userData.hp <= 0) {
            state.score += 100;
            const a = rng.range(0, Math.PI * 2);
            d.position.set(Math.cos(a) * (arenaRadius - 2.4), 0, Math.sin(a) * (arenaRadius - 2.4));
            d.userData.hp = 50 + state.wave * 10;
            state.combo++;
          }
          break;
        }
      }
      if (hit || p.life <= 0) {
        scene.remove(p.mesh);
        projectiles.splice(i, 1);
      }
    }
    for (const d of drones) {
      const toHero = state.pos.clone().sub(d.position);
      const dist = toHero.length();
      if (dist > 1.2) {
        toHero.normalize();
        d.position.x += toHero.x * 3.1 * dt;
        d.position.z += toHero.z * 3.1 * dt;
      }
      d.rotation.y += dt * 1.8;
    }
  }
}

// 8. Render Loop + Live Telemetry & Zero-Bloc Audit Hook
let lastTime = performance.now();
let frames = 0;
let fps = 60;
let fpsAccum = 0;

function renderFrame(now) {
  requestAnimationFrame(renderFrame);
  const rawDt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  frames++;
  fpsAccum += rawDt;
  if (fpsAccum >= 0.5) {
    fps = Math.round(frames / fpsAccum);
    frames = 0;
    fpsAccum = 0;
  }

  const hs = hitstop.step(rawDt);
  if (!hs.frozen) {
    fixedStep.advance(rawDt, simulateStep);
  }

  // Sync visual meshes
  heroMesh.position.set(
    state.pos.x,
    TEMPLATE === "platformer_3d" ? state.pos.y : (TEMPLATE === "arena_action" ? Math.sin(state.elapsed * 4.5) * 0.08 : 0),
    state.pos.z
  );
  heroMesh.rotation.y = state.yaw;
  if (heroMesh.userData.weaponPivot) {
    heroMesh.userData.weaponPivot.rotation.x = state.attackTimer > 0 ? -Math.sin(state.attackTimer * 20) * 1.15 : 0;
  }

  for (const b of beacons) {
    if (b.userData.crystal) {
      b.userData.crystal.rotation.y += rawDt * (b.userData.lit ? 3.2 : 1.4);
      b.userData.crystal.position.y = 1.15 + Math.sin(state.elapsed * 3 + b.position.x) * 0.14;
    }
    if (b.userData.ring) {
      b.userData.ring.rotation.z += rawDt * 1.1;
    }
  }

  // Spring-damped follow camera + trauma micro-shake
  camXSpring.omega = camZSpring.omega = tweaks.values.cameraSpring;
  const targetCamX = state.pos.x * 0.72;
  const targetCamZ = state.pos.z * 0.72 + (GAME_RULES.camera?.camera_distance?.base || 11);
  const camX = camXSpring.step(targetCamX, rawDt);
  const camZ = camZSpring.step(targetCamZ, rawDt);
  const shakeX = (Math.sin(now * 0.07) * 0.35) * hs.shake;
  const shakeY = (Math.cos(now * 0.09) * 0.25) * hs.shake;
  camera.position.set(camX + shakeX, (GAME_RULES.camera?.camera_height?.base || 6.2) + shakeY, camZ);
  camera.lookAt(state.pos.x * 0.55, 0.9, state.pos.z * 0.55);

  renderer.render(scene, camera);

  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    try { localStorage.setItem("zerobloc_best_" + TEMPLATE, String(state.bestScore)); } catch {}
  }

  if (hudMetric) {
    if (TEMPLATE === "duel_combat") {
      hudMetric.textContent = \`HP \${state.playerHp} · RIVAL \${state.rivalHp} · BEST \${state.bestScore} · \${fps} FPS\`;
    } else if (TEMPLATE === "cozy_sandbox") {
      hudMetric.textContent = \`RELICS \${state.interacted} · SCORE \${state.score} · \${fps} FPS\`;
    } else {
      hudMetric.textContent = \`SCORE \${state.score} · BEST \${state.bestScore} · x\${state.combo} · \${fps} FPS\`;
    }
  }
}

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Expose clean diagnostic & Zero-Bloc audit hooks for zerobloc_audit_game / zerobloc_playtest_session
window.__ZEROBLOC_AUDIT__ = () => auditSceneQuality(scene, renderer);
window.__ZEROBLOC_STATE__ = () => ({
  template: TEMPLATE,
  universe: tweaks.values.universe,
  paused: state.paused,
  score: state.score,
  bestScore: state.bestScore,
  combo: state.combo,
  playerPos: { x: Number(state.pos.x.toFixed(2)), z: Number(state.pos.z.toFixed(2)) },
  playerHp: state.playerHp,
  rivalHp: state.rivalHp,
  fps
});

if (hudHint) {
  hudHint.textContent = TEMPLATE === "duel_combat"
    ? "WASD Move · J Light · K Heavy · L Dash · Esc Pause · R Restart · F2 Tweaks"
    : TEMPLATE === "cozy_sandbox"
      ? "WASD Walk · E / Space Interact · Esc Pause · R Restart · F2 Tweaks"
      : TEMPLATE === "platformer_3d"
        ? "WASD Move · Space Jump / Double Jump · Esc Pause · R Restart · F2 Tweaks"
        : TEMPLATE === "topdown_roguelite"
          ? "WASD Move · Click / J Fire · Space Dash · Esc Pause · R Restart · F2 Tweaks"
          : "WASD Move · Space Dash · Esc Pause · R Restart · F2 Tweaks";
}

requestAnimationFrame(renderFrame);
`;
}

function buildIndexHtml({ title, universePreset, template = "arena_action" }) {
  const actionLabel = template === "platformer_3d" ? "JUMP" : template === "cozy_sandbox" ? "USE" : "DASH";
  const showFireBtn = template === "duel_combat" || template === "topdown_roguelite";
  const fireLabel = template === "duel_combat" ? "HIT" : "FIRE";
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
  <title>${title} — Built with ZeroBloc by NEANT TV</title>
  <style>
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: ${universePreset.palette.bg}; color: ${universePreset.palette.text}; font-family: Inter, system-ui, sans-serif; }
    #game-canvas { position: fixed; inset: 0; width: 100vw; height: 100vh; display: block; }
    .hud-bar { position: fixed; top: 12px; left: 14px; right: 14px; display: flex; justify-content: space-between; align-items: center; gap: 8px; pointer-events: none; z-index: 20; }
    .hud-title { font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; font-size: 13px; color: #fff; text-shadow: 0 2px 10px rgba(0,0,0,0.7); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .hud-metric { font-family: ui-monospace, Consolas, monospace; font-size: 12px; color: ${universePreset.palette.accent}; background: rgba(7,7,9,0.78); border: 1px solid rgba(255,215,0,0.28); padding: 6px 10px; border-radius: 8px; white-space: nowrap; }
    .hud-actions { display: flex; gap: 6px; align-items: center; pointer-events: auto; }
    .hud-btn { background: rgba(16,18,24,0.86); color: #fff; border: 1px solid rgba(255,255,255,0.18); border-radius: 8px; padding: 6px 10px; font-size: 12px; font-weight: 600; cursor: pointer; }
    .hud-btn:hover { border-color: ${universePreset.palette.accent}; color: ${universePreset.palette.accent}; }
    .hud-hint { position: fixed; bottom: 12px; left: 50%; transform: translateX(-50%); max-width: calc(100vw - 24px); overflow: hidden; text-overflow: ellipsis; background: rgba(7,7,9,0.76); color: #cbd5e1; font-size: 12px; padding: 6px 12px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.12); z-index: 20; white-space: nowrap; }
    .pause-overlay { position: fixed; inset: 0; display: none; align-items: center; justify-content: center; background: rgba(7,7,9,0.74); backdrop-filter: blur(6px); z-index: 40; padding: 16px; }
    .pause-overlay.open { display: flex; }
    .pause-card { background: #101016; border: 1px solid rgba(255,215,0,0.34); border-radius: 14px; padding: 24px 28px; text-align: center; max-width: 340px; width: 100%; }
    .pause-card h2 { margin: 0 0 8px; font-size: 20px; color: #fff; }
    .pause-card p { margin: 0 0 16px; color: #cbd5e1; font-size: 13px; }
    .pause-card button { background: #ffd700; color: #070709; border: 0; border-radius: 8px; padding: 9px 18px; font-weight: 800; cursor: pointer; }
    .touch-controls { position: fixed; left: 14px; right: 14px; bottom: 48px; display: none; justify-content: space-between; align-items: flex-end; pointer-events: none; z-index: 30; }
    .touch-dpad { display: grid; grid-template-columns: repeat(3, 46px); gap: 6px; pointer-events: auto; }
    .touch-act { display: flex; gap: 10px; pointer-events: auto; }
    .touch-btn { width: 46px; height: 46px; border-radius: 12px; border: 1px solid rgba(255,215,0,0.4); background: rgba(7,7,9,0.72); color: #fff; font-weight: 800; font-size: 14px; touch-action: none; user-select: none; }
    .touch-btn.primary { width: 64px; height: 56px; border-radius: 16px; background: rgba(245,158,11,0.28); color: #ffd700; font-size: 12px; }
    @media (max-width: 820px), (pointer: coarse) { .touch-controls { display: flex; } .hud-hint { font-size: 11px; } .hud-title { display: none; } }
  </style>
  <script type="importmap">
  {
    "imports": {
      "three": "https://cdn.jsdelivr.net/npm/three@0.174.0/build/three.module.js"
    }
  }
  </script>
</head>
<body>
  <canvas id="game-canvas"></canvas>
  <header class="hud-bar">
    <div class="hud-title">${title}</div>
    <div class="hud-actions">
      <div id="hud-metric" class="hud-metric">BOOTING…</div>
      <button id="btn-pause" class="hud-btn" type="button">Pause</button>
      <button id="btn-restart" class="hud-btn" type="button">Reset</button>
      <button id="btn-tweaks" class="hud-btn" type="button">F2</button>
    </div>
  </header>
  <div id="pause-overlay" class="pause-overlay">
    <div class="pause-card">
      <h2>PAUSED</h2>
      <p>Press Esc to resume or R to restart your run.</p>
      <button id="btn-resume" type="button">Resume Game</button>
    </div>
  </div>
  <div class="touch-controls" aria-label="Touch Controls">
    <div class="touch-dpad">
      <span></span><button class="touch-btn" data-key="KeyW" type="button">▲</button><span></span>
      <button class="touch-btn" data-key="KeyA" type="button">◀</button>
      <button class="touch-btn" data-key="KeyS" type="button">▼</button>
      <button class="touch-btn" data-key="KeyD" type="button">▶</button>
    </div>
    <div class="touch-act">
      ${showFireBtn ? `<button class="touch-btn primary" data-key="KeyJ" type="button">${fireLabel}</button>` : ""}
      <button class="touch-btn primary" data-key="Space" type="button">${actionLabel}</button>
    </div>
  </div>
  <div id="hud-hint" class="hud-hint">WASD Move · Space Dash · Esc Pause · R Restart · F2 Studio Tweaks</div>
  <script type="module" src="./src/game/main.js"></script>
</body>
</html>
`;
}

function buildAgentsGuide({ title, id }) {
  return `# ${title} — AI Studio Rules (ZeroBloc Standard)

This game was scaffolded with **ZeroBloc MCP by NEANT TV** (<https://neant.tv>).
Follow these engineering rules whenever extending or debugging this project with an AI coding agent:

## 1. Zero-Bloc Craft Law
- **Never** leave untextured graybox cubes (\`BoxGeometry\` + \`MeshBasicMaterial\`) in the scene.
- Reuse \`createCraftedPbrMaterial()\` in \`src/engine/materials.js\`, fetch real CC0 Poly Haven scans with \`zerobloc_pbr_search\` / \`zerobloc_pbr_fetch\`, or load polished \`.glb\` models.
- Always keep \`window.__ZEROBLOC_AUDIT__()\` passing (\`ok: true\`, \`rawBlocCount === 0\`, \`score >= 80\`).

## 2. Clean Architecture for Learning Developers
- Keep simulation deterministic inside \`simulateStep(dt)\` via \`FixedStepAccumulator\` (never tie movement or physics to monitor refresh rate).
- Put tuning numbers with explicit physical units (\`m\`, \`ms\`, \`f\`, \`hp\`, \`m/s\`) inside \`src/game/rules.neant\` and compile with \`zerobloc_compile_rules\`.
- Expose new feel knobs in \`createTweakStore()\` so the developer can feel changes live with \`[F2]\`.

## 3. Always Playtest Before Saying "Done"
- Run \`zerobloc_audit_game\` to verify zero console errors, non-blank rendering, and Zero-Bloc scene compliance.
- Run \`zerobloc_playtest_session\` with scripted movement/action inputs and inspect the captured screenshots before finishing a feature.

Project slug: \`${id}\`
`;
}

function buildProjectPackageJson({ id }) {
  return JSON.stringify(
    {
      name: id,
      version: "0.1.0",
      private: true,
      type: "module",
      scripts: {
        dev: "npx -y zerobloc-mcp dev .",
        validate: "npx -y zerobloc-mcp validate src/game/spec.json",
        "rules:compile": "npx -y zerobloc-mcp rules src/game/rules.neant src/game/rules.generated.js",
        audit: "npx -y zerobloc-mcp audit ."
      }
    },
    null,
    2
  ) + "\n";
}

export function scaffoldGameProject({
  name,
  targetDir = "",
  template = "arena_action",
  universe = "",
  workspaceRoot = process.cwd(),
  overwrite = false
} = {}) {
  const slug = assertSafeSlug(sanitizeSlug(name || "my-game"), "game name");
  const chosenTemplate = VALID_TEMPLATES.includes(template) ? template : "arena_action";
  const defaults = TEMPLATE_DEFAULTS[chosenTemplate];
  const universePreset = getUniversePreset(universe || defaults.universe);
  const title = String(name || slug)
    .trim()
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (m) => m.toUpperCase());

  const dest = resolveInWorkspace(targetDir || slug, workspaceRoot, { mustExist: false, allowRoot: true });

  if (fs.existsSync(dest) && fs.readdirSync(dest).length > 0 && !overwrite) {
    throw new Error(`Destination directory "${dest}" already exists and is not empty. Pass overwrite=true or pick a new folder.`);
  }

  const rulesNeant = buildRulesNeant({ id: slug, title, template: chosenTemplate });
  const compiled = compileNeantRules(rulesNeant, { fileName: "src/game/rules.neant", format: "js" });
  if (!compiled.ok) {
    throw new Error(`Internal template rules compilation failed: ${compiled.errors.join("; ")}`);
  }

  const spec = buildSpecJson({ id: slug, title, template: chosenTemplate, universePreset });
  const agentsMd = buildAgentsGuide({ title, id: slug });

  const is2D = chosenTemplate === "arcade_2d";
  const files = {
    "package.json": buildProjectPackageJson({ id: slug }),
    "index.html": is2D
      ? buildArcade2DIndexHtml({ title, universePreset })
      : buildIndexHtml({ title, universePreset, template: chosenTemplate }),
    "AGENTS.md": agentsMd,
    "CLAUDE.md": agentsMd,
    ".cursor/rules/zerobloc.mdc": `---\ndescription: ZeroBloc 3D & 2D game development guardrails\nalwaysApply: true\n---\n\n${agentsMd}`,
    "src/engine/feel.js": buildFeelModule(),
    "src/engine/universes.js": buildUniversesBrowserModule(),
    "src/engine/tweakStore.js": buildTweakStoreModule(),
    ...(is2D
      ? {}
      : {
          "src/engine/materials.js": buildMaterialsModule(),
          "src/engine/sculptedKit.js": buildSculptedKitModule(),
          "src/engine/qualityGate.js": buildQualityGateModule()
        }),
    "src/game/spec.json": JSON.stringify(spec, null, 2) + "\n",
    "src/game/rules.neant": rulesNeant,
    "src/game/rules.generated.js": compiled.code,
    "src/game/main.js": is2D
      ? buildArcade2DMainJs({ title, id: slug, universePreset })
      : buildMainGameJs({ title, template: chosenTemplate, universePreset }),
    "assets/pbr/.gitkeep": "",
    "assets/models/.gitkeep": ""
  };

  const writtenFiles = [];
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dest, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content, "utf8");
    writtenFiles.push(rel);
  }

  if (is2D) {
    writtenFiles.push(...writeArcade2DAssets(dest));
  }

  return {
    ok: true,
    id: slug,
    title,
    template: chosenTemplate,
    universe: universePreset.id,
    projectDir: dest,
    filesCreated: writtenFiles,
    rulesProofs: compiled.proofs,
    nextSteps: [
      `Run local dev server: zerobloc dev "${dest}"`,
      is2D
        ? `Design more stages with reachability proofs: zerobloc level level_02 --genre platformer --project "${dest}"`
        : `Fetch free CC0 Poly Haven textures: zerobloc pbr fetch ${universePreset.recommendedPbrScans[0]} --project "${dest}"`,
      `Run live Zero-Bloc audit: zerobloc audit "${dest}"`,
      `Export itch.io shareable ZIP: zerobloc export "${dest}"`
    ]
  };
}
