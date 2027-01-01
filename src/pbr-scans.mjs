// ============================================================================
// ZeroBloc MCP by NEANT TV — Free CC0 Photogrammetry PBR & HDRI Fetcher
//   Uses Poly Haven's official zero-auth REST API (100% CC0 commercial-safe).
//   Outputs straight into `<project>/assets/pbr/<id>/<id>_diff.jpg`, `_nor.jpg`,
//   `_arm.jpg` and `<project>/assets/hdri/<id>_1k.hdr`.
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { assertSafeSlug, resolveInWorkspace } from "./security.mjs";
import { getUniversePreset } from "./universes.mjs";

const POLYHAVEN_HEADERS = {
  "User-Agent": "ZeroBloc-MCP/1.0 (+https://neant.tv)"
};

export const UNIVERSE_PBR_PACKS = Object.freeze({
  broadcast_arena: {
    textures: ["asphalt_04", "concrete_pavement_02", "blue_metal_plate", "rubber_tiles"],
    hdris: ["shanghai_bund", "studio_small_09"]
  },
  cyber_rain: {
    textures: ["asphalt_04", "concrete_wall_008", "brick_pavement_02", "corrugated_iron"],
    hdris: ["shanghai_bund", "dikhololo_night"]
  },
  gothic_ruins: {
    textures: ["mossy_stone_wall", "castle_wall_slates", "aerial_ground_rock", "rusty_metal_04"],
    hdris: ["moonless_golf", "rogland_clear_night"]
  },
  cozy_workshop: {
    textures: ["dark_wooden_planks", "oak_veneer_01", "brick_wall_001", "fabric_pattern_07"],
    hdris: ["kloofendal_48d_partly_cloudy_puresky", "fireplace"]
  },
  forza_daylight: {
    textures: ["asphalt_02", "cliff_side", "leafy_grass", "coast_sand_rocks_02"],
    hdris: ["kloofendal_48d_partly_cloudy_puresky", "kloppenheim_06_puresky"]
  },
  deep_space_noir: {
    textures: ["blue_metal_plate", "corrugated_iron", "concrete_wall_008", "metal_plate"],
    hdris: ["moonless_golf", "studio_small_09"]
  }
});

export function getUniversePbrPack(universeId) {
  const preset = getUniversePreset(universeId);
  return {
    universe: preset.id,
    name: preset.name,
    ...(UNIVERSE_PBR_PACKS[preset.id] || UNIVERSE_PBR_PACKS.broadcast_arena)
  };
}

export async function searchPolyHaven({ query = "", type = "textures", limit = 12 } = {}) {
  const assetType = ["textures", "hdris", "models"].includes(type) ? type : "textures";
  const res = await fetch(`https://api.polyhaven.com/assets?t=${encodeURIComponent(assetType)}`, {
    headers: POLYHAVEN_HEADERS
  });
  if (!res.ok) {
    throw new Error(`Poly Haven catalog request failed (HTTP ${res.status})`);
  }
  const catalog = await res.json();
  const terms = String(query || "").toLowerCase().trim().split(/\s+/).filter(Boolean);
  const scored = [];

  for (const [id, info] of Object.entries(catalog)) {
    const haystack = [
      id,
      info?.name || "",
      ...(Array.isArray(info?.tags) ? info.tags : []),
      ...(Array.isArray(info?.categories) ? info.categories : [])
    ].join(" ").toLowerCase();

    let score = 1;
    if (terms.length > 0) {
      let hits = 0;
      for (const term of terms) {
        if (id.toLowerCase().includes(term)) hits += 3;
        else if (haystack.includes(term)) hits += 1;
      }
      if (hits === 0) continue;
      score = hits;
    }

    scored.push({
      id,
      name: info?.name || id,
      type: assetType,
      license: "CC0",
      categories: Array.isArray(info?.categories) ? info.categories.slice(0, 4) : [],
      tags: Array.isArray(info?.tags) ? info.tags.slice(0, 6) : [],
      downloads: Number(info?.download_count || 0),
      score
    });
  }

  scored.sort((a, b) => (b.score - a.score) || (b.downloads - a.downloads));
  return {
    ok: true,
    source: "Poly Haven (CC0)",
    type: assetType,
    query: String(query || ""),
    results: scored.slice(0, Math.max(1, Math.min(30, Number(limit) || 12)))
  };
}

function pickUrl(node, resKey, preferredExts) {
  const bucket = node?.[resKey] || node?.["1k"] || node?.["2k"];
  if (!bucket || typeof bucket !== "object") return "";
  for (const ext of preferredExts) {
    if (bucket[ext]?.url) return bucket[ext].url;
  }
  const first = Object.values(bucket).find((v) => v && typeof v.url === "string");
  return first?.url || "";
}

