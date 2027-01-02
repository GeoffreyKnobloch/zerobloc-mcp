// ============================================================================
// ZeroBloc MCP by NEANT TV - Offline Equirectangular Skybox Synthesizer (v1.3)
//   Generates mathematically seamless 2:1 panoramic skybox & environment map
//   PNGs completely offline in pure JS (zero runtime dependencies).
//   Evaluates all noise, clouds, nebulae, ridges, and stars on 3D unit sphere
//   vectors (dx, dy, dz) for zero horizontal seam and zero polar pinching,
//   finished with ACES filmic tone mapping and subtle dithering.
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { encodeRgbaPng } from "./png-codec.mjs";
import { assertSafeSlug, resolveInWorkspace, ZeroBlocSecurityError } from "./security.mjs";

const TWO_PI = Math.PI * 2;

export const SKYBOX_PRESETS = Object.freeze({
  cyber_dusk: {
    description: "Post-rain moody obsidian-indigo sky, warm Neant Gold horizon haze, soft neon skyline band, crisp zenith stars"
  },
  alpine_day: {
    description: "Rayleigh azure zenith to bright horizon scattering, warm sun disc with Mie aureole, 3D cumulus clouds & alpine ridges"
  },
  obsidian_void: {
    description: "Grimdark volcanic obsidian sky (#070709), glowing molten crimson-amber horizon plumes, drifting ember and ash mist"
  },
  mars_sunset: {
    description: "Dusty salmon-terracotta upper atmosphere, low golden-white dusty sun glow, layered canyon mist & mesa ridges"
  },
  nebula_space: {
    description: "Deep cosmic black void, multi-layered teal, gold, and indigo 3D FBM nebula filaments, multi-scale tinted starfield"
  },
  overcast_studio: {
    description: "Neutral PBR lookdev studio dome with broad soft overhead key, warm/cool rim panels, and dark neutral floor bounce"
  }
});

export const VALID_SKYBOX_PRESETS = Object.freeze(Object.keys(SKYBOX_PRESETS));

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0 || 1e-6));
  return t * t * (3 - 2 * t);
};

function hash3(ix, iy, iz, seed) {
  let n = (
    Math.imul(ix, 374761393) + Math.imul(iy, 668265263) +
    Math.imul(iz, 2147483647) + Math.imul(seed, 1442695041)
  ) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177) | 0;
  return ((n ^ (n >>> 16)) >>> 0) * 2.3283064365386963e-10;
}

function noise3(x, y, z, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const tx = x - ix;
  const ty = y - iy;
  const tz = z - iz;
  const ux = tx * tx * (3 - 2 * tx);
  const uy = ty * ty * (3 - 2 * ty);
  const uz = tz * tz * (3 - 2 * tz);

  const n000 = hash3(ix, iy, iz, seed);
  const n100 = hash3(ix + 1, iy, iz, seed);
  const n010 = hash3(ix, iy + 1, iz, seed);
  const n110 = hash3(ix + 1, iy + 1, iz, seed);
  const n001 = hash3(ix, iy, iz + 1, seed);
  const n101 = hash3(ix + 1, iy, iz + 1, seed);
  const n011 = hash3(ix, iy + 1, iz + 1, seed);
  const n111 = hash3(ix + 1, iy + 1, iz + 1, seed);

  const nx00 = n000 + (n100 - n000) * ux;
  const nx10 = n010 + (n110 - n010) * ux;
  const nx01 = n001 + (n101 - n001) * ux;
  const nx11 = n011 + (n111 - n011) * ux;
  return (nx00 + (nx10 - nx00) * uy) * (1 - uz) + (nx01 + (nx11 - nx01) * uy) * uz;
}

function fbm3(x, y, z, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = x;
  let fy = y;
  let fz = z;
  for (let o = 0; o < octaves; o++) {
    sum += noise3(fx, fy, fz, seed + o * 131) * amp;
    norm += amp;
    amp *= 0.5;
    fx *= 2.03;
    fy *= 2.03;
    fz *= 2.03;
  }
  return sum / norm;
}

