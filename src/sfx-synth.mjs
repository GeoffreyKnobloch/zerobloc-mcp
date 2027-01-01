// ============================================================================
// ZeroBloc MCP by NEANT TV — Zero-Dependency Procedural Game SFX Synthesizer
//   Generates crisp, royalty-free 44.1 kHz 16-bit PCM `.wav` game sound
//   effects straight into `assets/sfx/<name>.wav` in < 5 ms! Works in Three.js,
//   Phaser, Godot, Unity, Unreal, or any web/native engine — 100% offline.
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { assertSafeSlug, resolveInWorkspace } from "./security.mjs";

const SAMPLE_RATE = 44100;

export const SFX_PRESETS = Object.freeze({
  jump: { durationSec: 0.22, description: "Crisp rising arcade/3D jump whoosh" },
  dash: { durationSec: 0.20, description: "Airy high-speed burst dash impulse" },
  laser: { durationSec: 0.18, description: "Sci-fi descending plasma/laser bolt" },
  coin: { durationSec: 0.24, description: "Bright two-tone harmonic pickup chime" },
  hit_light: { durationSec: 0.12, description: "Snappy melee light-impact punch" },
  hit_heavy: { durationSec: 0.28, description: "Sub-bass crunch heavy impact strike" },
  explosion: { durationSec: 0.55, description: "Low-pass filtered rumble blast" },
  sword_slash: { durationSec: 0.19, description: "Metallic air-slice blade swing" },
  footstep: { durationSec: 0.09, description: "Grounded damped stone/gravel footstep" },
  powerup: { durationSec: 0.42, description: "Ascending 3-note triumph arpeggio" },
  ui_click: { durationSec: 0.06, description: "Clean tactile obsidian UI tick" },
  shield_block: { durationSec: 0.21, description: "Resonant forged-steel guard clang" }
});

export const VALID_SFX_PRESETS = Object.freeze(Object.keys(SFX_PRESETS));

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function encodeWav16Mono(samples, sampleRate = SAMPLE_RATE) {
  const numSamples = samples.length;
  const dataBytes = numSamples * 2;
  const buf = Buffer.alloc(44 + dataBytes);

  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16); // PCM chunk size
  buf.writeUInt16LE(1, 20);  // PCM format
  buf.writeUInt16LE(1, 22);  // Mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28); // Byte rate
  buf.writeUInt16LE(2, 32);  // Block align
  buf.writeUInt16LE(16, 34); // Bits per sample
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataBytes, 40);

  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  return buf;
}

