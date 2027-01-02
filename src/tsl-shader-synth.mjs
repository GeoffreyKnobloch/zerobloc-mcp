// ============================================================================
// ZeroBloc MCP by NEANT TV - Three.js WebGPU TSL Shader Generator (v1.3)
//   Generates 100% valid, zero-hallucination Three.js WebGPU TSL (`three/tsl`
//   + `three/webgpu`) ES module material factories completely offline.
//   Eliminates broken GLSL `onBeforeCompile` hacks in WebGPU pipelines.
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { assertSafeSlug, resolveInWorkspace, ZeroBlocSecurityError } from "./security.mjs";

export const TSL_SHADER_PRESETS = Object.freeze({
  hologram_scan: {
    description: "Animated hologram scanlines, view-angle Fresnel rim glow, and periodic glitch pulse",
    defaultColorHex: "#38bdf8",
    materialClass: "MeshStandardNodeMaterial",
    uniforms: ["uColor", "uRimColor", "uOpacity", "uSpeed", "uScanDensity", "uGlitchStrength"],
    optTypes: [["color", "string | number"], ["rimColor", "string | number"], ["opacity", "number"], ["speed", "number"], ["scanDensity", "number"], ["glitchStrength", "number"]]
  },
  stylized_water: {
    description: "Multi-wave vertex displacement (positionNode), scrolling caustic foam highlights, Fresnel edge brightening, depth blend",
    defaultColorHex: "#22d3ee",
    materialClass: "MeshPhysicalNodeMaterial",
    uniforms: ["uShallowColor", "uDeepColor", "uFoamColor", "uWaveHeight", "uWaveSpeed", "uOpacity"],
    optTypes: [["shallowColor", "string | number"], ["deepColor", "string | number"], ["foamColor", "string | number"], ["waveHeight", "number"], ["waveSpeed", "number"], ["opacity", "number"]]
  },
  triplanar_terrain: {
    description: "Slope-aware height + world-normal blending (ground, cliff rock, snow/sand cap) with zero UV stretching",
    defaultColorHex: "#4b7a44",
    materialClass: "MeshStandardNodeMaterial",
    uniforms: ["uGroundColor", "uCliffColor", "uCapColor", "uCapHeight", "uSlopeSharpness", "uDetailScale"],
    optTypes: [["groundColor", "string | number"], ["cliffColor", "string | number"], ["capColor", "string | number"], ["capHeight", "number"], ["slopeSharpness", "number"], ["detailScale", "number"]]
  },
  dissolve_burn: {
    description: "Procedural hash dissolve (alphaTestNode discard) with radiant molten gold-orange burn edge emission",
    defaultColorHex: "#f59e0b",
    materialClass: "MeshStandardNodeMaterial",
    uniforms: ["uBaseColor", "uEdgeColor", "uHotColor", "uProgress", "uEdgeWidth", "uScale", "uAutoAnimate"],
    optTypes: [["baseColor", "string | number"], ["edgeColor", "string | number"], ["hotColor", "string | number"], ["progress", "number"], ["edgeWidth", "number"], ["scale", "number"], ["autoAnimate", "number"]]
  },
  forcefield_fresnel: {
    description: "Sci-fi hex/diamond energy shield with Fresnel rim intensity, traveling ripple pulse, and energy uniform",
    defaultColorHex: "#ffd700",
    materialClass: "MeshStandardNodeMaterial",
    uniforms: ["uColor", "uCoreColor", "uEnergy", "uPulseSpeed", "uGridScale", "uOpacity"],
    optTypes: [["color", "string | number"], ["coreColor", "string | number"], ["energy", "number"], ["pulseSpeed", "number"], ["gridScale", "number"], ["opacity", "number"]]
  },
  neon_grid_floor: {
    description: "Anti-aliased procedural infinite world-space grid (positionWorld.xz) with radial fade and gold/cyan emissive lines",
    defaultColorHex: "#ffd700",
    materialClass: "MeshStandardNodeMaterial",
    uniforms: ["uBaseColor", "uLineColor", "uMinorColor", "uGridScale", "uLineWidth", "uFadeRadius", "uGlowIntensity"],
    optTypes: [["baseColor", "string | number"], ["lineColor", "string | number"], ["minorColor", "string | number"], ["gridScale", "number"], ["lineWidth", "number"], ["fadeRadius", "number"], ["glowIntensity", "number"]]
  }
});