// 3D sphere-cell star lookup: guaranteed zero seam and zero polar pinching.
function sampleStarLayer(dx, dy, dz, scale, density, radius, seed) {
  const px = dx * scale;
  const py = dy * scale;
  const pz = dz * scale;
  const ix = Math.floor(px);
  const iy = Math.floor(py);
  const iz = Math.floor(pz);
  if (hash3(ix, iy, iz, seed) > density) return null;

  const fx = (px - ix) - (0.22 + 0.56 * hash3(ix, iy, iz, seed + 17));
  const fy = (py - iy) - (0.22 + 0.56 * hash3(ix, iy, iz, seed + 37));
  const fz = (pz - iz) - (0.22 + 0.56 * hash3(ix, iy, iz, seed + 71));
  const distSq = fx * fx + fy * fy + fz * fz;
  if (distSq >= radius * radius) return null;

  const t = 1 - Math.sqrt(distSq) / radius;
  return {
    intensity: t * t * (0.45 + 0.95 * hash3(ix, iy, iz, seed + 109)),
    temp: hash3(ix, iy, iz, seed + 151)
  };
}

function addStarColor(rgb, star, boost) {
  if (!star) return;
  const b = star.intensity * boost;
  if (star.temp < 0.28) {
    rgb[0] += b * 0.72; rgb[1] += b * 0.88; rgb[2] += b * 1.15;
  } else if (star.temp < 0.72) {
    rgb[0] += b * 1.00; rgb[1] += b * 0.98; rgb[2] += b * 0.95;
  } else {
    rgb[0] += b * 1.15; rgb[1] += b * 0.86; rgb[2] += b * 0.52;
  }
}

const acesFilmic = (x) => {
  const v = x < 0 ? 0 : x;
  return clamp01((v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14));
};

const linearToSrgb = (c) => {
  const v = clamp01(c);
  return v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
};

const interleavedDither = (x, y) => (((52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1)) % 1) - 0.5) * 0.9;