export function synthesizeSfxSamples(preset = "coin", { pitchScale = 1.0, durationScale = 1.0, volume = 0.85, seed = 1337 } = {}) {
  const kind = SFX_PRESETS[preset] ? preset : "coin";
  const pScale = Math.max(0.35, Math.min(2.5, Number(pitchScale) || 1.0));
  const dScale = Math.max(0.4, Math.min(2.5, Number(durationScale) || 1.0));
  const gain = Math.max(0.1, Math.min(1.0, Number(volume) || 0.85));
  const dur = SFX_PRESETS[kind].durationSec * dScale;
  const count = Math.max(512, Math.floor(SAMPLE_RATE * dur));
  const out = new Float32Array(count);
  const rand = mulberry32(Number(seed) || 1337);

  let phase = 0;
  let phase2 = 0;
  let lp = 0;

  for (let i = 0; i < count; i++) {
    const t = i / SAMPLE_RATE;
    const u = i / count; // 0..1 progress
    const attack = Math.min(1, i / (SAMPLE_RATE * 0.004));
    const noise = rand() * 2 - 1;
    let s = 0;

    if (kind === "jump") {
      const f = (190 + 480 * Math.pow(u, 0.72)) * pScale;
      phase += (2 * Math.PI * f) / SAMPLE_RATE;
      s = (Math.sin(phase) * 0.7 + Math.sin(phase * 2) * 0.25) * Math.pow(1 - u, 1.35);
    } else if (kind === "dash") {
      const f = (140 + 520 * (1 - u)) * pScale;
      phase += (2 * Math.PI * f) / SAMPLE_RATE;
      lp += 0.14 * (noise - lp);
      s = (lp * 0.8 + Math.sin(phase) * 0.35) * Math.sin(Math.PI * Math.pow(u, 0.5)) * (1 - u * 0.45);
    } else if (kind === "laser") {
      const f = (1180 * Math.pow(0.16, u)) * pScale;
      phase += (2 * Math.PI * f) / SAMPLE_RATE;
      const saw = ((phase / Math.PI) % 2) - 1;
      s = (Math.sin(phase) * 0.55 + saw * 0.35) * Math.pow(1 - u, 1.2);
    } else if (kind === "coin") {
      const f = (u < 0.38 ? 987.77 : 1318.51) * pScale;
      phase += (2 * Math.PI * f) / SAMPLE_RATE;
      const env = u < 0.38 ? 1 - u * 0.4 : Math.pow(1 - (u - 0.38) / 0.62, 1.5);
      s = (Math.sin(phase) * 0.75 + Math.sin(phase * 2) * 0.2) * env;
    } else if (kind === "hit_light") {
      const f = (240 * Math.pow(0.25, u)) * pScale;
      phase += (2 * Math.PI * f) / SAMPLE_RATE;
      s = (Math.sin(phase) * 0.65 + noise * 0.5 * Math.pow(1 - u, 2.5)) * Math.pow(1 - u, 1.8);
    } else if (kind === "hit_heavy") {
      const f = (145 * Math.pow(0.22, u)) * pScale;
      phase += (2 * Math.PI * f) / SAMPLE_RATE;
      lp += 0.18 * (noise - lp);
      s = Math.tanh((Math.sin(phase) * 1.35 + lp * 0.9) * Math.pow(1 - u, 1.5));
    } else if (kind === "explosion") {
      const alpha = Math.max(0.015, 0.22 * (1 - u));
      lp += alpha * (noise - lp);
      const subF = 68 * Math.pow(0.35, u) * pScale;
      phase += (2 * Math.PI * subF) / SAMPLE_RATE;
      s = Math.tanh((lp * 2.2 + Math.sin(phase) * 0.65) * Math.pow(1 - u, 1.65));
    } else if (kind === "sword_slash") {
      const hp = noise - lp;
      lp += 0.24 * (noise - lp);
      const f = (780 - 440 * u) * pScale;
      phase += (2 * Math.PI * f) / SAMPLE_RATE;
      const bell = Math.sin(Math.PI * Math.pow(u, 0.65));
      s = (hp * 0.72 + Math.sin(phase) * 0.35) * bell * (1 - u * 0.3);
    } else if (kind === "footstep") {
      lp += 0.12 * (noise - lp);
      const f = (110 * Math.pow(0.4, u)) * pScale;
      phase += (2 * Math.PI * f) / SAMPLE_RATE;
      s = (lp * 0.9 + Math.sin(phase) * 0.45) * Math.pow(1 - u, 2.4);
    } else if (kind === "powerup") {
      const step = u < 0.33 ? 523.25 : u < 0.66 ? 659.25 : 1046.5;
      phase += (2 * Math.PI * step * pScale) / SAMPLE_RATE;
      phase2 += (2 * Math.PI * step * 1.5 * pScale) / SAMPLE_RATE;
      s = (Math.sin(phase) * 0.65 + Math.sin(phase2) * 0.25) * Math.pow(1 - u, 0.85);
    } else if (kind === "ui_click") {
      const f = (1450 - 650 * u) * pScale;
      phase += (2 * Math.PI * f) / SAMPLE_RATE;
      s = Math.sin(phase) * Math.pow(1 - u, 3.2);
    } else if (kind === "shield_block") {
      const f1 = 520 * pScale;
      const f2 = 795 * pScale;
      phase += (2 * Math.PI * f1) / SAMPLE_RATE;
      phase2 += (2 * Math.PI * f2) / SAMPLE_RATE;
      s = (Math.sin(phase) * 0.55 + Math.sin(phase2) * 0.35 + noise * 0.25 * Math.pow(1 - u, 4)) * Math.pow(1 - u, 1.9);
    }

    out[i] = Math.max(-0.98, Math.min(0.98, s * attack * gain));
  }

  return { samples: out, durationSec: Number((count / SAMPLE_RATE).toFixed(3)), sampleRate: SAMPLE_RATE };
}

export function generateSfxWavFile({
  preset = "coin",
  name = "",
  projectDir = ".",
  outputPath = "",
  pitchScale = 1.0,
  durationScale = 1.0,
  volume = 0.85,
  seed = 1337,
  workspaceRoot = process.cwd()
} = {}) {
  const cleanPreset = SFX_PRESETS[preset] ? preset : "coin";
  const slug = assertSafeSlug(name || cleanPreset, "sfx filename");
  const target = outputPath
    ? resolveInWorkspace(outputPath, workspaceRoot, { mustExist: false, allowRoot: false })
    : resolveInWorkspace(path.join(projectDir, "assets", "sfx", `${slug}.wav`), workspaceRoot, { mustExist: false, allowRoot: false });

  const { samples, durationSec, sampleRate } = synthesizeSfxSamples(cleanPreset, {
    pitchScale,
    durationScale,
    volume,
    seed
  });
  const wavBuf = encodeWav16Mono(samples, sampleRate);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, wavBuf);

  return {
    ok: true,
    preset: cleanPreset,
    description: SFX_PRESETS[cleanPreset].description,
    outputPath: target,
    bytes: wavBuf.length,
    sampleRate,
    durationSec,
    license: "CC0 (procedurally synthesized locally)"
  };
}

