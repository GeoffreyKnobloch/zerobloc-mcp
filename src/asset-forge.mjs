// ============================================================================
// ZeroBloc MCP by NEANT TV — Smart Multi-Model 3D Asset Forge (Optional BYOK)
//   Always works offline as an expert 3D prompt & engine routing advisor.
//   When the developer provides their own `FAL_KEY`, submits image-to-3D jobs
//   and downloads the raw `.glb` straight into the workspace for Blender polish!
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { assertSafeSlug, resolveInWorkspace } from "./security.mjs";
import { getUniversePreset } from "./universes.mjs";

const ANTI_SLOP_SUFFIX =
  "Photorealistic handcrafted game asset, isolated single object centered on neutral dark studio backdrop, " +
  "even flat studio lighting without harsh cast shadows, crisp silhouette, realistic PBR surface micro-detail, " +
  "zero text, zero watermarks, no cartoon mascot face, no glossy plastic glaze.";

export const ROLE_TO_ENGINE = Object.freeze({
  weapon: "hunyuan3d",
  vehicle: "hunyuan3d",
  prop: "hunyuan3d",
  armor: "hunyuan3d",
  tool: "hunyuan3d",
  relic: "hunyuan3d",
  hero: "rodin",
  character: "rodin",
  creature: "rodin",
  npc: "rodin",
  boss: "rodin",
  statue: "rodin",
  architecture: "trellis2",
  environment: "trellis2",
  building: "trellis2",
  foliage: "trellis2",
  furniture: "meshy",
  clutter: "meshy"
});

export const ENGINE_SPECS = Object.freeze({
  hunyuan3d: Object.freeze({
    id: "hunyuan3d",
    label: "Hunyuan 3D v3.1 Pro",
    endpoint: "fal-ai/hunyuan-3d/v3.1/pro/image-to-3d",
    autoDelight: false,
    recommendedFor: ["weapon", "vehicle", "prop", "armor", "tool", "relic"]
  }),
  rodin: Object.freeze({
    id: "rodin",
    label: "Hyper3D Rodin v2.5",
    endpoint: "fal-ai/hyper3d/rodin/v2.5",
    autoDelight: true,
    recommendedFor: ["hero", "character", "creature", "npc", "boss", "statue"]
  }),
  trellis2: Object.freeze({
    id: "trellis2",
    label: "Microsoft TRELLIS.2",
    endpoint: "fal-ai/trellis-2",
    autoDelight: false,
    recommendedFor: ["architecture", "environment", "building", "foliage"]
  }),
  meshy: Object.freeze({
    id: "meshy",
    label: "Meshy v6",
    endpoint: "fal-ai/meshy/v6/image-to-3d",
    autoDelight: true,
    recommendedFor: ["furniture", "clutter"]
  })
});

export function plan3DAssetForge({ name, role = "prop", prompt, universe = "broadcast_arena", engine = "auto", maxTris = 16000 } = {}) {
  const cleanName = assertSafeSlug(name || "game_asset", "asset name");
  const cleanRole = String(role || "prop").toLowerCase().trim();
  const engineId = engine === "auto"
    ? (ROLE_TO_ENGINE[cleanRole] || "hunyuan3d")
    : (ENGINE_SPECS[engine] ? engine : "hunyuan3d");
  const spec = ENGINE_SPECS[engineId];
  const u = getUniversePreset(universe);
  const fullPrompt = `${String(prompt || cleanName).trim()}. Style: ${u.tagline} ${ANTI_SLOP_SUFFIX}`;

  return {
    ok: true,
    name: cleanName,
    role: cleanRole,
    engine: spec.id,
    engineLabel: spec.label,
    falEndpoint: spec.endpoint,
    recommendedDelight: spec.autoDelight,
    recommendedOrganicPbr: ["hero", "character", "creature", "npc", "boss"].includes(cleanRole),
    maxTris: Math.max(4000, Math.min(80000, Number(maxTris) || 16000)),
    universe: u.id,
    antiSlopPrompt: fullPrompt
  };
}