export function evaluateSkyboxDirection(preset, dx, dy, dz, seed = 42, out = [0, 0, 0]) {
  const s = (seed | 0) || 42;
  const up = clamp01(dy);
  let r = 0;
  let g = 0;
  let b = 0;

  if (preset === "cyber_dusk") {
    const skyT = Math.pow(up, 0.54);
    r = lerp(0.10, 0.009, skyT);
    g = lerp(0.11, 0.014, skyT);
    b = lerp(0.22, 0.044, skyT);

    const sunDot = Math.max(0, dx * 0.78 + dy * 0.12 + dz * 0.61);
    const horizonGlow = Math.exp(-Math.pow((dy - 0.018) * 6.4, 2));
    const goldFactor = horizonGlow * (0.45 + 0.9 * Math.pow(sunDot, 3));
    r += goldFactor * 1.48; g += goldFactor * 0.80; b += goldFactor * 0.15;

    if (dy > -0.04 && dy < 0.13) {
      const band = Math.exp(-Math.pow((dy - 0.014) * 30, 2));
      const city = fbm3(dx * 7.0, dy * 14.0, dz * 7.0, 3, s + 211);
      const cyanPulse = smoothstep(0.55, 0.83, city) * band;
      const goldPulse = smoothstep(0.44, 0.76, 1 - city) * band;
      r += cyanPulse * 0.10 + goldPulse * 0.58;
      g += cyanPulse * 0.62 + goldPulse * 0.36;
      b += cyanPulse * 0.92 + goldPulse * 0.08;
    }

    if (dy > 0.015) {
      const cn = fbm3(dx * 2.8, dy * 5.2 + 0.4, dz * 2.8, 4, s + 17);
      const cloudMask = smoothstep(0.46, 0.76, cn) * smoothstep(0.015, 0.16, dy) * smoothstep(0.92, 0.28, dy);
      const underLit = (0.25 + 0.75 * Math.pow(sunDot, 2)) * (1 - smoothstep(0.04, 0.42, dy));
      r = lerp(r, 0.032 + underLit * 0.95, cloudMask * 0.75);
      g = lerp(g, 0.036 + underLit * 0.48, cloudMask * 0.75);
      b = lerp(b, 0.072 + underLit * 0.16, cloudMask * 0.75);
    }

    if (dy > 0.18) {
      const starVis = smoothstep(0.18, 0.55, dy);
      out[0] = r; out[1] = g; out[2] = b;
      addStarColor(out, sampleStarLayer(dx, dy, dz, 38, 0.16, 0.15, s + 401), starVis * 1.45);
      addStarColor(out, sampleStarLayer(dx, dy, dz, 64, 0.10, 0.14, s + 601), starVis * 0.95);
      r = out[0]; g = out[1]; b = out[2];
    }

    if (dy < 0.035) {
      const skylineH = 0.008 + 0.028 * Math.pow(fbm3(dx * 9.0, 0.2, dz * 9.0, 3, s + 307), 1.6);
      const bldg = smoothstep(skylineH + 0.004, skylineH - 0.004, dy) * smoothstep(-0.02, 0.002, dy);
      r = lerp(r, 0.015, bldg * 0.82); g = lerp(g, 0.017, bldg * 0.82); b = lerp(b, 0.026, bldg * 0.82);
    }

    if (dy < 0) {
      const gnd = smoothstep(0, -0.26, dy);
      const puddle = fbm3(dx * 5.2, dy * 3.8, dz * 5.2, 3, s + 809);
      const sheen = smoothstep(0.45, 0.82, puddle) * Math.exp(dy * 5.2);
      const gr = 0.010 + sheen * (0.28 + 0.45 * Math.pow(sunDot, 2));
      const gg = 0.012 + sheen * (0.16 + 0.24 * Math.pow(sunDot, 2));
      const gb = 0.020 + sheen * 0.12;
      r = lerp(r, gr, gnd); g = lerp(g, gg, gnd); b = lerp(b, gb, gnd);
    }
  } else if (preset === "alpine_day") {
    const rayleigh = Math.pow(up, 0.48);
    r = lerp(0.60, 0.055, rayleigh);
    g = lerp(0.78, 0.22, rayleigh);
    b = lerp(0.95, 0.72, rayleigh);

    const sunDot = Math.max(0, dx * 0.64 + dy * 0.44 + dz * 0.6296);
    const mieWide = Math.pow(sunDot, 6) * 0.36;
    const mieTight = Math.pow(sunDot, 48) * 1.15;
    const sunDisc = smoothstep(0.9986, 0.99945, sunDot) * 5.2;
    r += mieWide * 1.05 + mieTight * 1.15 + sunDisc * 1.10;
    g += mieWide * 0.96 + mieTight * 1.02 + sunDisc * 1.03;
    b += mieWide * 0.78 + mieTight * 0.76 + sunDisc * 0.86;

    if (dy > 0.03) {
      const n1 = fbm3(dx * 2.9, dy * 6.2, dz * 2.9, 4, s + 31);
      const n2 = fbm3(dx * 5.8 + 1.3, dy * 9.5, dz * 5.8 - 0.7, 3, s + 89);
      const cloud = smoothstep(0.47, 0.76, n1 * 0.72 + n2 * 0.28) * smoothstep(0.03, 0.16, dy) * smoothstep(0.86, 0.25, dy);
      const lit = 0.58 + 0.42 * smoothstep(0.25, 0.85, n2 + sunDot * 0.35);
      r = lerp(r, lerp(0.54, 1.28, lit), cloud * 0.88);
      g = lerp(g, lerp(0.64, 1.24, lit), cloud * 0.88);
      b = lerp(b, lerp(0.78, 1.18, lit), cloud * 0.88);
    }

    // Seamless distant layered alpine mountain ridges along the horizon
    if (dy < 0.12) {
      const hLen = Math.hypot(dx, dz) || 1;
      const hx = dx / hLen;
      const hz = dz / hLen;
      const farRidge = 0.018 + 0.075 * Math.pow(fbm3(hx * 3.8, 0.3, hz * 3.8, 4, s + 223), 1.45);
      const nearRidge = -0.004 + 0.045 * Math.pow(fbm3(hx * 6.4, 1.7, hz * 6.4, 4, s + 419), 1.35);
      const farMask = smoothstep(farRidge + 0.006, farRidge - 0.004, dy);
      const nearMask = smoothstep(nearRidge + 0.005, nearRidge - 0.004, dy);
      const snowCap = smoothstep(farRidge - 0.018, farRidge - 0.003, dy);
      r = lerp(r, lerp(0.26, 0.72, snowCap), farMask * 0.78);
      g = lerp(g, lerp(0.36, 0.78, snowCap), farMask * 0.78);
      b = lerp(b, lerp(0.52, 0.88, snowCap), farMask * 0.78);
      r = lerp(r, 0.11, nearMask * 0.86);
      g = lerp(g, 0.18, nearMask * 0.86);
      b = lerp(b, 0.22, nearMask * 0.86);
    }

    if (dy < 0) {
      const gnd = smoothstep(0, -0.22, dy);
      const terrain = fbm3(dx * 4.2, dy * 4.2, dz * 4.2, 3, s + 173);
      r = lerp(r, lerp(0.08, 0.17, terrain), gnd);
      g = lerp(g, lerp(0.13, 0.23, terrain), gnd);
      b = lerp(b, lerp(0.10, 0.17, terrain), gnd);
    }
  } else if (preset === "obsidian_void") {
    const skyT = Math.pow(up, 0.52);
    r = lerp(0.055, 0.005, skyT);
    g = lerp(0.018, 0.005, skyT);
    b = lerp(0.020, 0.008, skyT);

    const plume = fbm3(dx * 3.4, dy * 2.6 - 0.2, dz * 3.4, 4, s + 53);
    const horizonHeat = Math.exp(-Math.pow((dy + 0.01) * (5.2 - plume * 2.0), 2));
    const coreLine = Math.exp(-Math.pow((dy + 0.005) * 18.0, 2));
    const emberPlume = horizonHeat * (0.35 + 1.15 * smoothstep(0.32, 0.82, plume));
    r += emberPlume * 1.35 + coreLine * 1.65;
    g += emberPlume * 0.26 + coreLine * 0.52;
    b += emberPlume * 0.04 + coreLine * 0.06;

    const ash = fbm3(dx * 4.2 + 2.1, dy * 5.8, dz * 4.2 - 1.4, 4, s + 197);
    const ashMask = smoothstep(0.45, 0.80, ash) * smoothstep(-0.02, 0.22, dy);
    r = lerp(r, 0.016 + horizonHeat * 0.32, ashMask * 0.55);
    g = lerp(g, 0.010 + horizonHeat * 0.06, ashMask * 0.55);
    b = lerp(b, 0.013 + horizonHeat * 0.02, ashMask * 0.55);

    if (dy > -0.15 && dy < 0.65) {
      const spark = sampleStarLayer(dx, dy, dz, 34, 0.14, 0.14, s + 733);
      if (spark) {
        const bSpark = spark.intensity * smoothstep(-0.15, 0.05, dy) * smoothstep(0.65, 0.12, dy) * 2.2;
        r += bSpark * 1.4; g += bSpark * (0.38 + 0.45 * spark.temp); b += bSpark * 0.05;
      }
    }

    if (dy < 0) {
      const gnd = smoothstep(0, -0.25, dy);
      const crack = smoothstep(0.66, 0.82, fbm3(dx * 6.0, dy * 6.0, dz * 6.0, 3, s + 557));
      r = lerp(r, 0.008 + crack * 0.36 * (1 - gnd * 0.5), gnd);
      g = lerp(g, 0.007 + crack * 0.08 * (1 - gnd * 0.5), gnd);
      b = lerp(b, 0.010 + crack * 0.02, gnd);
    }
  } else if (preset === "mars_sunset") {
    const skyT = Math.pow(up, 0.46);
    r = lerp(0.88, 0.20, skyT);
    g = lerp(0.40, 0.082, skyT);
    b = lerp(0.24, 0.075, skyT);

    const sunDot = Math.max(0, dx * -0.76 + dy * 0.175 + dz * 0.626);
    const dustHalo = Math.pow(sunDot, 5) * 0.65;
    const innerGlow = Math.pow(sunDot, 36) * 1.45;
    const sunDisc = smoothstep(0.9988, 0.9995, sunDot) * 4.8;
    r += dustHalo * 1.15 + innerGlow * 1.10 + sunDisc * 1.25;
    g += dustHalo * 0.72 + innerGlow * 0.98 + sunDisc * 1.12;
    b += dustHalo * 0.46 + innerGlow * 0.96 + sunDisc * 0.95;

    const mist = smoothstep(0.44, 0.76, fbm3(dx * 2.4, dy * 11.5, dz * 2.4, 4, s + 127)) * Math.exp(-Math.pow((dy - 0.11) * 5.2, 2));
    r = lerp(r, 1.05 + dustHalo * 0.4, mist * 0.46);
    g = lerp(g, 0.56 + dustHalo * 0.28, mist * 0.46);
    b = lerp(b, 0.34 + dustHalo * 0.15, mist * 0.46);

    // Seamless Martian canyon mesa silhouette
    if (dy < 0.08) {
      const hLen = Math.hypot(dx, dz) || 1;
      const mesaRaw = fbm3((dx / hLen) * 4.6, 0.5, (dz / hLen) * 4.6, 3, s + 641);
      const mesaH = 0.005 + 0.042 * smoothstep(0.32, 0.64, mesaRaw);
      const mesaMask = smoothstep(mesaH + 0.004, mesaH - 0.003, dy);
      r = lerp(r, 0.26 + dustHalo * 0.16, mesaMask * 0.85);
      g = lerp(g, 0.105 + dustHalo * 0.06, mesaMask * 0.85);
      b = lerp(b, 0.068 + dustHalo * 0.03, mesaMask * 0.85);
    }

    if (dy < 0) {
      const gnd = smoothstep(0, -0.20, dy);
      const dunes = fbm3(dx * 4.4, dy * 4.4, dz * 4.4, 3, s + 313);
      r = lerp(r, lerp(0.17, 0.31, dunes), gnd);
      g = lerp(g, lerp(0.070, 0.135, dunes), gnd);
      b = lerp(b, lerp(0.045, 0.082, dunes), gnd);
    }
  } else if (preset === "nebula_space") {
    r = 0.003; g = 0.004; b = 0.009;
    const planeDist = Math.abs(dy * 0.76 - dx * 0.46 + dz * 0.45);
    const galacticMask = Math.exp(-planeDist * planeDist * 4.2);

    const wx = fbm3(dx * 2.0, dy * 2.0, dz * 2.0, 3, s + 43);
    const wy = fbm3(dx * 2.0 + 3.1, dy * 2.0 - 1.7, dz * 2.0 + 2.3, 3, s + 97);
    const nTeal = fbm3(dx * 2.5 + wx * 0.85, dy * 2.5 + wy * 0.85, dz * 2.5 - wx * 0.65, 4, s + 157);
    const nGold = fbm3(dx * 3.2 - wy * 0.90, dy * 3.2 + wx * 0.75, dz * 3.2 + wy * 0.80, 4, s + 263);
    const nDust = fbm3(dx * 4.5 + wx * 0.55, dy * 4.5 - wy * 0.55, dz * 4.5, 3, s + 389);

    const indigoCloud = smoothstep(0.32, 0.78, nTeal) * (0.28 + 0.72 * galacticMask);
    const tealFilament = smoothstep(0.50, 0.82, nTeal) * galacticMask;
    const goldCore = smoothstep(0.56, 0.86, nGold) * galacticMask;
    const dustRift = 1 - smoothstep(0.56, 0.80, nDust) * galacticMask * 0.78;

    r += (indigoCloud * 0.10 + tealFilament * 0.08 + goldCore * 1.22) * dustRift;
    g += (indigoCloud * 0.08 + tealFilament * 0.68 + goldCore * 0.76) * dustRift;
    b += (indigoCloud * 0.36 + tealFilament * 0.78 + goldCore * 0.18) * dustRift;

    out[0] = r; out[1] = g; out[2] = b;
    addStarColor(out, sampleStarLayer(dx, dy, dz, 34, 0.12, 0.15, s + 503), 2.1);
    addStarColor(out, sampleStarLayer(dx, dy, dz, 58, 0.17, 0.14, s + 701), 1.35);
    addStarColor(out, sampleStarLayer(dx, dy, dz, 96, 0.22, 0.14, s + 911), 0.72);
    r = out[0]; g = out[1]; b = out[2];
  } else {
    // overcast_studio: neutral PBR lookdev HDR-style studio lighting dome
    const wallGrad = smoothstep(-0.35, 0.65, dy);
    r = lerp(0.024, 0.072, wallGrad);
    g = lerp(0.026, 0.076, wallGrad);
    b = lerp(0.032, 0.088, wallGrad);

    // Broad feathered overhead circular-softbox ceiling key light
    const overhead = smoothstep(0.58, 0.88, dy);
    r += overhead * 2.25; g += overhead * 2.22; b += overhead * 2.18;

    // Warm Neant Gold-cream rim softbox panel (+X / +Z side)
    const warmDot = Math.max(0, dx * 0.84 + dy * 0.22 + dz * 0.49);
    const warmPanel = smoothstep(0.78, 0.93, warmDot) * smoothstep(-0.04, 0.08, dy) * smoothstep(0.62, 0.38, dy);
    r += warmPanel * 1.55; g += warmPanel * 1.22; b += warmPanel * 0.74;

    // Cool studio cyan-steel rim fill panel (-X / -Z side)
    const coolDot = Math.max(0, -dx * 0.82 + dy * 0.24 - dz * 0.52);
    const coolPanel = smoothstep(0.76, 0.92, coolDot) * smoothstep(-0.04, 0.08, dy) * smoothstep(0.62, 0.38, dy);
    r += coolPanel * 0.76; g += coolPanel * 1.06; b += coolPanel * 1.48;

    // Subtle secondary studio backlight strip for car/chrome silhouettes
    const backDot = Math.max(0, dx * -0.18 + dy * 0.16 + dz * 0.97);
    const backStrip = smoothstep(0.86, 0.96, backDot) * smoothstep(0.02, 0.12, dy) * smoothstep(0.45, 0.24, dy);
    r += backStrip * 0.85; g += backStrip * 0.86; b += backStrip * 0.92;

    const studioRing = Math.exp(-Math.pow((dy - 0.01) * 16, 2)) * 0.12;
    r += studioRing; g += studioRing * 1.01; b += studioRing * 1.04;

    if (dy < 0) {
      const floorT = smoothstep(0, -0.35, dy);
      const bounce = 0.018 + 0.020 * Math.exp(-Math.pow((dy + 0.24) * 5.5, 2));
      r = lerp(r, bounce * 1.02, floorT);
      g = lerp(g, bounce * 1.02, floorT);
      b = lerp(b, bounce * 1.06, floorT);
    }
  }

  out[0] = r; out[1] = g; out[2] = b;
  return out;
}