export const VALID_TSL_PRESETS = Object.freeze(Object.keys(TSL_SHADER_PRESETS));

function normalizeHex(hex, fallback) {
  const raw = String(hex || "").trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{6}$/.test(raw)) return `#${raw.toLowerCase()}`;
  if (/^[0-9a-fA-F]{3}$/.test(raw)) return `#${raw[0]}${raw[0]}${raw[1]}${raw[1]}${raw[2]}${raw[2]}`.toLowerCase();
  return fallback;
}

function toPascalCase(slug) {
  return String(slug || "custom")
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1).toLowerCase())
    .join("");
}

function tsSignature(cfg, typescript) {
  if (!typescript) return { iface: "", param: "options = {}", ret: "", any: "" };
  const iface = [
    `export interface TslMaterialOptions {`,
    ...cfg.optTypes.map(([k, t]) => `  ${k}?: ${t};`),
    `}`,
    `export interface TslMaterialBundle {`,
    `  material: ${cfg.materialClass};`,
    `  uniforms: { ${cfg.uniforms.map((k) => `${k}: ReturnType<typeof uniform>`).join("; ")} };`,
    `}`,
    ``
  ].join("\n");
  return { iface, param: "options: TslMaterialOptions = {}", ret: ": TslMaterialBundle", any: ": any" };
}

function buildHologramScanSource(fnName, primaryHex, t) {
  return `// Generated by ZeroBloc MCP (NEANT TV) - Three.js WebGPU TSL Material: hologram_scan
import { MeshStandardNodeMaterial, Color, DoubleSide, AdditiveBlending } from 'three/webgpu';
import {
  Fn, uniform, time, positionLocal, positionWorld, normalView,
  positionViewDirection, vec3, float, mix, smoothstep, sin, dot, abs, pow, clamp, step, normalize
} from 'three/tsl';

${t.iface}export function ${fnName}(${t.param})${t.ret} {
  const uColor = uniform(new Color(options.color ?? '${primaryHex}'));
  const uRimColor = uniform(new Color(options.rimColor ?? '#ffd700'));
  const uOpacity = uniform(options.opacity ?? 0.72);
  const uSpeed = uniform(options.speed ?? 2.4);
  const uScanDensity = uniform(options.scanDensity ?? 42.0);
  const uGlitchStrength = uniform(options.glitchStrength ?? 0.08);

  const displacedPos = Fn(() => {
    const glitchGate = step(0.86, sin(time.mul(uSpeed).mul(3.7)).mul(0.5).add(0.5));
    const band = smoothstep(0.65, 0.98, sin(positionWorld.y.mul(14.0).add(time.mul(uSpeed).mul(9.0))));
    const offsetX = sin(time.mul(41.0).add(positionLocal.y.mul(19.0))).mul(uGlitchStrength).mul(glitchGate).mul(band);
    return positionLocal.add(vec3(offsetX, 0.0, 0.0));
  })();

  const fresnel = pow(clamp(float(1.0).sub(abs(dot(normalize(normalView), normalize(positionViewDirection)))), 0.0, 1.0), 2.6);
  const scanWave = sin(positionWorld.y.mul(uScanDensity).sub(time.mul(uSpeed).mul(5.0))).mul(0.5).add(0.5);
  const scanMask = mix(0.35, 1.0, smoothstep(0.2, 0.85, scanWave));
  const sweepPulse = smoothstep(0.75, 1.0, sin(positionWorld.y.mul(2.5).sub(time.mul(uSpeed).mul(1.8))).mul(0.5).add(0.5));

  const holoColor = mix(uColor, uRimColor, clamp(fresnel.mul(0.75).add(sweepPulse.mul(0.35)), 0.0, 1.0));
  const material = new MeshStandardNodeMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, roughness: 0.25, metalness: 0.0
  });
  material.positionNode = displacedPos;
  material.colorNode = holoColor.mul(0.35);
  material.emissiveNode = holoColor.mul(scanMask.add(fresnel.mul(1.35)).add(sweepPulse.mul(0.6)));
  material.opacityNode = clamp(fresnel.mul(0.85).add(0.22).mul(scanMask).mul(uOpacity), 0.0, 1.0);

  return { material, uniforms: { uColor, uRimColor, uOpacity, uSpeed, uScanDensity, uGlitchStrength } };
}
`;
}