export async function forge3DAssetWithFal({
  name,
  role = "prop",
  prompt,
  universe = "broadcast_arena",
  engine = "auto",
  maxTris = 16000,
  imageUrl = "",
  outputDir = "assets/models",
  workspaceRoot = process.cwd(),
  falKey = process.env.FAL_KEY || "",
  dryRun = false
} = {}) {
  const plan = plan3DAssetForge({ name, role, prompt, universe, engine, maxTris });
  const safeOutDir = resolveInWorkspace(outputDir, workspaceRoot, { mustExist: false, allowRoot: true });
  const rawGlbPath = path.join(safeOutDir, `${plan.name}.raw.glb`);

  if (dryRun || !falKey) {
    return {
      ...plan,
      dryRun: true,
      hasFalKey: Boolean(falKey),
      outputPath: rawGlbPath,
      note: falKey
        ? "Dry run complete — omit dryRun=true to submit the BYOK FAL_KEY job."
        : "No FAL_KEY configured (BYOK). Returned expert model routing + anti-slop prompt. Set FAL_KEY to generate the GLB directly, or use any 3D generator and polish via zerobloc_polish_glb."
    };
  }

  let conceptUrl = String(imageUrl || "").trim();
  if (!conceptUrl) {
    // Step 1: Generate clean isolated concept reference via FLUX Schnell on user's own FAL_KEY
    const imgRes = await fetch("https://fal.run/fal-ai/flux/schnell", {
      method: "POST",
      headers: {
        Authorization: `Key ${falKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        prompt: plan.antiSlopPrompt,
        image_size: "square_hd",
        num_images: 1
      })
    });
    if (!imgRes.ok) {
      throw new Error(`FAL concept generation failed (HTTP ${imgRes.status}): ${await imgRes.text()}`);
    }
    const imgJson = await imgRes.json();
    conceptUrl = imgJson?.images?.[0]?.url || "";
    if (!conceptUrl) throw new Error("FAL concept image response did not include an image URL.");
  }

  // Step 2: Build engine-specific payload
  let payload;
  if (plan.engine === "rodin") {
    payload = { input_image_urls: [conceptUrl], geometry_file_format: "glb", material: "PBR" };
  } else if (plan.engine === "trellis2") {
    payload = { image_url: conceptUrl };
  } else if (plan.engine === "meshy") {
    payload = { image_url: conceptUrl, enable_pbr: true };
  } else {
    payload = { input_image_url: conceptUrl, enable_pbr: true, face_count: plan.maxTris * 3 };
  }

  const meshRes = await fetch(`https://fal.run/${plan.falEndpoint}`, {
    method: "POST",
    headers: {
      Authorization: `Key ${falKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });
  if (!meshRes.ok) {
    throw new Error(`FAL 3D forge failed on ${plan.falEndpoint} (HTTP ${meshRes.status}): ${await meshRes.text()}`);
  }
  const meshJson = await meshRes.json();
  const glbUrl =
    meshJson?.model_mesh?.url ||
    meshJson?.model_glb?.url ||
    meshJson?.glb?.url ||
    meshJson?.mesh?.url ||
    "";
  if (!glbUrl) {
    throw new Error(`FAL response from ${plan.falEndpoint} did not contain a downloadable GLB URL.`);
  }

  const dl = await fetch(glbUrl);
  if (!dl.ok) throw new Error(`Failed downloading generated GLB (HTTP ${dl.status})`);
  const buf = Buffer.from(await dl.arrayBuffer());
  fs.mkdirSync(safeOutDir, { recursive: true });
  fs.writeFileSync(rawGlbPath, buf);

  return {
    ...plan,
    dryRun: false,
    conceptUrl,
    outputPath: rawGlbPath,
    bytes: buf.length,
    nextStep: `Run zerobloc_polish_glb on "${rawGlbPath}" to ground pivot Y=0, normalize height, build LOD1, and render a 4-angle contact sheet.`
  };
}

