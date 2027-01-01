// ============================================================================
// ZeroBloc MCP by NEANT TV — Pure-JS Zero-Dep Binary GLB Inspector (< 3 ms)
//   Parses official glTF 2.0 binary (.glb) headers + JSON chunks without
//   Blender or any external packages. Gives AI coding agents instant answers:
//     * Exact metric dimensions (width x height x depth) & ground pivot minY
//     * Triangle/vertex/mesh/material/texture/skin counts
//     * Exact animation clip names (so AI never guesses AnimationMixer names!)
//     * Glossy plastic roughness warnings & missing normal/UV checks
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { resolveInWorkspace } from "./security.mjs";

const GLB_MAGIC = 0x46546c67; // "glTF"
const CHUNK_JSON = 0x4e4f534a; // "JSON"

export function inspectGlbBuffer(buf, fileName = "model.glb") {
  if (!Buffer.isBuffer(buf) || buf.length < 20) {
    return { ok: false, error: "File is too small to be a valid binary glTF (.glb)." };
  }
  const magic = buf.readUInt32LE(0);
  if (magic !== GLB_MAGIC) {
    return { ok: false, error: `Invalid GLB magic header for "${fileName}" (expected 0x46546c67 "glTF").` };
  }
  const version = buf.readUInt32LE(4);
  const totalLength = buf.readUInt32LE(8);
  const chunk0Len = buf.readUInt32LE(12);
  const chunk0Type = buf.readUInt32LE(16);
  if (chunk0Type !== CHUNK_JSON || 20 + chunk0Len > buf.length) {
    return { ok: false, error: "Malformed GLB JSON chunk." };
  }

  let gltf;
  try {
    gltf = JSON.parse(buf.subarray(20, 20 + chunk0Len).toString("utf8"));
  } catch (err) {
    return { ok: false, error: `Corrupt GLB JSON metadata: ${err.message}` };
  }

  const accessors = Array.isArray(gltf.accessors) ? gltf.accessors : [];
  const meshes = Array.isArray(gltf.meshes) ? gltf.meshes : [];
  const materials = Array.isArray(gltf.materials) ? gltf.materials : [];
  const textures = Array.isArray(gltf.textures) ? gltf.textures : [];
  const images = Array.isArray(gltf.images) ? gltf.images : [];
  const skins = Array.isArray(gltf.skins) ? gltf.skins : [];
  const animations = Array.isArray(gltf.animations) ? gltf.animations : [];
  const nodes = Array.isArray(gltf.nodes) ? gltf.nodes : [];

  let totalVertices = 0;
  let totalTriangles = 0;
  let hasNormals = false;
  let hasUvs = false;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];

  for (const mesh of meshes) {
    for (const prim of mesh.primitives || []) {
      const attrs = prim.attributes || {};
      if (attrs.NORMAL !== undefined) hasNormals = true;
      if (attrs.TEXCOORD_0 !== undefined) hasUvs = true;

      const posAcc = attrs.POSITION !== undefined ? accessors[attrs.POSITION] : null;
      if (posAcc) {
        totalVertices += Number(posAcc.count || 0);
        if (Array.isArray(posAcc.min) && posAcc.min.length === 3 && Array.isArray(posAcc.max) && posAcc.max.length === 3) {
          for (let i = 0; i < 3; i++) {
            min[i] = Math.min(min[i], Number(posAcc.min[i]));
            max[i] = Math.max(max[i], Number(posAcc.max[i]));
          }
        }
      }

      const mode = prim.mode === undefined ? 4 : prim.mode; // 4 = TRIANGLES
      if (mode === 4) {
        if (prim.indices !== undefined && accessors[prim.indices]) {
          totalTriangles += Math.floor(Number(accessors[prim.indices].count || 0) / 3);
        } else if (posAcc) {
          totalTriangles += Math.floor(Number(posAcc.count || 0) / 3);
        }
      }
    }
  }

  const hasBounds = Number.isFinite(min[0]) && Number.isFinite(max[0]);
  const boundsMeters = hasBounds
    ? {
        width: Number((max[0] - min[0]).toFixed(4)),
        height: Number((max[1] - min[1]).toFixed(4)),
        depth: Number((max[2] - min[2]).toFixed(4)),
        minY: Number(min[1].toFixed(4)),
        maxY: Number(max[1].toFixed(4))
      }
    : null;

  const animationClips = animations.map((a, idx) => String(a?.name || `clip_${idx}`));
  const materialSummaries = materials.map((m, idx) => {
    const pbr = m?.pbrMetallicRoughness || {};
    return {
      name: String(m?.name || `material_${idx}`),
      metallicFactor: pbr.metallicFactor ?? 1,
      roughnessFactor: pbr.roughnessFactor ?? 1,
      hasBaseColorTexture: Boolean(pbr.baseColorTexture),
      hasMetallicRoughnessTexture: Boolean(pbr.metallicRoughnessTexture),
      hasNormalTexture: Boolean(m?.normalTexture),
      doubleSided: Boolean(m?.doubleSided)
    };
  });

  const warnings = [];
  if (boundsMeters) {
    if (Math.abs(boundsMeters.minY) > 0.08) {
      warnings.push(`Pivot offset: minY is ${boundsMeters.minY}m (not grounded at Y=0). Run zerobloc_polish_glb or offset mesh.position.y by ${(-boundsMeters.minY).toFixed(3)}.`);
    }
    if (boundsMeters.height > 25 || boundsMeters.height < 0.05) {
      warnings.push(`Unusual metric scale: height is ${boundsMeters.height}m. Normalize scale via zerobloc_polish_glb.`);
    }
  }
  if (totalTriangles > 60000) {
    warnings.push(`High triangle count (${totalTriangles} tris) — may hurt mobile/web FPS. Decimate via zerobloc_polish_glb --max-tris 18000.`);
  }
  if (!hasNormals) warnings.push("Missing vertex normals — lighting will look flat.");
  if (!hasUvs && textures.length > 0) warnings.push("Textures present without TEXCOORD_0 UVs.");

  const plasticMats = materialSummaries.filter(
    (m) => !m.hasMetallicRoughnessTexture && m.metallicFactor < 0.3 && m.roughnessFactor < 0.2
  );
  if (plasticMats.length > 0) {
    warnings.push(`Potential glossy plastic look on dielectric material(s): ${plasticMats.map((m) => m.name).join(", ")} (roughness < 0.20).`);
  }

  return {
    ok: true,
    fileName,
    gltfVersion: version,
    bytes: buf.length,
    declaredBytes: totalLength,
    generator: gltf.asset?.generator || "unknown",
    extensionsUsed: Array.isArray(gltf.extensionsUsed) ? gltf.extensionsUsed : [],
    counts: {
      nodes: nodes.length,
      meshes: meshes.length,
      vertices: totalVertices,
      triangles: totalTriangles,
      materials: materials.length,
      textures: textures.length,
      images: images.length,
      skins: skins.length,
      animations: animationClips.length
    },
    boundsMeters,
    hasNormals,
    hasUvs,
    isRigged: skins.length > 0,
    animationClips,
    materials: materialSummaries,
    warnings
  };
}

export function inspectGlbFile(filePath, workspaceRoot = process.cwd()) {
  const safePath = resolveInWorkspace(filePath, workspaceRoot, { mustExist: true, allowRoot: false });
  const buf = fs.readFileSync(safePath);
  const res = inspectGlbBuffer(buf, path.basename(safePath));
  return { ...res, filePath: safePath };
}