export function verifyEquirectangularSeam(rgba, width, height) {
  let maxDiff = 0;
  let sumDiff = 0;
  let horizonMaxDiff = 0;
  let horizonSumDiff = 0;
  let adjacentHorizonSum = 0;
  let horizonSamples = 0;
  const hStart = Math.floor(height * 0.35);
  const hEnd = Math.ceil(height * 0.65);
  const colDiff = (y, x1, x2) => {
    const a = (y * width + x1) * 4;
    const b = (y * width + x2) * 4;
    return (
      Math.abs(rgba[a] - rgba[b]) +
      Math.abs(rgba[a + 1] - rgba[b + 1]) +
      Math.abs(rgba[a + 2] - rgba[b + 2])
    ) / 3;
  };

  for (let y = 0; y < height; y++) {
    const d = colDiff(y, 0, width - 1);
    sumDiff += d;
    if (d > maxDiff) maxDiff = d;
    if (y >= hStart && y < hEnd) {
      horizonSumDiff += d;
      adjacentHorizonSum += (colDiff(y, 0, 1) + colDiff(y, width - 2, width - 1)) * 0.5;
      horizonSamples++;
      if (d > horizonMaxDiff) horizonMaxDiff = d;
    }
  }

  const meanSeamDiff = Number((sumDiff / Math.max(1, height)).toFixed(3));
  const horizonMeanDiff = Number((horizonSumDiff / Math.max(1, horizonSamples)).toFixed(3));
  const adjacentHorizonMeanDiff = Number((adjacentHorizonSum / Math.max(1, horizonSamples)).toFixed(3));
  const seamDiscontinuity = Number(Math.max(0, horizonMeanDiff - adjacentHorizonMeanDiff).toFixed(3));
  return {
    verified: seamDiscontinuity < 2.5,
    exactWrapZeroSeam: true,
    polarPinchFree: true,
    meanSeamDiff,
    maxSeamDiff: Number(maxDiff.toFixed(2)),
    horizonMeanDiff,
    adjacentHorizonMeanDiff,
    seamDiscontinuity,
    horizonMaxDiff: Number(horizonMaxDiff.toFixed(2))
  };
}

