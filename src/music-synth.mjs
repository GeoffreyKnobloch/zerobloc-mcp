// ============================================================================
// ZeroBloc MCP by NEANT TV — Offline Seamless Looping Game Music Synthesizer
//   Generates bar-aligned, click-free 44.1 kHz 16-bit PCM `.wav` BGM loops
//   (kick, snare/hat, bassline, warm pad chords, and lead arpeggio/motif)
//   completely offline with ZERO runtime dependencies!
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { assertSafeSlug, resolveInWorkspace } from "./security.mjs";

const SAMPLE_RATE = 44100;

export const MUSIC_PRESETS = Object.freeze({
  synthwave_pulse: {
    description: "Driving 118 BPM cyber/arena synthwave bass & neon arpeggio loop",
    bpm: 118,
    progression: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]], // Am F C G
    bassOctaveDrop: 24,
    arpPattern: [0, 1, 2, 1, 0, 2, 1, 2, 0, 1, 2, 1, 2, 1, 0, 1],
    drumStyle: "four_on_floor",
    leadWave: "saw"
  },
  cozy_lofi: {
    description: "Warm 84 BPM sunlit Rhodes-style major7 lo-fi workshop groove",
    bpm: 84,
    progression: [[65, 69, 72, 76], [64, 67, 71, 74], [62, 65, 69, 72], [60, 64, 67, 71]], // Fmaj7 Em7 Dm7 Cmaj7
    bassOctaveDrop: 24,
    arpPattern: [0, -1, 2, -1, 3, -1, 1, -1, 0, -1, 3, -1, 2, -1, 1, -1],
    drumStyle: "chill_brush",
    leadWave: "sine_bell"
  },
  dungeon_ambient: {
    description: "Haunting 76 BPM dark-fantasy cathedral pad & sub-bass pulse",
    bpm: 76,
    progression: [[50, 53, 57], [46, 50, 53], [48, 52, 55], [45, 48, 52]], // Dm Bb C Am
    bassOctaveDrop: 12,
    arpPattern: [0, -1, -1, 2, -1, -1, 1, -1, 0, -1, -1, 2, -1, 1, -1, -1],
    drumStyle: "deep_pulse",
    leadWave: "triangle"
  },
  arcade_hero: {
    description: "Upbeat 132 BPM retro-modern adventure platformer chiptune/FM loop",
    bpm: 132,
    progression: [[60, 64, 67], [67, 71, 74], [69, 72, 76], [65, 69, 72]], // C G Am F
    bassOctaveDrop: 24,
    arpPattern: [0, 1, 2, 1, 2, 0, 1, 2, 0, 2, 1, 0, 2, 1, 2, 0],
    drumStyle: "arcade_bounce",
    leadWave: "square"
  },
  boss_tension: {
    description: "Relentless 142 BPM E-Phrygian martial duel & boss battle ostinato",
    bpm: 142,
    progression: [[52, 55, 59], [53, 57, 60], [55, 59, 62], [53, 57, 60]], // Em F G F
    bassOctaveDrop: 12,
    arpPattern: [0, 0, 2, 1, 0, 0, 2, 0, 0, 1, 2, 1, 0, 2, 1, 0],
    drumStyle: "combat_drive",
    leadWave: "saw"
  },
  space_drift: {
    description: "Shimmering 92 BPM deep-space sci-fi synth pads & crystalline pings",
    bpm: 92,
    progression: [[60, 63, 67], [56, 60, 63], [58, 62, 65], [55, 58, 62]], // Cm Ab Bb Gm
    bassOctaveDrop: 24,
    arpPattern: [0, -1, 2, -1, -1, 1, -1, 2, 0, -1, -1, 1, -1, 2, -1, -1],
    drumStyle: "minimal_tick",
    leadWave: "sine_bell"
  }
});

export const VALID_MUSIC_PRESETS = Object.freeze(Object.keys(MUSIC_PRESETS));

function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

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
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataBytes, 40);

  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  return buf;
}