function buildStylizedWaterSource(fnName, primaryHex, t) {
  return `// Generated by ZeroBloc MCP (NEANT TV) - Three.js WebGPU TSL Material: stylized_water
import { MeshPhysicalNodeMaterial, Color } from 'three/webgpu';
import {
  Fn, uniform, uv, time, positionLocal, positionWorld, normalView,
  positionViewDirection, vec3, float, mix, smoothstep, sin, cos, dot, abs, pow, clamp, normalize
} from 'three/tsl';

${t.iface}export function ${fnName}(${t.param})${t.ret} {
  const uShallowColor = uniform(new Color(options.shallowColor ?? '${primaryHex}'));
  const uDeepColor = uniform(new Color(options.deepColor ?? '#0b2540'));
  const uFoamColor = uniform(new Color(options.foamColor ?? '#f8fafc'));
  const uWaveHeight = uniform(options.waveHeight ?? 0.18);
  const uWaveSpeed = uniform(options.waveSpeed ?? 1.6);
  const uOpacity = uniform(options.opacity ?? 0.88);

  const waveHeightNode = Fn(() => {
    const tVal = time.mul(uWaveSpeed);
    const w1 = sin(positionLocal.x.mul(1.45).add(tVal.mul(1.35)));
    const w2 = cos(positionLocal.z.mul(1.85).sub(tVal.mul(1.1)));
    const w3 = sin(positionLocal.x.add(positionLocal.z).mul(0.95).add(tVal.mul(1.9))).mul(0.5);
    return w1.add(w2).add(w3).mul(0.36).mul(uWaveHeight);
  })();

  const causticPattern = Fn(() => {
    const p = positionWorld.xz.mul(1.15).add(uv().mul(2.0));
    const tVal = time.mul(uWaveSpeed);
    const c1 = sin(p.x.mul(3.4).add(tVal.mul(1.4))).mul(cos(p.y.mul(3.1).sub(tVal.mul(1.1))));
    const c2 = sin(p.x.sub(p.y).mul(4.8).sub(tVal.mul(1.8))).mul(cos(p.x.add(p.y).mul(2.6).add(tVal.mul(0.9))));
    return smoothstep(0.45, 0.92, abs(c1.add(c2)).mul(0.65));
  })();

  const fresnel = pow(clamp(float(1.0).sub(abs(dot(normalize(normalView), normalize(positionViewDirection)))), 0.0, 1.0), 3.0);
  const crest = smoothstep(0.25, 0.85, waveHeightNode.div(uWaveHeight.add(0.0001)).mul(0.5).add(0.5));
  const waterBase = mix(uDeepColor, uShallowColor, clamp(fresnel.mul(0.75).add(crest.mul(0.4)), 0.0, 1.0));
  const foamMask = clamp(causticPattern.mul(0.55).add(crest.mul(0.5)).add(fresnel.mul(0.25)), 0.0, 1.0);

  const material = new MeshPhysicalNodeMaterial({ transparent: true, metalness: 0.05 });
  material.positionNode = positionLocal.add(vec3(0.0, waveHeightNode, 0.0));
  material.colorNode = mix(waterBase, uFoamColor, foamMask.mul(0.65));
  material.emissiveNode = uShallowColor.mul(causticPattern.mul(0.28)).add(uFoamColor.mul(crest.mul(0.14)));
  material.roughnessNode = mix(float(0.08), float(0.42), foamMask);
  material.opacityNode = clamp(uOpacity.add(fresnel.mul(0.12)), 0.0, 1.0);

  return { material, uniforms: { uShallowColor, uDeepColor, uFoamColor, uWaveHeight, uWaveSpeed, uOpacity } };
}
`;
}