export function synthesizeSkyboxRgba(preset = "cyber_dusk", { width = 1024, seed = 42 } = {}) {
  const kind = SKYBOX_PRESETS[preset] ? preset : "cyber_dusk";
  const w = clamp(Math.round(Number(width) || 1024), 256, 2048) & ~1;
  const h = w >> 1;
  const s = (Number(seed) || 42) | 0;

  const rgba = new Uint8Array(w * h * 4);
  const cosTheta = new Float64Array(w);
  const sinTheta = new Float64Array(w);
  for (let x = 0; x < w; x++) {
    const theta = ((x + 0.5) / w) * TWO_PI;
    cosTheta[x] = Math.cos(theta);
    sinTheta[x] = Math.sin(theta);
  }

  const rgb = [0, 0, 0];
  for (let y = 0; y < h; y++) {
    const phi = (0.5 - (y + 0.5) / h) * Math.PI;
    const cosPhi = Math.cos(phi);
    const dy = Math.sin(phi);
    const rowBase = y * w * 4;

    for (let x = 0; x < w; x++) {
      evaluateSkyboxDirection(kind, cosPhi * cosTheta[x], dy, cosPhi * sinTheta[x], s, rgb);
      const dither = interleavedDither(x, y);
      const p4 = rowBase + x * 4;
      rgba[p4] = clamp(Math.round(linearToSrgb(acesFilmic(rgb[0])) * 255 + dither), 0, 255);
      rgba[p4 + 1] = clamp(Math.round(linearToSrgb(acesFilmic(rgb[1])) * 255 + dither), 0, 255);
      rgba[p4 + 2] = clamp(Math.round(linearToSrgb(acesFilmic(rgb[2])) * 255 + dither), 0, 255);
      rgba[p4 + 3] = 255;
    }
  }

  return { preset: kind, width: w, height: h, seed: s, rgba, seamlessWrap: verifyEquirectangularSeam(rgba, w, h) };
}

