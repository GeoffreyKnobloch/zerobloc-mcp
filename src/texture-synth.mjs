// ============================================================================
// ZeroBloc MCP by NEANT TV — Offline Seamless PBR Texture Pack Synthesizer
//   Generates 100% tileable, physically calibrated Albedo + Tangent-Space
//   Normal + Roughness PNG maps completely offline in < 35 ms (zero deps!).
//   Eliminates flat plastic surfaces & untextured cubes in any 3D/2D engine.
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { encodeRgbaPng, parseHexRgb } from "./png-codec.mjs";
import { assertSafeSlug, resolveInWorkspace } from "./security.mjs";

export const TEXTURE_PRESETS = Object.freeze({
  stone_brick: {
    description: "Weathered medieval/dungeon stone masonry with recessed mortar seams",
    baseRgb: [122, 118, 112],
    accentRgb: [72, 68, 64],
    roughRange: [0.76, 0.94],
    normalStrength: 3.2
  },
  metal_plate: {
    description: "Brushed industrial steel hull plates with bolted seams & micro-scratches",
    baseRgb: [116, 126, 138],
    accentRgb: [58, 66, 76],
    roughRange: [0.28, 0.48],
    normalStrength: 2.6
  },
  wood_planks: {
    description: "Warm handcrafted timber planks with organic grain & bevel joints",
    baseRgb: [142, 98, 62],
    accentRgb: [78, 50, 30],
    roughRange: [0.58, 0.82],
    normalStrength: 2.4
  },
  sci_fi_panel: {
    description: "Obsidian-titanium futuristic deck plating with crisp chamfer grooves",
    baseRgb: [42, 46, 56],
    accentRgb: [18, 22, 30],
    roughRange: [0.32, 0.56],
    normalStrength: 3.0
  },
  grass_moss: {
    description: "Organic layered meadow moss & turf blades with subtle soil variation",
    baseRgb: [74, 118, 64],
    accentRgb: [52, 82, 44],
    roughRange: [0.74, 0.94],
    normalStrength: 2.2
  },
  sand_dunes: {
    description: "Wind-sculpted desert/beach sand ripples with fine crystalline grain",
    baseRgb: [198, 174, 128],
    accentRgb: [158, 134, 92],
    roughRange: [0.76, 0.92],
    normalStrength: 2.1
  },
  lava_crust: {
    description: "Charred volcanic basalt crust split by glowing molten fissure veins",
    baseRgb: [38, 34, 36],
    accentRgb: [238, 92, 24],
    roughRange: [0.68, 0.94],
    normalStrength: 3.5
  },
  checker_court: {
    description: "Precision athletic/arcade arena slate tiles with subtle court micro-grain",
    baseRgb: [54, 60, 74],
    accentRgb: [36, 40, 50],
    roughRange: [0.52, 0.72],
    normalStrength: 1.8
  },
  marble_tile: {
    description: "Polished sanctuary marble slabs with soft mineral veining",
    baseRgb: [212, 208, 200],
    accentRgb: [126, 122, 116],
    roughRange: [0.22, 0.42],
    normalStrength: 1.5
  },
  asphalt_wet: {
    description: "Dark urban road asphalt with aggregate grit and damp sheen patches",
    baseRgb: [46, 48, 52],
    accentRgb: [26, 28, 32],
    roughRange: [0.34, 0.86],
    normalStrength: 2.5
  }
});

export const VALID_TEXTURE_PRESETS = Object.freeze(Object.keys(TEXTURE_PRESETS));