function buildTriplanarTerrainSource(fnName, primaryHex, t) {
  return `// Generated by ZeroBloc MCP (NEANT TV) - Three.js WebGPU TSL Material: triplanar_terrain
import { MeshStandardNodeMaterial, Color } from 'three/webgpu';
import {
  Fn, uniform, positionWorld, normalWorld,
  float, mix, smoothstep, sin, cos, abs, clamp, normalize
} from 'three/tsl';

${t.iface}export function ${fnName}(${t.param})${t.ret} {
  const uGroundColor = uniform(new Color(options.groundColor ?? '${primaryHex}'));
  const uCliffColor = uniform(new Color(options.cliffColor ?? '#525660'));
  const uCapColor = uniform(new Color(options.capColor ?? '#e8edf2'));
  const uCapHeight = uniform(options.capHeight ?? 8.0);
  const uSlopeSharpness = uniform(options.slopeSharpness ?? 0.62);
  const uDetailScale = uniform(options.detailScale ?? 0.45);

  const triplanarDetail = Fn(() => {
    const nAbs = abs(normalize(normalWorld));
    const wSum = nAbs.x.add(nAbs.y).add(nAbs.z).add(0.0001);
    const p = positionWorld.mul(uDetailScale);
    const bandX = sin(p.y.mul(5.2).add(cos(p.z.mul(2.1)))).mul(0.5).add(0.5);
    const bandY = sin(p.x.mul(3.1)).mul(cos(p.z.mul(3.3))).mul(0.5).add(0.5);
    const bandZ = sin(p.y.mul(5.2).add(cos(p.x.mul(2.1)))).mul(0.5).add(0.5);
    return bandX.mul(nAbs.x).add(bandY.mul(nAbs.y)).add(bandZ.mul(nAbs.z)).div(wSum);
  })();

  const upFactor = clamp(normalize(normalWorld).y, 0.0, 1.0);
  const flatMask = smoothstep(uSlopeSharpness.sub(0.16), uSlopeSharpness.add(0.16), upFactor);
  const heightCap = smoothstep(uCapHeight.sub(1.8), uCapHeight.add(2.2), positionWorld.y).mul(flatMask);

  const rockShade = uCliffColor.mul(mix(float(0.76), float(1.16), triplanarDetail));
  const groundShade = uGroundColor.mul(mix(float(0.84), float(1.12), triplanarDetail));

  const material = new MeshStandardNodeMaterial({ metalness: 0.04 });
  material.colorNode = mix(mix(rockShade, groundShade, flatMask), uCapColor, heightCap);
  material.roughnessNode = mix(float(0.90), float(0.76), heightCap).sub(triplanarDetail.mul(0.06));

  return { material, uniforms: { uGroundColor, uCliffColor, uCapColor, uCapHeight, uSlopeSharpness, uDetailScale } };
}
`;
}