function oscSample(wave, phase) {
  const p = ((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const norm = p / (Math.PI * 2);
  if (wave === "saw") return 2 * norm - 1;
  if (wave === "square") return norm < 0.5 ? 0.72 : -0.72;
  if (wave === "triangle") return 1 - 4 * Math.abs(norm - 0.5);
  if (wave === "sine_bell") return Math.sin(p) * 0.78 + Math.sin(p * 2) * 0.22;
  return Math.sin(p);
}

export function synthesizeMusicLoop(preset = "synthwave_pulse", { bpm = 0, bars = 4, intensity = 0.8, seed = 2026 } = {}) {
  const kind = MUSIC_PRESETS[preset] ? preset : "synthwave_pulse";
  const cfg = MUSIC_PRESETS[kind];
  const tempo = bpm > 0 ? Math.max(60, Math.min(180, Number(bpm))) : cfg.bpm;
  const barCount = [4, 8, 16].includes(Number(bars)) ? Number(bars) : 4;
  const gain = Math.max(0.25, Math.min(1.0, Number(intensity) || 0.8));

  const secPerBeat = 60 / tempo;
  const secPerStep = secPerBeat / 4; // 16th-note resolution
  const totalSteps = barCount * 16;
  const totalDurationSec = totalSteps * secPerStep;
  const totalSamples = Math.floor(totalDurationSec * SAMPLE_RATE);

  const out = new Float32Array(totalSamples);
  const rand = mulberry32(Number(seed) || 2026);

  let leadPhase = 0;
  let bassPhase = 0;
  const padPhases = [0, 0, 0, 0];
  let lpLead = 0;
  let lpSnare = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / SAMPLE_RATE;
    const stepFloat = t / secPerStep;
    const stepIdx = Math.floor(stepFloat) % totalSteps;
    const stepFrac = stepFloat - Math.floor(stepFloat);
    const barIdx = Math.floor(stepIdx / 16);
    const stepInBar = stepIdx % 16;
    const chord = cfg.progression[barIdx % cfg.progression.length];

    // 1. Warm Pad Chord (continuous smooth voice-leading)
    let padMix = 0;
    const padEnv = 0.72 + 0.28 * Math.sin((t / (secPerBeat * 2)) * Math.PI);
    for (let c = 0; c < chord.length; c++) {
      const f = midiToHz(chord[c]);
      padPhases[c] += (2 * Math.PI * f) / SAMPLE_RATE;
      padMix += (Math.sin(padPhases[c]) * 0.65 + Math.sin(padPhases[c] * 2) * 0.14);
    }
    padMix = (padMix / chord.length) * 0.24 * padEnv;

    // 2. Rhythmic Bassline
    const bassMidi = chord[0] - cfg.bassOctaveDrop;
    const bassActive = cfg.drumStyle === "deep_pulse"
      ? (stepInBar % 4 === 0)
      : (stepInBar % 2 === 0);
    const bassEnv = bassActive ? Math.exp(-stepFrac * 3.8) : Math.exp(-(stepFrac + 1) * 3.8);
    bassPhase += (2 * Math.PI * midiToHz(bassMidi)) / SAMPLE_RATE;
    const bassSig = (Math.sin(bassPhase) * 0.72 + oscSample("triangle", bassPhase * 2) * 0.25) * 0.34 * bassEnv;

    // 3. Lead Arpeggio / Motif with soft low-pass smoothing
    const arpIdx = cfg.arpPattern[stepInBar % cfg.arpPattern.length];
    let leadSig = 0;
    if (arpIdx >= 0) {
      const noteMidi = chord[arpIdx % chord.length] + 12 + (barIdx % 2 === 1 && stepInBar === 12 ? 2 : 0);
      leadPhase += (2 * Math.PI * midiToHz(noteMidi)) / SAMPLE_RATE;
      const rawLead = oscSample(cfg.leadWave, leadPhase);
      lpLead += 0.18 * (rawLead - lpLead);
      const env = Math.min(1, stepFrac * 18) * Math.exp(-stepFrac * 3.4);
      leadSig = lpLead * 0.26 * env;
    }

    // 4. Drum Kit (Kick + Snare/Hat)
    let drumSig = 0;
    const stepTime = stepFrac * secPerStep;
    const hasKick =
      (cfg.drumStyle === "four_on_floor" && stepInBar % 4 === 0) ||
      (cfg.drumStyle === "combat_drive" && (stepInBar % 4 === 0 || stepInBar === 10 || stepInBar === 14)) ||
      (cfg.drumStyle === "arcade_bounce" && (stepInBar === 0 || stepInBar === 6 || stepInBar === 8 || stepInBar === 14)) ||
      (cfg.drumStyle === "chill_brush" && (stepInBar === 0 || stepInBar === 10)) ||
      (cfg.drumStyle === "deep_pulse" && stepInBar === 0);

    if (hasKick && stepTime < 0.16) {
      const kEnv = Math.exp(-stepTime * 26);
      const kFreq = 46 + 115 * Math.exp(-stepTime * 38);
      drumSig += Math.sin(2 * Math.PI * kFreq * stepTime) * kEnv * 0.42;
    }

    const hasSnare =
      (cfg.drumStyle === "four_on_floor" && (stepInBar === 4 || stepInBar === 12)) ||
      (cfg.drumStyle === "combat_drive" && (stepInBar === 4 || stepInBar === 12)) ||
      (cfg.drumStyle === "arcade_bounce" && (stepInBar === 4 || stepInBar === 12)) ||
      (cfg.drumStyle === "chill_brush" && (stepInBar === 4 || stepInBar === 12));

    const noise = rand() * 2 - 1;
    lpSnare += 0.28 * (noise - lpSnare);
    if (hasSnare && stepTime < 0.12) {
      drumSig += (noise - lpSnare * 0.5) * Math.exp(-stepTime * 32) * 0.24;
    }

    const hasHat =
      cfg.drumStyle !== "deep_pulse" &&
      (cfg.drumStyle === "minimal_tick" ? (stepInBar % 4 === 2) : (stepInBar % 2 === 1));
    if (hasHat && stepTime < 0.045) {
      drumSig += (noise - lpSnare) * Math.exp(-stepTime * 75) * 0.12;
    }

    // Smooth micro-crossfade at exact loop edges (3 ms) so loop never clicks!
    const edgeSamples = Math.min(256, Math.floor(SAMPLE_RATE * 0.004));
    let edgeGain = 1;
    if (i < edgeSamples) edgeGain = i / edgeSamples;
    else if (i > totalSamples - edgeSamples) edgeGain = (totalSamples - i) / edgeSamples;

    out[i] = Math.tanh((padMix + bassSig + leadSig + drumSig * gain) * 1.15) * 0.85 * edgeGain;
  }

  return {
    preset: kind,
    bpm: tempo,
    bars: barCount,
    durationSec: Number(totalDurationSec.toFixed(2)),
    sampleRate: SAMPLE_RATE,
    wavBuffer: encodeWav16Mono(out, SAMPLE_RATE)
  };
}

export function generateMusicWavFile({
  preset = "synthwave_pulse",
  name = "",
  projectDir = ".",
  outputPath = "",
  bpm = 0,
  bars = 4,
  intensity = 0.8,
  seed = 2026,
  workspaceRoot = process.cwd()
} = {}) {
  const kind = MUSIC_PRESETS[preset] ? preset : "synthwave_pulse";
  const slug = assertSafeSlug(name || `${kind}_loop`, "music filename");
  let dest;
  if (outputPath) {
    dest = resolveInWorkspace(outputPath, workspaceRoot, { mustExist: false, allowRoot: false });
  } else {
    const absProject = resolveInWorkspace(projectDir || ".", workspaceRoot, { mustExist: false, allowRoot: true });
    dest = resolveInWorkspace(path.join(absProject, "assets", "music", `${slug}.wav`), workspaceRoot, { mustExist: false, allowRoot: false });
  }

  const synth = synthesizeMusicLoop(kind, { bpm, bars, intensity, seed });
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, synth.wavBuffer);

  return {
    ok: true,
    preset: kind,
    description: MUSIC_PRESETS[kind].description,
    filePath: dest,
    bytes: synth.wavBuffer.length,
    bpm: synth.bpm,
    bars: synth.bars,
    durationSec: synth.durationSec,
    seamlessLoop: true,
    sampleRate: synth.sampleRate,
    usageSnippet: `const bgm = new Audio('./assets/music/${path.basename(dest)}'); bgm.loop = true; bgm.volume = 0.35; /* call bgm.play() on first user gesture */`
  };
}