async function downloadBinary(url, destFile) {
  const res = await fetch(url, { headers: POLYHAVEN_HEADERS });
  if (!res.ok) throw new Error(`Download failed (${res.status}) for ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync(path.dirname(destFile), { recursive: true });
  fs.writeFileSync(destFile, buf);
  return buf.length;
}

export async function fetchPolyHavenAsset({
  id,
  type = "textures",
  resolution = "1k",
  projectDir = ".",
  workspaceRoot = process.cwd(),
  dryRun = false
} = {}) {
  const cleanId = assertSafeSlug(id, "Poly Haven asset id");
  const assetType = ["textures", "hdris", "models"].includes(type) ? type : "textures";
  const resKey = ["1k", "2k"].includes(resolution) ? resolution : "1k";
  const safeProject = resolveInWorkspace(projectDir, workspaceRoot, { mustExist: false, allowRoot: true });

  const filesRes = await fetch(`https://api.polyhaven.com/files/${encodeURIComponent(cleanId)}`, {
    headers: POLYHAVEN_HEADERS
  });
  if (!filesRes.ok) {
    throw new Error(`Poly Haven asset "${cleanId}" not found (HTTP ${filesRes.status})`);
  }
  const files = await filesRes.json();

  if (assetType === "models") {
    const gltfNode = files?.gltf?.[resKey]?.gltf || files?.gltf?.["1k"]?.gltf || files?.gltf?.["2k"]?.gltf;
    if (!gltfNode?.url) {
      throw new Error(`No ${resKey} glTF/GLB model bundle found for Poly Haven asset "${cleanId}"`);
    }
    const targetDir = path.join(safeProject, "assets", "models", cleanId);
    const plan = [{ role: "gltf", url: gltfNode.url, dest: path.join(targetDir, path.basename(new URL(gltfNode.url).pathname)) }];
    const includes = gltfNode.include && typeof gltfNode.include === "object" ? gltfNode.include : {};
    for (const [relPath, entry] of Object.entries(includes)) {
      if (!entry?.url) continue;
      const safeRel = path.normalize(relPath).replace(/^(\.\.[/\\])+/, "");
      plan.push({ role: "include", url: entry.url, dest: path.join(targetDir, safeRel) });
    }
    if (dryRun) {
      return { ok: true, dryRun: true, id: cleanId, type: assetType, license: "CC0", targetDir, files: plan };
    }
    const downloaded = [];
    for (const item of plan) {
      const bytes = await downloadBinary(item.url, item.dest);
      downloaded.push({ role: item.role, dest: item.dest, bytes });
    }
    return {
      ok: true,
      dryRun: false,
      id: cleanId,
      type: assetType,
      license: "CC0",
      targetDir,
      entryGltf: downloaded[0]?.dest || null,
      files: downloaded
    };
  }

  if (assetType === "hdris") {
    const hdrUrl = pickUrl(files?.hdri, resKey, ["hdr", "exr"]);
    if (!hdrUrl) throw new Error(`No ${resKey} HDRI file found for "${cleanId}"`);
    const outFile = path.join(safeProject, "assets", "hdri", `${cleanId}_${resKey}.hdr`);
    if (dryRun) {
      return { ok: true, dryRun: true, id: cleanId, type: assetType, license: "CC0", files: [{ url: hdrUrl, dest: outFile }] };
    }
    const bytes = await downloadBinary(hdrUrl, outFile);
    return {
      ok: true,
      dryRun: false,
      id: cleanId,
      type: assetType,
      license: "CC0",
      files: [{ dest: outFile, bytes }]
    };
  }

  const diffUrl = pickUrl(files?.Diffuse || files?.albedo, resKey, ["jpg", "png"]);
  const norUrl = pickUrl(files?.nor_gl || files?.nor_dx, resKey, ["jpg", "png"]);
  const armUrl = pickUrl(files?.arm || files?.Rough, resKey, ["jpg", "png"]);

  if (!diffUrl) {
    throw new Error(`No Diffuse texture map found for Poly Haven texture "${cleanId}"`);
  }

  const targetDir = path.join(safeProject, "assets", "pbr", cleanId);
  const plan = [
    { role: "diff", url: diffUrl, dest: path.join(targetDir, `${cleanId}_diff.jpg`) },
    norUrl ? { role: "nor", url: norUrl, dest: path.join(targetDir, `${cleanId}_nor.jpg`) } : null,
    armUrl ? { role: "arm", url: armUrl, dest: path.join(targetDir, `${cleanId}_arm.jpg`) } : null
  ].filter(Boolean);

  if (dryRun) {
    return { ok: true, dryRun: true, id: cleanId, type: assetType, license: "CC0", targetDir, files: plan };
  }

  const downloaded = [];
  for (const item of plan) {
    const bytes = await downloadBinary(item.url, item.dest);
    downloaded.push({ role: item.role, dest: item.dest, bytes });
  }

  return {
    ok: true,
    dryRun: false,
    id: cleanId,
    type: assetType,
    license: "CC0",
    targetDir,
    files: downloaded
  };
}

