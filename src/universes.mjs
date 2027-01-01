// ============================================================================
// ZeroBloc MCP by NEANT TV — 6 Calibrated Art Universes
//   Every generated game picks an intentional lighting, fog, sky, palette, and
//   tone-mapping preset so beginners never start with washed-out default scenes.
// ============================================================================

export const ART_UNIVERSES = Object.freeze({
  broadcast_arena: Object.freeze({
    id: "broadcast_arena",
    name: "Broadcast Arena",
    tagline: "Obsidian stadium, stark white geometry & radiant gold floodlights.",
    envMode: "night",
    sky: { zenith: "#06080f", mid: "#0c1220", horizon: "#1a2335", fog: "#0b101b", fogDensity: 0.011 },
    lights: {
      hemiSky: "#94b8e8",
      hemiGround: "#1c1812",
      hemiIntensity: 0.72,
      keyColor: "#f8fbff",
      keyIntensity: 2.35,
      keyPos: [-18, 28, 16],
      rimColor: "#38bdf8",
      rimIntensity: 1.15,
      rimPos: [20, 14, -18],
      warmColor: "#ffd700",
      warmIntensity: 1.05,
      warmPos: [-14, 10, -14]
    },
    toneMappingExposure: 1.08,
    palette: { bg: "#070709", surface: "#11131a", text: "#ffffff", accent: "#ffd700", secondary: "#38bdf8", danger: "#ef4444" },
    recommendedPbrScans: ["asphalt_04", "concrete_pavement_02", "blue_metal_plate"],
    recommendedHdri: "shanghai_bund"
  }),

  cyber_rain: Object.freeze({
    id: "cyber_rain",
    name: "Cyber Rain Metropolis",
    tagline: "Moody post-rain dark asphalt, brutalist concrete & warm amber accents.",
    envMode: "night",
    sky: { zenith: "#090d14", mid: "#131c28", horizon: "#232e3d", fog: "#121822", fogDensity: 0.015 },
    lights: {
      hemiSky: "#7c96b8",
      hemiGround: "#181512",
      hemiIntensity: 0.62,
      keyColor: "#e6eef8",
      keyIntensity: 2.05,
      keyPos: [-22, 30, 14],
      rimColor: "#38bdf8",
      rimIntensity: 0.95,
      rimPos: [20, 12, -16],
      warmColor: "#f59e0b",
      warmIntensity: 0.92,
      warmPos: [-12, 9, -12]
    },
    toneMappingExposure: 0.98,
    palette: { bg: "#08090d", surface: "#121620", text: "#f8fafc", accent: "#f59e0b", secondary: "#38bdf8", danger: "#ef4444" },
    recommendedPbrScans: ["asphalt_04", "concrete_wall_008", "brick_pavement_02"],
    recommendedHdri: "shanghai_bund"
  }),

  gothic_ruins: Object.freeze({
    id: "gothic_ruins",
    name: "Moonlit Gothic Ruins",
    tagline: "Weathered basalt stone, silver moonlight & forged ember braziers.",
    envMode: "night",
    sky: { zenith: "#050409", mid: "#120912", horizon: "#261018", fog: "#0f090e", fogDensity: 0.018 },
    lights: {
      hemiSky: "#7c92ba",
      hemiGround: "#240e09",
      hemiIntensity: 0.64,
      keyColor: "#cfe0ff",
      keyIntensity: 2.45,
      keyPos: [-16, 26, 18],
      rimColor: "#ff8a30",
      rimIntensity: 1.55,
      rimPos: [18, 12, -16],
      warmColor: "#e04828",
      warmIntensity: 0.85,
      warmPos: [0, 6, 12]
    },
    toneMappingExposure: 1.04,
    palette: { bg: "#0a0709", surface: "#161115", text: "#f6efe8", accent: "#e59a3c", secondary: "#c7d7f4", danger: "#dc2626" },
    recommendedPbrScans: ["mossy_stone_wall", "castle_wall_slates", "aerial_ground_rock"],
    recommendedHdri: "moonless_golf"
  }),

  cozy_workshop: Object.freeze({
    id: "cozy_workshop",
    name: "Sunlit Cozy Workshop",
    tagline: "Warm natural oak timber, matte ceramic & soft afternoon sunlight.",
    envMode: "day",
    sky: { zenith: "#5a8ec9", mid: "#96bce2", horizon: "#f0dcc0", fog: "#d8cbb8", fogDensity: 0.008 },
    lights: {
      hemiSky: "#fff3df",
      hemiGround: "#6b5038",
      hemiIntensity: 0.92,
      keyColor: "#fff1d6",
      keyIntensity: 2.4,
      keyPos: [18, 26, 16],
      rimColor: "#8ec5ff",
      rimIntensity: 0.72,
      rimPos: [-18, 14, -14],
      warmColor: "#ffb86c",
      warmIntensity: 0.65,
      warmPos: [6, 7, -10]
    },
    toneMappingExposure: 1.02,
    palette: { bg: "#171411", surface: "#241e19", text: "#fdf8f0", accent: "#e8a84a", secondary: "#7ab38b", danger: "#d9534f" },
    recommendedPbrScans: ["dark_wooden_planks", "brick_wall_001", "oak_veneer_01"],
    recommendedHdri: "kloofendal_48d_partly_cloudy_puresky"
  }),

  forza_daylight: Object.freeze({
    id: "forza_daylight",
    name: "Alpine Motorsport Daylight",
    tagline: "Crisp daylight tarmac, granite hills & high-clarity sky contrast.",
    envMode: "day",
    sky: { zenith: "#2c64b0", mid: "#6fa2db", horizon: "#d4e4f2", fog: "#b8cde0", fogDensity: 0.0065 },
    lights: {
      hemiSky: "#d8ecff",
      hemiGround: "#4f4a3f",
      hemiIntensity: 0.88,
      keyColor: "#fff9ec",
      keyIntensity: 2.65,
      keyPos: [24, 34, 18],
      rimColor: "#9cc9ff",
      rimIntensity: 0.68,
      rimPos: [-22, 16, -20],
      warmColor: "#ffd28a",
      warmIntensity: 0.42,
      warmPos: [0, 8, -16]
    },
    toneMappingExposure: 1.0,
    palette: { bg: "#0e131a", surface: "#171f2b", text: "#ffffff", accent: "#ffd700", secondary: "#38bdf8", danger: "#ef4444" },
    recommendedPbrScans: ["asphalt_02", "cliff_side", "leafy_grass"],
    recommendedHdri: "kloofendal_48d_partly_cloudy_puresky"
  }),

  deep_space_noir: Object.freeze({
    id: "deep_space_noir",
    name: "Deep Space Noir",
    tagline: "Hard-surface brushed titanium deck, stark starlight & amber telemetry.",
    envMode: "night",
    sky: { zenith: "#03050a", mid: "#070c16", horizon: "#111b2c", fog: "#060a12", fogDensity: 0.012 },
    lights: {
      hemiSky: "#6f8db8",
      hemiGround: "#10141c",
      hemiIntensity: 0.55,
      keyColor: "#eef4ff",
      keyIntensity: 2.4,
      keyPos: [-20, 24, 22],
      rimColor: "#38bdf8",
      rimIntensity: 1.25,
      rimPos: [18, 12, -20],
      warmColor: "#f59e0b",
      warmIntensity: 0.9,
      warmPos: [-10, 6, -14]
    },
    toneMappingExposure: 1.06,
    palette: { bg: "#05070c", surface: "#0e131e", text: "#f1f5f9", accent: "#f59e0b", secondary: "#60a5fa", danger: "#f43f5e" },
    recommendedPbrScans: ["blue_metal_plate", "corrugated_iron", "concrete_wall_008"],
    recommendedHdri: "moonless_golf"
  })
});

export const VALID_UNIVERSE_IDS = Object.freeze(Object.keys(ART_UNIVERSES));

export function getUniversePreset(id) {
  const key = String(id || "broadcast_arena").trim().toLowerCase();
  return ART_UNIVERSES[key] || ART_UNIVERSES.broadcast_arena;
}

export function listUniversePresets() {
  return Object.values(ART_UNIVERSES);
}