function buildDissolveBurnSource(fnName, primaryHex, t) {
  return `// Generated by ZeroBloc MCP (NEANT TV) - Three.js WebGPU TSL Material: dissolve_burn
import { MeshStandardNodeMaterial, Color, DoubleSide } from 'three/webgpu';
import {
  Fn, uniform, uv, time,
  vec2, float, mix, smoothstep, sin, fract, dot, floor, clamp
} from 'three/tsl';

const hash2d = Fn(([p${t.any}]) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453123)));

const valueNoise2d = Fn(([p${t.any}]) => {
  const i = floor(p);
  const f = fract(p);
  const u = f.mul(f).mul(vec2(3.0, 3.0).sub(f.mul(2.0)));
  return mix(
    mix(hash2d(i), hash2d(i.add(vec2(1.0, 0.0))), u.x),
    mix(hash2d(i.add(vec2(0.0, 1.0))), hash2d(i.add(vec2(1.0, 1.0))), u.x),
    u.y
  );
});

${t.iface}export function ${fnName}(${t.param})${t.ret} {
  const uBaseColor = uniform(new Color(options.baseColor ?? '#24262e'));
  const uEdgeColor = uniform(new Color(options.edgeColor ?? '${primaryHex}'));
  const uHotColor = uniform(new Color(options.hotColor ?? '#fff3b0'));
  const uProgress = uniform(options.progress ?? 0.35);
  const uEdgeWidth = uniform(options.edgeWidth ?? 0.09);
  const uScale = uniform(options.scale ?? 6.0);
  const uAutoAnimate = uniform(options.autoAnimate ?? 0.0);

  const p = uv().mul(uScale);
  const dissolveNoise = clamp(valueNoise2d(p).mul(0.68).add(valueNoise2d(p.mul(2.03)).mul(0.32)), 0.0, 1.0);
  const animated = sin(time.mul(0.9)).mul(0.45).add(0.48);
  const threshold = clamp(mix(uProgress, animated, clamp(uAutoAnimate, 0.0, 1.0)), 0.0, 0.99);

  const edgeMask = smoothstep(threshold.add(uEdgeWidth), threshold, dissolveNoise);
  const coreHeat = smoothstep(threshold.add(uEdgeWidth.mul(0.4)), threshold, dissolveNoise);

  const material = new MeshStandardNodeMaterial({ side: DoubleSide, roughness: 0.62, metalness: 0.18 });
  material.colorNode = uBaseColor;
  material.opacityNode = dissolveNoise;
  material.alphaTestNode = threshold;
  material.emissiveNode = mix(uEdgeColor, uHotColor, coreHeat).mul(edgeMask).mul(3.2);

  return { material, uniforms: { uBaseColor, uEdgeColor, uHotColor, uProgress, uEdgeWidth, uScale, uAutoAnimate } };
}
`;
}

function buildForcefieldFresnelSource(fnName, primaryHex, t) {
  return `// Generated by ZeroBloc MCP (NEANT TV) - Three.js WebGPU TSL Material: forcefield_fresnel
import { MeshStandardNodeMaterial, Color, DoubleSide, AdditiveBlending } from 'three/webgpu';
import {
  Fn, uniform, uv, time, positionLocal, normalView, positionViewDirection,
  vec2, float, mix, smoothstep, sin, fract, dot, abs, pow, clamp, max, normalize
} from 'three/tsl';

${t.iface}export function ${fnName}(${t.param})${t.ret} {
  const uColor = uniform(new Color(options.color ?? '${primaryHex}'));
  const uCoreColor = uniform(new Color(options.coreColor ?? '#38bdf8'));
  const uEnergy = uniform(options.energy ?? 1.25);
  const uPulseSpeed = uniform(options.pulseSpeed ?? 2.2);
  const uGridScale = uniform(options.gridScale ?? 14.0);
  const uOpacity = uniform(options.opacity ?? 0.65);

  const shieldPattern = Fn(() => {
    const g = uv().mul(vec2(uGridScale, uGridScale.mul(0.866)));
    const cellA = abs(fract(g).sub(0.5));
    const cellB = abs(fract(g.add(vec2(0.5, 0.5))).sub(0.5));
    const hexA = max(cellA.x.mul(0.866).add(cellA.y.mul(0.5)), cellA.y);
    const hexB = max(cellB.x.mul(0.866).add(cellB.y.mul(0.5)), cellB.y);
    return max(smoothstep(0.41, 0.48, hexA), smoothstep(0.41, 0.48, hexB));
  })();

  const fresnel = pow(clamp(float(1.0).sub(abs(dot(normalize(normalView), normalize(positionViewDirection)))), 0.0, 1.0), 3.0);
  const ripple = smoothstep(0.45, 1.0, sin(positionLocal.y.mul(8.0).sub(time.mul(uPulseSpeed).mul(3.0))).mul(0.5).add(0.5));
  const fieldTint = mix(uCoreColor, uColor, clamp(fresnel.add(ripple.mul(0.45)), 0.0, 1.0));
  const intensity = fresnel.mul(1.45).add(shieldPattern.mul(0.55)).add(ripple.mul(0.35)).mul(uEnergy);

  const material = new MeshStandardNodeMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, roughness: 0.18, metalness: 0.0
  });
  material.colorNode = fieldTint.mul(0.2);
  material.emissiveNode = fieldTint.mul(intensity);
  material.opacityNode = clamp(fresnel.mul(0.85).add(shieldPattern.mul(0.32)).add(ripple.mul(0.18)).mul(uOpacity), 0.0, 1.0);

  return { material, uniforms: { uColor, uCoreColor, uEnergy, uPulseSpeed, uGridScale, uOpacity } };
}
`;
}