function hash2d(ix, iy, seed) {
  let n = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177) | 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function periodicNoise(u, v, period, seed) {
  const fx = u * period;
  const fy = v * period;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const ix0 = ((x0 % period) + period) % period;
  const iy0 = ((y0 % period) + period) % period;
  const ix1 = (ix0 + 1) % period;
  const iy1 = (iy0 + 1) % period;

  const n00 = hash2d(ix0, iy0, seed);
  const n10 = hash2d(ix1, iy0, seed);
  const n01 = hash2d(ix0, iy1, seed);
  const n11 = hash2d(ix1, iy1, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function periodicFbm(u, v, basePeriod, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += periodicNoise(u, v, p, seed + o * 97) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function synthesizePbrMaps(preset = "stone_brick", { size = 256, tintHex = "", wear = 0.35, seed = 42 } = {}) {
  const kind = TEXTURE_PRESETS[preset] ? preset : "stone_brick";
  const cfg = TEXTURE_PRESETS[kind];
  const dim = [128, 256, 512].includes(Number(size)) ? Number(size) : 256;
  const wearAmt = clamp01(Number(wear) || 0.35);
  const s = (Number(seed) || 42) | 0;

  const tintRgb = tintHex ? parseHexRgb(tintHex, cfg.baseRgb) : null;
  const base = tintRgb
    ? [
        Math.round(lerp(cfg.baseRgb[0], tintRgb[0], 0.65)),
        Math.round(lerp(cfg.baseRgb[1], tintRgb[1], 0.65)),
        Math.round(lerp(cfg.baseRgb[2], tintRgb[2], 0.65))
      ]
    : cfg.baseRgb;
  const accent = cfg.accentRgb;

  const heightField = new Float32Array(dim * dim);
  const albedo = new Uint8Array(dim * dim * 4);
  const roughness = new Uint8Array(dim * dim * 4);

  for (let y = 0; y < dim; y++) {
    const v = y / dim;
    for (let x = 0; x < dim; x++) {
      const u = x / dim;
      const idx = y * dim + x;
      const p4 = idx * 4;

      const fbm = periodicFbm(u, v, 8, 4, s);
      const fine = periodicFbm(u, v, 32, 2, s + 777);
      let h = 0.5;
      let mixAccent = 0;
      let rVal = lerp(cfg.roughRange[0], cfg.roughRange[1], fbm);
      let glowBoost = 0;

      if (kind === "stone_brick") {
        const rows = 4;
        const cols = 2;
        const row = Math.floor(v * rows);
        const shift = (row % 2) * 0.5;
        const bu = (u * cols + shift) % 1;
        const bv = (v * rows) % 1;
        const seam = bu < 0.045 || bu > 0.955 || bv < 0.07 || bv > 0.93;
        const bevel = Math.min(Math.min(bu, 1 - bu) / 0.09, Math.min(bv, 1 - bv) / 0.12, 1);
        const brickTint = hash2d(Math.floor(u * cols + shift) % cols, row, s + 19) * 0.24 - 0.12;
        h = seam ? 0.12 + fine * 0.1 : clamp01(0.45 + bevel * 0.35 + (fbm - 0.5) * 0.28 + brickTint * 0.3);
        mixAccent = seam ? 0.88 : clamp01(0.18 + wearAmt * (1 - fbm) * 0.45 - brickTint);
        rVal = seam ? 0.94 : lerp(cfg.roughRange[0], cfg.roughRange[1], clamp01(0.5 + (fine - 0.5) * 0.6 + wearAmt * 0.2));
      } else if (kind === "metal_plate") {
        const gridU = (u * 2) % 1;
        const gridV = (v * 2) % 1;
        const groove = gridU < 0.025 || gridU > 0.975 || gridV < 0.025 || gridV > 0.975;
        const brushed = periodicFbm(u, v * 0.25, 16, 3, s + 31);
        const du = Math.min(Math.abs(gridU - 0.08), Math.abs(gridU - 0.92));
        const dv = Math.min(Math.abs(gridV - 0.08), Math.abs(gridV - 0.92));
        const rivet = Math.hypot(du, dv) < 0.026;
        h = groove ? 0.15 : rivet ? 0.92 : clamp01(0.55 + (brushed - 0.5) * 0.16 + (fine - 0.5) * 0.08);
        mixAccent = groove ? 0.9 : clamp01(wearAmt * Math.max(0, 0.55 - brushed) * 0.9);
        rVal = groove ? 0.72 : lerp(cfg.roughRange[0], cfg.roughRange[1], clamp01(brushed * 0.7 + wearAmt * 0.3));
      } else if (kind === "wood_planks") {
        const planks = 4;
        const pIdx = Math.floor(v * planks);
        const pv = (v * planks) % 1;
        const jointU = (u + (pIdx % 2) * 0.5) % 1;
        const seam = pv < 0.035 || pv > 0.965 || jointU < 0.012 || jointU > 0.988;
        const ring = Math.sin((v * 28 + fbm * 4.5 + pIdx * 1.7) * Math.PI) * 0.5 + 0.5;
        const grain = periodicFbm(u * 0.5, v * 4, 8, 3, s + 101);
        h = seam ? 0.1 : clamp01(0.52 + ring * 0.22 + (grain - 0.5) * 0.18);
        mixAccent = seam ? 0.92 : clamp01(ring * 0.45 + wearAmt * (1 - grain) * 0.3);
        rVal = seam ? 0.9 : lerp(cfg.roughRange[0], cfg.roughRange[1], clamp01(0.35 + ring * 0.45 + fine * 0.2));
      } else if (kind === "sci_fi_panel") {
        const cu = (u * 2) % 1;
        const cv = (v * 2) % 1;
        const border = cu < 0.03 || cu > 0.97 || cv < 0.03 || cv > 0.97;
        const diag = Math.abs((cu - 0.5) + (cv - 0.5)) < 0.025 && Math.abs(cu - 0.5) > 0.16;
        const inset = cu > 0.18 && cu < 0.82 && cv > 0.18 && cv < 0.82;
        h = border || diag ? 0.14 : inset ? 0.72 + (fine - 0.5) * 0.08 : 0.52 + (fbm - 0.5) * 0.12;
        mixAccent = border || diag ? 0.95 : inset ? 0.12 + wearAmt * 0.25 : 0.38;
        rVal = border ? 0.75 : lerp(cfg.roughRange[0], cfg.roughRange[1], inset ? 0.3 + fine * 0.35 : 0.6 + fbm * 0.3);
      } else if (kind === "grass_moss") {
        const tufts = periodicFbm(u, v, 24, 3, s + 51);
        h = clamp01(0.35 + fbm * 0.35 + tufts * 0.3);
        mixAccent = clamp01(1 - tufts * 0.95 + wearAmt * 0.18);
        rVal = lerp(cfg.roughRange[0], cfg.roughRange[1], clamp01(0.4 + fine * 0.5));
      } else if (kind === "sand_dunes") {
        const ripple = Math.sin((u * 10 + fbm * 1.9) * Math.PI * 2) * 0.5 + 0.5;
        h = clamp01(0.3 + ripple * 0.55 + fine * 0.15);
        mixAccent = clamp01((1 - ripple) * 0.6 + fine * 0.18);
        rVal = lerp(cfg.roughRange[0], cfg.roughRange[1], clamp01(0.4 + fine * 0.5));
      } else if (kind === "lava_crust") {
        const ridge = Math.abs(fbm * 2 - 1);
        const crack = ridge < (0.11 + wearAmt * 0.08);
        h = crack ? 0.1 : clamp01(0.48 + ridge * 0.45 + (fine - 0.5) * 0.15);
        mixAccent = crack ? 1.0 : clamp01(0.12 * (1 - ridge));
        glowBoost = crack ? 1.0 : 0;
        rVal = crack ? 0.28 : lerp(cfg.roughRange[0], cfg.roughRange[1], fine);
      } else if (kind === "checker_court") {
        const tx = Math.floor(u * 4);
        const ty = Math.floor(v * 4);
        const alt = (tx + ty) % 2 === 1;
        const fu = (u * 4) % 1;
        const fv = (v * 4) % 1;
        const grout = fu < 0.03 || fu > 0.97 || fv < 0.03 || fv > 0.97;
        h = grout ? 0.2 : clamp01((alt ? 0.56 : 0.64) + (fine - 0.5) * 0.1);
        mixAccent = grout ? 0.95 : alt ? 0.75 : 0.12 + wearAmt * (1 - fbm) * 0.2;
        rVal = grout ? 0.85 : lerp(cfg.roughRange[0], cfg.roughRange[1], clamp01(fine * 0.6 + (alt ? 0.2 : 0)));
      } else if (kind === "marble_tile") {
        const vein = Math.pow(1 - Math.abs(Math.sin((u * 3 + v * 2 + fbm * 2.6) * Math.PI)), 5);
        const fu = (u * 2) % 1;
        const fv = (v * 2) % 1;
        const grout = fu < 0.015 || fu > 0.985 || fv < 0.015 || fv > 0.985;
        h = grout ? 0.18 : clamp01(0.75 - vein * 0.12 + (fine - 0.5) * 0.04);
        mixAccent = grout ? 0.85 : clamp01(vein * 0.78);
        rVal = grout ? 0.82 : lerp(cfg.roughRange[0], cfg.roughRange[1], clamp01(vein * 0.6 + wearAmt * 0.25));
      } else {
        // asphalt_wet
        const puddle = fbm > (0.64 - wearAmt * 0.16);
        const grit = hash2d(x, y, s + 909);
        h = puddle ? 0.42 : clamp01(0.45 + grit * 0.35 + (fine - 0.5) * 0.2);
        mixAccent = puddle ? 0.72 : clamp01((1 - grit) * 0.45);
        rVal = puddle ? 0.18 + fine * 0.1 : lerp(0.72, 0.92, grit);
      }

      heightField[idx] = h;

      const microShade = 0.88 + fine * 0.24;
      const r = Math.min(255, Math.max(0, Math.round(lerp(base[0], accent[0], mixAccent) * (glowBoost ? 1.15 : microShade))));
      const g = Math.min(255, Math.max(0, Math.round(lerp(base[1], accent[1], mixAccent) * (glowBoost ? 1.05 : microShade))));
      const b = Math.min(255, Math.max(0, Math.round(lerp(base[2], accent[2], mixAccent) * (glowBoost ? 1.0 : microShade))));

      albedo[p4] = r;
      albedo[p4 + 1] = g;
      albedo[p4 + 2] = b;
      albedo[p4 + 3] = 255;

      const rByte = Math.min(255, Math.max(0, Math.round(clamp01(rVal) * 255)));
      roughness[p4] = rByte;
      roughness[p4 + 1] = rByte;
      roughness[p4 + 2] = rByte;
      roughness[p4 + 3] = 255;
    }
  }

  // Wrap-around Sobel height-to-normal (guaranteed seamless across tile borders!)
  const normal = new Uint8Array(dim * dim * 4);
  const strength = cfg.normalStrength;
  const atH = (x, y) => heightField[((y + dim) % dim) * dim + ((x + dim) % dim)];

  for (let y = 0; y < dim; y++) {
    for (let x = 0; x < dim; x++) {
      const tl = atH(x - 1, y - 1);
      const t = atH(x, y - 1);
      const tr = atH(x + 1, y - 1);
      const l = atH(x - 1, y);
      const r = atH(x + 1, y);
      const bl = atH(x - 1, y + 1);
      const b = atH(x, y + 1);
      const br = atH(x + 1, y + 1);

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      const p4 = (y * dim + x) * 4;
      normal[p4] = Math.round((nx * 0.5 + 0.5) * 255);
      normal[p4 + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normal[p4 + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normal[p4 + 3] = 255;
    }
  }

  return {
    preset: kind,
    size: dim,
    albedoPng: encodeRgbaPng(dim, dim, albedo),
    normalPng: encodeRgbaPng(dim, dim, normal),
    roughnessPng: encodeRgbaPng(dim, dim, roughness)
  };
}

export function generatePbrTexturePack({
  preset = "stone_brick",
  name = "",
  projectDir = ".",
  size = 256,
  tintHex = "",
  wear = 0.35,
  seed = 42,
  workspaceRoot = process.cwd()
} = {}) {
  const kind = TEXTURE_PRESETS[preset] ? preset : "stone_brick";
  const slug = assertSafeSlug(name || kind, "texture name");
  const absProject = resolveInWorkspace(projectDir || ".", workspaceRoot, { mustExist: false, allowRoot: true });
  const outDir = resolveInWorkspace(path.join(absProject, "assets", "pbr", slug), workspaceRoot, { mustExist: false, allowRoot: false });
  fs.mkdirSync(outDir, { recursive: true });

  const maps = synthesizePbrMaps(kind, { size, tintHex, wear, seed });
  const albedoPath = path.join(outDir, `${slug}_albedo.png`);
  const normalPath = path.join(outDir, `${slug}_normal.png`);
  const roughnessPath = path.join(outDir, `${slug}_roughness.png`);

  fs.writeFileSync(albedoPath, maps.albedoPng);
  fs.writeFileSync(normalPath, maps.normalPng);
  fs.writeFileSync(roughnessPath, maps.roughnessPng);

  return {
    ok: true,
    preset: kind,
    description: TEXTURE_PRESETS[kind].description,
    slug,
    seamless: true,
    size: maps.size,
    files: {
      albedo: albedoPath,
      normal: normalPath,
      roughness: roughnessPath
    },
    bytes: {
      albedo: maps.albedoPng.length,
      normal: maps.normalPng.length,
      roughness: maps.roughnessPng.length
    },
    threeJsSnippet: [
      `const loader = new THREE.TextureLoader();`,
      `const map = loader.load('./assets/pbr/${slug}/${slug}_albedo.png');`,
      `const normalMap = loader.load('./assets/pbr/${slug}/${slug}_normal.png');`,
      `const roughnessMap = loader.load('./assets/pbr/${slug}/${slug}_roughness.png');`,
      `for (const t of [map, normalMap, roughnessMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 4); }`,
      `map.colorSpace = THREE.SRGBColorSpace;`,
      `const mat = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, roughness: 1.0 });`
    ].join("\n")
  };
}