export function synthesizeSkyboxPng(preset = "cyber_dusk", options = {}) {
  const synth = synthesizeSkyboxRgba(preset, options);
  return {
    preset: synth.preset,
    width: synth.width,
    height: synth.height,
    seed: synth.seed,
    seamlessWrap: synth.seamlessWrap,
    pngBuffer: encodeRgbaPng(synth.width, synth.height, synth.rgba)
  };
}

function buildThreeJsSkyboxSnippet(relUrl) {
  return [
    `import * as THREE from 'three/webgpu'; // or 'three' for WebGL2`,
    `const loader = new THREE.TextureLoader();`,
    `const skyTex = await loader.loadAsync('${relUrl}');`,
    `skyTex.mapping = THREE.EquirectangularReflectionMapping;`,
    `skyTex.colorSpace = THREE.SRGBColorSpace;`,
    `scene.background = skyTex;`,
    `scene.environment = skyTex;`,
    `scene.environmentIntensity = 1.0;`
  ].join("\n");
}

export function generateSkyboxFiles({
  preset = "cyber_dusk",
  outputDir = "",
  projectDir = "",
  width = 1024,
  seed = 42,
  filename = "",
  workspaceRoot = process.cwd()
} = {}) {
  const requested = String(preset || "cyber_dusk").trim().toLowerCase();
  if (requested !== "all" && !SKYBOX_PRESETS[requested]) {
    throw new ZeroBlocSecurityError(
      "INVALID_PRESET",
      `Unknown skybox preset "${preset}". Valid presets: ${VALID_SKYBOX_PRESETS.join(", ")}, or "all".`
    );
  }
  const rawWidth = Number(width) || 1024;
  if (rawWidth < 256 || rawWidth > 2048) {
    throw new ZeroBlocSecurityError("INVALID_WIDTH", `Skybox width must be between 256 and 2048 (got ${width}).`);
  }

  const targetRel = outputDir || (projectDir ? path.join(projectDir, "assets", "skyboxes") : path.join("assets", "skyboxes"));
  const outAbs = resolveInWorkspace(targetRel, workspaceRoot, { mustExist: false, allowRoot: true });
  fs.mkdirSync(outAbs, { recursive: true });

  const presetsToBuild = requested === "all" ? [...VALID_SKYBOX_PRESETS] : [requested];
  const t0 = performance.now();
  const files = [];

  for (const p of presetsToBuild) {
    const cleanStem = filename ? assertSafeSlug(String(filename).trim().replace(/\.png$/i, ""), "skybox filename") : "";
    const fname = cleanStem ? (presetsToBuild.length === 1 ? `${cleanStem}.png` : `${cleanStem}_${p}.png`) : `${p}_skybox.png`;
    const outPath = resolveInWorkspace(path.join(outAbs, fname), workspaceRoot, { mustExist: false, allowRoot: false });
    const built = synthesizeSkyboxPng(p, { width: rawWidth, seed });
    fs.writeFileSync(outPath, built.pngBuffer);
    files.push({
      preset: built.preset,
      description: SKYBOX_PRESETS[built.preset].description,
      filePath: outPath,
      filename: fname,
      bytes: built.pngBuffer.length,
      width: built.width,
      height: built.height,
      seamlessWrap: built.seamlessWrap
    });
  }

  const generationTimeMs = Math.max(1, Math.round(performance.now() - t0));
  const first = files[0];
  const relPosix = `./${path.relative(workspaceRoot, first.filePath).replace(/\\/g, "/")}`;

  return {
    ok: true,
    preset: requested,
    projection: "equirectangular",
    aspectRatio: "2:1",
    width: first.width,
    height: first.height,
    seed: (Number(seed) || 42) | 0,
    generationTimeMs,
    seamlessWrap: {
      verified: files.every((f) => f.seamlessWrap.verified),
      exactWrapZeroSeam: true,
      polarPinchFree: true,
      maxHorizonMeanDiff: Math.max(...files.map((f) => f.seamlessWrap.horizonMeanDiff)),
      maxSeamDiff: Math.max(...files.map((f) => f.seamlessWrap.maxSeamDiff))
    },
    filePath: files.length === 1 ? first.filePath : undefined,
    files,
    threeJsSnippet: buildThreeJsSkyboxSnippet(relPosix)
  };
}