function buildNeonGridFloorSource(fnName, primaryHex, t) {
  return `// Generated by ZeroBloc MCP (NEANT TV) - Three.js WebGPU TSL Material: neon_grid_floor
import { MeshStandardNodeMaterial, Color } from 'three/webgpu';
import {
  Fn, uniform, positionWorld,
  vec2, float, mix, smoothstep, fract, abs, clamp, length, max, min, fwidth
} from 'three/tsl';

const gridLineMask = Fn(([coord${t.any}, width${t.any}]) => {
  const fw = max(fwidth(coord), vec2(0.0005, 0.0005));
  const distToLine = abs(fract(coord.sub(0.5)).sub(0.5));
  const aa = distToLine.div(max(fw.mul(1.35), vec2(width, width)));
  return float(1.0).sub(clamp(min(aa.x, aa.y), 0.0, 1.0));
});

${t.iface}export function ${fnName}(${t.param})${t.ret} {
  const uBaseColor = uniform(new Color(options.baseColor ?? '#070709'));
  const uLineColor = uniform(new Color(options.lineColor ?? '${primaryHex}'));
  const uMinorColor = uniform(new Color(options.minorColor ?? '#38bdf8'));
  const uGridScale = uniform(options.gridScale ?? 1.0);
  const uLineWidth = uniform(options.lineWidth ?? 0.035);
  const uFadeRadius = uniform(options.fadeRadius ?? 48.0);
  const uGlowIntensity = uniform(options.glowIntensity ?? 1.6);

  const worldXZ = positionWorld.xz;
  const majorMask = gridLineMask(worldXZ.mul(uGridScale), uLineWidth);
  const minorMask = gridLineMask(worldXZ.mul(uGridScale).mul(5.0), uLineWidth.mul(1.4)).mul(0.32);
  const radialFade = smoothstep(uFadeRadius, uFadeRadius.mul(0.22), length(worldXZ));

  const combinedLines = clamp(max(majorMask, minorMask).mul(radialFade), 0.0, 1.0);
  const lineTint = mix(uMinorColor, uLineColor, smoothstep(0.15, 0.85, majorMask));

  const material = new MeshStandardNodeMaterial({ metalness: 0.15 });
  material.colorNode = mix(uBaseColor, lineTint, combinedLines.mul(0.35));
  material.emissiveNode = lineTint.mul(combinedLines).mul(uGlowIntensity);
  material.roughnessNode = mix(float(0.84), float(0.28), combinedLines);

  return { material, uniforms: { uBaseColor, uLineColor, uMinorColor, uGridScale, uLineWidth, uFadeRadius, uGlowIntensity } };
}
`;
}

const BUILDERS = {
  hologram_scan: buildHologramScanSource,
  stylized_water: buildStylizedWaterSource,
  triplanar_terrain: buildTriplanarTerrainSource,
  dissolve_burn: buildDissolveBurnSource,
  forcefield_fresnel: buildForcefieldFresnelSource,
  neon_grid_floor: buildNeonGridFloorSource
};

export function synthesizeTslShaderSource(preset = "hologram_scan", { name = "", colorHex = "", typescript = false } = {}) {
  const kind = TSL_SHADER_PRESETS[preset] ? preset : "hologram_scan";
  const cfg = TSL_SHADER_PRESETS[kind];
  const slug = assertSafeSlug(name || kind, "shader name");
  const exportName = `create${toPascalCase(slug)}Material`;
  const resolvedHex = normalizeHex(colorHex, cfg.defaultColorHex);
  const ext = typescript ? ".ts" : ".mjs";
  const code = BUILDERS[kind](exportName, resolvedHex, tsSignature(cfg, Boolean(typescript)));

  return {
    preset: kind,
    description: cfg.description,
    slug,
    filename: `${slug}${ext}`,
    exportName,
    materialClass: cfg.materialClass,
    primaryColorHex: resolvedHex,
    uniforms: [...cfg.uniforms],
    typescript: Boolean(typescript),
    code
  };
}

function buildUsageSnippet(relImport, exportName, firstUniform) {
  return [
    `import * as THREE from 'three/webgpu';`,
    `import { ${exportName} } from '${relImport}';`,
    `const { material, uniforms } = ${exportName}();`,
    `const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), material);`,
    `scene.add(mesh);`,
    `// Live uniform tweak (zero shader recompile):`,
    `// uniforms.${firstUniform}.value = ...;`
  ].join("\n");
}

export function generateTslShaderFiles({
  preset = "hologram_scan",
  outputDir = "",
  projectDir = "",
  name = "",
  colorHex = "",
  typescript = false,
  workspaceRoot = process.cwd()
} = {}) {
  const requested = String(preset || "hologram_scan").trim().toLowerCase();
  if (requested !== "all" && !TSL_SHADER_PRESETS[requested]) {
    throw new ZeroBlocSecurityError(
      "INVALID_PRESET",
      `Unknown TSL shader preset "${preset}". Valid presets: ${VALID_TSL_PRESETS.join(", ")}, or "all".`
    );
  }

  const targetRel = outputDir || (projectDir ? path.join(projectDir, "src", "shaders") : path.join("src", "shaders"));
  const outAbs = resolveInWorkspace(targetRel, workspaceRoot, { mustExist: false, allowRoot: true });
  fs.mkdirSync(outAbs, { recursive: true });

  const presetsToBuild = requested === "all" ? [...VALID_TSL_PRESETS] : [requested];
  const files = [];

  for (const p of presetsToBuild) {
    const slugName = presetsToBuild.length === 1 && name ? name : p;
    const built = synthesizeTslShaderSource(p, { name: slugName, colorHex, typescript: Boolean(typescript) });
    const outPath = resolveInWorkspace(path.join(outAbs, built.filename), workspaceRoot, { mustExist: false, allowRoot: false });
    fs.writeFileSync(outPath, built.code, "utf8");
    files.push({
      preset: built.preset,
      description: built.description,
      filePath: outPath,
      filename: built.filename,
      bytes: Buffer.byteLength(built.code, "utf8"),
      exportName: built.exportName,
      materialClass: built.materialClass,
      primaryColorHex: built.primaryColorHex,
      uniforms: built.uniforms
    });
  }

  const first = files[0];
  const relPosix = `./${path.relative(workspaceRoot, first.filePath).replace(/\\/g, "/")}`;

  return {
    ok: true,
    preset: requested,
    language: typescript ? "typescript" : "javascript",
    extension: typescript ? ".ts" : ".mjs",
    filePath: files.length === 1 ? first.filePath : undefined,
    exportName: files.length === 1 ? first.exportName : undefined,
    uniforms: files.length === 1 ? first.uniforms : undefined,
    files,
    usageSnippet: buildUsageSnippet(relPosix, first.exportName, first.uniforms[0])
  };
}
