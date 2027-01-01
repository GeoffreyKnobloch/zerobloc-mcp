// ============================================================================
// ZeroBloc MCP by NEANT TV — Offline 2D Pixel-Art Sprite Sheet & Atlas Synth
//   Synthesizes crisp, shaded, outlined 4-frame animated 2D sprite sheets
//   (`.png`) plus engine-ready JSON atlases (Phaser, PixiJS, Canvas 2D, Godot)
//   in < 15 ms with ZERO runtime dependencies!
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { encodeRgbaPng, parseHexRgb } from "./png-codec.mjs";
import { assertSafeSlug, resolveInWorkspace } from "./security.mjs";

// Legend: '.' transparent, 'O' outline, 'P' primary, 'H' highlight, 'S' shadow, 'A' accent/visor/glow, 'W' stark white/eye
const ARCHETYPES = Object.freeze({
  hero_knight: {
    description: "Armored pixel-art hero knight (4 frames: idle, run1, run2, jump)",
    defaultPrimary: "#38bdf8",
    defaultAccent: "#f59e0b",
    fps: 8,
    frames: [
      [
        ".....OOOOOO.....",
        "....OHHHHHHO....",
        "....OPWWWWPO....",
        "....OPAAAAPO....",
        ".....OOOOOO.....",
        "...OOPPPPPPOO...",
        "..OHPPPPPPPPHO..",
        "..OPPPAAAAPPPO..",
        "..OSSPPPPPPSSO..",
        "...O.OPPPPO.O...",
        ".....OPSSPO.....",
        "....OPO..OPO....",
        "....OSO..OSO....",
        "....OOO..OOO....",
        "................",
        "................"
      ],
      [
        ".....OOOOOO.....",
        "....OHHHHHHO....",
        "....OPWWWWPO....",
        "....OPAAAAPO....",
        ".....OOOOOO.....",
        "..OOOPPPPPPOO...",
        ".OHPPPPPPPPPHO..",
        "..OPPPAAAAPPPO..",
        "...OSPPPPPPSSO..",
        ".....OPPPPO.O...",
        "....OPSSPO......",
        "...OPO...OPO....",
        "..OSO.....OSO...",
        "..OOO.....OOO...",
        "................",
        "................"
      ],
      [
        "......OOOOOO....",
        ".....OHHHHHHO...",
        ".....OPWWWWPO...",
        ".....OPAAAAPO...",
        "......OOOOOO....",
        "...OOPPPPPPOOO..",
        "..OHPPPPPPPPHOO.",
        "..OPPPAAAAPPPO..",
        "..OSSPPPPPPPO...",
        "...O.OPPPPO.....",
        "......OPSSPO....",
        "....OPO...OPO...",
        "...OSO.....OSO..",
        "...OOO.....OOO..",
        "................",
        "................"
      ],
      [
        ".....OOOOOO.....",
        "....OHHHHHHO....",
        "....OPWWWWPO....",
        "....OPAAAAPO....",
        ".....OOOOOO.....",
        "..OOPPPPPPPPOO..",
        ".OHPPAAAAAPPPHO.",
        "..OSSPPPPPPSSO..",
        "....OOPPPPOO....",
        "...OPO....OPO...",
        "..OSO......OSO..",
        "..OOO......OOO..",
        "................",
        "................",
        "................",
        "................"
      ]
    ]
  },

  hero_cyber: {
    description: "Futuristic visor-runner cyber hero (4 frames: hover, dash1, dash2, boost)",
    defaultPrimary: "#e5e7eb",
    defaultAccent: "#f59e0b",
    fps: 10,
    frames: [
      [
        ".....OOOOOO.....",
        "....OHPPPPPO....",
        "...OPAAAAAAAO...",
        "...OPAWWWAAAO...",
        "....OSPPPPPO....",
        "...OOPPPPPPOO...",
        "..OHPPAAAAPPHO..",
        "..OPPPPPPPPPPO..",
        "...OSSPPPPSSO...",
        "....OOPPPPOO....",
        "....OPO..OPO....",
        "....OSO..OSO....",
        "....OAO..OAO....",
        ".....O....O.....",
        "................",
        "................"
      ],
      [
        "......OOOOOO....",
        ".....OHPPPPPO...",
        "....OPAAAAAAAO..",
        "....OPAWWWAAAO..",
        ".....OSPPPPPO...",
        "..OOOPPPPPPOO...",
        ".OAOHPPAAAAPPO..",
        "..OOPPPPPPPPPO..",
        "....OSSPPPPSSO..",
        ".....OOPPPPOO...",
        "...OPO....OPO...",
        "..OAO......OSO..",
        "...O........O...",
        "................",
        "................",
        "................"
      ],
      [
        "......OOOOOO....",
        ".....OHPPPPPO...",
        "....OPAAAAAAAO..",
        "....OPAWWWAAAO..",
        ".....OSPPPPPO...",
        ".OOO.OPPPPPOO...",
        "OAAOHPPAAAAPPHO.",
        ".OO.OPPPPPPPPO..",
        "....OSSPPPPSSO..",
        "....OOPPPPOO....",
        "....OPO..OPO....",
        "...OAO....OAO...",
        "....O......O....",
        "................",
        "................",
        "................"
      ],
      [
        ".....OOOOOO.....",
        "....OHPPPPPO....",
        "...OPAAAAAAAO...",
        "...OPAWWWAAAO...",
        "....OSPPPPPO....",
        "..OOOPPPPPPOOO..",
        ".OAOHPPAAAPPHAO.",
        "..OOPPPPPPPPOO..",
        "...OOSSPPSSOO...",
        "....OOPPPPOO....",
        "...OAO....OAO...",
        "..OAAO....OAAO..",
        "...OO......OO...",
        "................",
        "................",
        "................"
      ]
    ]
  },

  hero_mage: {
    description: "Hooded arcane spellcaster with glowing orb staff (4 frames)",
    defaultPrimary: "#6366f1",
    defaultAccent: "#fbbf24",
    fps: 8,
    frames: [
      [
        "......OOOO......",
        ".....OHPPPO.....",
        "....OHPPPPPO....",
        "....OPOWOWPO....",
        "....OSSPPSSO....",
        "...OOPPPPPPOO.OA",
        "..OHPPAAAAPPO.AA",
        "..OPPPPPPPPPO.OA",
        "..OPPPPPPPPPO.O.",
        "..OSSPPPPPPPO.O.",
        "...OOPPPPPPOO.O.",
        "....OPO..OPO..O.",
        "....OOO..OOO..O.",
        "................",
        "................",
        "................"
      ],
      [
        "......OOOO......",
        ".....OHPPPO.....",
        "....OHPPPPPO....",
        "....OPOWOWPO....",
        "....OSSPPSSO..OO",
        "...OOPPPPPPOO.AW",
        "..OHPPAAAAPPO.AA",
        "..OPPPPPPPPPO.OO",
        "..OSSPPPPPPPO.O.",
        "...OOPPPPPPOO.O.",
        "...OPO....OPO.O.",
        "...OOO....OOO.O.",
        "................",
        "................",
        "................",
        "................"
      ],
      [
        "......OOOO......",
        ".....OHPPPO.....",
        "....OHPPPPPO....",
        "....OPOWOWPO....",
        "....OSSPPSSO..AA",
        "...OOPPPPPPOOAWW",
        "..OHPPAAAAPPO.AA",
        "..OPPPPPPPPPO.OA",
        "..OPPPPPPPPPO.O.",
        "..OSSPPPPPPPO.O.",
        "...OOPPPPPPOO.O.",
        "....OPO..OPO..O.",
        "....OOO..OOO..O.",
        "................",
        "................",
        "................"
      ],
      [
        "......OOOO......",
        ".....OHPPPO.....",
        "....OHPPPPPO....",
        "....OPOWOWPO....",
        "....OSSPPSSO....",
        "..OOOPPPPPPOO.OA",
        ".OHPPPAAAAPPO.WA",
        "..OPPPPPPPPPO.OA",
        "...OSSPPPPSSO.O.",
        "....OOPPPPOO..O.",
        "...OPO....OPO.O.",
        "...OOO....OOO.O.",
        "................",
        "................",
        "................",
        "................"
      ]
    ]
  },

  slime_enemy: {
    description: "Bouncy translucent slime creature (4-frame squash & stretch cycle)",
    defaultPrimary: "#22c55e",
    defaultAccent: "#fde047",
    fps: 8,
    frames: [
      [
        "................",
        "................",
        "................",
        ".....OOOOOO.....",
        "...OOHHHHHHOO...",
        "..OHHPPPPPPPHO..",
        "..OPPPPPPPPPPO..",
        "..OPOWOPPOWOPO..",
        "..OPOOOPPOOOPO..",
        "..OPPPPPPPPPPO..",
        "..OSSPPPPPPSSO..",
        "...OSSSSSSSSO...",
        "....OOOOOOOO....",
        "................",
        "................",
        "................"
      ],
      [
        "................",
        "................",
        "................",
        "................",
        "....OOOOOOOO....",
        "..OOHHHHHHHHOO..",
        ".OHHPPPPPPPPPHO.",
        ".OPPOWOPPOWOPPO.",
        ".OPPOOOPPOOOPPO.",
        ".OSSPPPPPPPPSSO.",
        "..OSSSSSSSSSSO..",
        "...OOOOOOOOOO...",
        "................",
        "................",
        "................",
        "................"
      ],
      [
        "......OOOO......",
        "....OOHHHHOO....",
        "...OHPPPPPPPO...",
        "...OPPPPPPPPO...",
        "...OPOWOPWOPO...",
        "...OPOOOPOOPO...",
        "...OPPPPPPPPO...",
        "...OPPPPPPPPO...",
        "...OSSPPPPSSO...",
        "....OSSSSSSO....",
        ".....OOOOOO.....",
        "................",
        "................",
        "................",
        "................",
        "................"
      ],
      [
        "................",
        "................",
        ".....OOOOOO.....",
        "...OOHHHHHHOO...",
        "..OHHPPPPPPPHO..",
        "..OPPPPPPPPPPO..",
        "..OPOWOPPOWOPO..",
        "..OPOOOPPOOOPO..",
        "..OPPPPPPPPPPO..",
        "..OSSPPPPPPSSO..",
        "...OSSSSSSSSO...",
        "....OOOOOOOO....",
        "................",
        "................",
        "................",
        "................"
      ]
    ]
  },

  drone_enemy: {
    description: "Armored security sentinel drone with pulsing scanner eye (4 frames)",
    defaultPrimary: "#64748b",
    defaultAccent: "#ef4444",
    fps: 10,
    frames: [
      [
        "...OOOO..OOOO...",
        "....OO....OO....",
        ".....OOOOOO.....",
        "...OOHPPPPPHO...",
        "..OHPPPPPPPPPO..",
        "..OPPPAAAAPPPO..",
        "..OPPAAWWAAPPO..",
        "..OPPPAAAAPPPO..",
        "..OSSPPPPPPSSO..",
        "...OSSSSSSSSO...",
        "....OO....OO....",
        "................",
        "................",
        "................",
        "................",
        "................"
      ],
      [
        "..OO.OO..OO.OO..",
        ".....OOOOOO.....",
        "...OOHPPPPPHO...",
        "..OHPPPPPPPPPO..",
        "..OPPPAAAAPPPO..",
        "..OPPAWWWWAPPO..",
        "..OPPPAAAAPPPO..",
        "..OSSPPPPPPSSO..",
        "...OSSSSSSSSO...",
        "....OO....OO....",
        "................",
        "................",
        "................",
        "................",
        "................",
        "................"
      ],
      [
        "...OOOO..OOOO...",
        "....OO....OO....",
        ".....OOOOOO.....",
        "...OOHPPPPPHO...",
        "..OHPPPPPPPPPO..",
        "..OPPPAAAAPPPO..",
        "..OPPAAWWAAPPO..",
        "..OPPPAAAAPPPO..",
        "..OSSPPPPPPSSO..",
        "...OSSSSSSSSO...",
        "....OAO..OAO....",
        ".....O....O.....",
        "................",
        "................",
        "................",
        "................"
      ],
      [
        "....OOO..OOO....",
        ".....OOOOOO.....",
        "...OOHPPPPPHO...",
        "..OHPPPPPPPPPO..",
        "..OPPPAAAAPPPO..",
        "..OPPAAWWAAPPO..",
        "..OPPPAAAAPPPO..",
        "..OSSPPPPPPSSO..",
        "...OSSSSSSSSO...",
        "....OO....OO....",
        "................",
        "................",
        "................",
        "................",
        "................",
        "................"
      ]
    ]
  },

  skeleton_enemy: {
    description: "Grimdark bone warrior enemy with glowing crimson eyes (4 frames)",
    defaultPrimary: "#e2e8f0",
    defaultAccent: "#ef4444",
    fps: 8,
    frames: [
      [
        ".....OOOOOO.....",
        "....OHHHHHHO....",
        "....OPAOAAPO....",
        "....OPPPPPPO....",
        ".....OPOPOO.....",
        "....OOPPPPOO....",
        "...OPOPSSPOPO...",
        "...O.OPPPPO.O...",
        ".....OPSSPO.....",
        "....OPO..OPO....",
        "....OSO..OSO....",
        "....OOO..OOO....",
        "................",
        "................",
        "................",
        "................"
      ],
      [
        ".....OOOOOO.....",
        "....OHHHHHHO....",
        "....OPAOAAPO....",
        "....OPPPPPPO....",
        ".....OPOPOO.....",
        "...OOOPPPPOO....",
        "..OP.OPSSPOPO...",
        ".....OPPPPO.O...",
        "....OPSSPO......",
        "...OPO...OPO....",
        "..OSO.....OSO...",
        "..OOO.....OOO...",
        "................",
        "................",
        "................",
        "................"
      ],
      [
        ".....OOOOOO.....",
        "....OHHHHHHO....",
        "....OPAOAAPO....",
        "....OPPPPPPO....",
        ".....OPOPOO.....",
        "....OOPPPPOOO...",
        "...OPOPSSPO.PO..",
        "...O.OPPPPO.....",
        "......OPSSPO....",
        "....OPO...OPO...",
        "...OSO.....OSO..",
        "...OOO.....OOO..",
        "................",
        "................",
        "................",
        "................"
      ],
      [
        ".....OOOOOO.....",
        "....OHHHHHHO....",
        "....OPAOAAPO....",
        "....OPPPPPPO....",
        ".....OPOPOO.....",
        "..OOOOPPPPOOOO..",
        ".OP..OPSSPO..PO.",
        ".....OPPPPO.....",
        ".....OPSSPO.....",
        "....OPO..OPO....",
        "....OSO..OSO....",
        "....OOO..OOO....",
        "................",
        "................",
        "................",
        "................"
      ]
    ]
  },

  coin_pickup: {
    description: "Spinning gold coin collectible with animated metallic glint (4 frames)",
    defaultPrimary: "#f59e0b",
    defaultAccent: "#fef08a",
    fps: 10,
    frames: [
      [
        "................",
        "................",
        ".....OOOOOO.....",
        "....OHHHHAAO....",
        "...OHPAAAAPPO...",
        "...OHPAWWAPSO...",
        "...OHPAAAAPSO...",
        "...OHPAAAAPSO...",
        "...OPPAAAAPSO...",
        "...OPPPPPSSSO...",
        "....OSSSSSSO....",
        ".....OOOOOO.....",
        "................",
        "................",
        "................",
        "................"
      ],
      [
        "................",
        "................",
        "......OOOO......",
        ".....OHHAAO.....",
        "....OHPAAPSO....",
        "....OHPWWPSO....",
        "....OHPAAPSO....",
        "....OHPAAPSO....",
        "....OPPAAPSO....",
        "....OPPPSSSO....",
        ".....OSSSSO.....",
        "......OOOO......",
        "................",
        "................",
        "................",
        "................"
      ],
      [
        "................",
        "................",
        ".......OO.......",
        "......OHAO......",
        "......OHSO......",
        "......OWSO......",
        "......OASO......",
        "......OASO......",
        "......OPSO......",
        "......OSSO......",
        "......OSSO......",
        ".......OO.......",
        "................",
        "................",
        "................",
        "................"
      ],
      [
        "................",
        "................",
        "......OOOO......",
        ".....OHHAAO.....",
        "....OHPAAPSO....",
        "....OHPAAPSO....",
        "....OHPWWPSO....",
        "....OHPAAPSO....",
        "....OPPAAPSO....",
        "....OPPPSSSO....",
        ".....OSSSSO.....",
        "......OOOO......",
        "................",
        "................",
        "................",
        "................"
      ]
    ]
  },

  gem_crystal: {
    description: "Pulsing faceted energy crystal pickup (4 frames)",
    defaultPrimary: "#38bdf8",
    defaultAccent: "#e0f2fe",
    fps: 8,
    frames: [
      [
        ".......OO.......",
        "......OHHO......",
        ".....OHWWHO.....",
        "....OHPPAAPO....",
        "...OHPPAAAPSO...",
        "...OPPPAAAPSO...",
        "...OPPPPPSSSO...",
        "....OPPPPSSO....",
        ".....OPPSSO.....",
        "......OSSO......",
        ".......OO.......",
        "................",
        "................",
        "................",
        "................",
        "................"
      ],
      [
        ".......OO.......",
        "......OHWO......",
        ".....OHWWWO.....",
        "....OHPAAAPO....",
        "...OHPAAAAPSO...",
        "...OPPAAAAPSO...",
        "...OPPPPPSSSO...",
        "....OPPPPSSO....",
        ".....OPPSSO.....",
        "......OSSO......",
        ".......OO.......",
        "................",
        "................",
        "................",
        "................",
        "................"
      ],
      [
        "................",
        ".......OO.......",
        "......OHHO......",
        ".....OHWWHO.....",
        "....OHPPAAPO....",
        "...OHPPAAAPSO...",
        "...OPPPAAAPSO...",
        "...OPPPPPSSSO...",
        "....OPPPPSSO....",
        ".....OPPSSO.....",
        "......OSSO......",
        ".......OO.......",
        "................",
        "................",
        "................",
        "................"
      ],
      [
        ".......OO.......",
        "......OHHO......",
        ".....OHAAHO.....",
        "....OHPWWAPO....",
        "...OHPPAAAPSO...",
        "...OPPPAAAPSO...",
        "...OPPPPPSSSO...",
        "....OPPPPSSO....",
        ".....OPPSSO.....",
        "......OSSO......",
        ".......OO.......",
        "................",
        "................",
        "................",
        "................",
        "................"
      ]
    ]
  },

  potion_heart: {
    description: "Bobbing crimson heart / vitality pickup (4 frames)",
    defaultPrimary: "#ef4444",
    defaultAccent: "#fca5a5",
    fps: 8,
    frames: [
      [
        "................",
        "................",
        "...OOOO..OOOO...",
        "..OHHHHOOHHHHO..",
        ".OHWWPPPOOPPPPO.",
        ".OHWPPPPPPPPPPO.",
        ".OPPPPPPPPPPPPO.",
        ".OSSPPPPPPPPSSO.",
        "..OSSPPPPPPSSO..",
        "...OSSPPPPSSO...",
        "....OSSPPSSO....",
        ".....OSSSSO.....",
        "......OSSO......",
        ".......OO.......",
        "................",
        "................"
      ],
      [
        "................",
        "...OOOO..OOOO...",
        "..OHHHHOOHHHHO..",
        ".OHWWPPPOOPPPPO.",
        ".OHWPPPPPPPPPPO.",
        ".OPPPPPPPPPPPPO.",
        ".OSSPPPPPPPPSSO.",
        "..OSSPPPPPPSSO..",
        "...OSSPPPPSSO...",
        "....OSSPPSSO....",
        ".....OSSSSO.....",
        "......OSSO......",
        ".......OO.......",
        "................",
        "................",
        "................"
      ],
      [
        "................",
        "................",
        "...OOOO..OOOO...",
        "..OHHHHOOHHHHO..",
        ".OHAAAPPOOPPPPO.",
        ".OHWWPPPPPPPPPO.",
        ".OPPPPPPPPPPPPO.",
        ".OSSPPPPPPPPSSO.",
        "..OSSPPPPPPSSO..",
        "...OSSPPPPSSO...",
        "....OSSPPSSO....",
        ".....OSSSSO.....",
        "......OSSO......",
        ".......OO.......",
        "................",
        "................"
      ],
      [
        "................",
        "................",
        "................",
        "...OOOO..OOOO...",
        "..OHHHHOOHHHHO..",
        ".OHWWPPPOOPPPPO.",
        ".OHWPPPPPPPPPPO.",
        ".OPPPPPPPPPPPPO.",
        ".OSSPPPPPPPPSSO.",
        "..OSSPPPPPPSSO..",
        "...OSSPPPPSSO...",
        "....OSSPPSSO....",
        ".....OSSSSO.....",
        "......OSSO......",
        ".......OO.......",
        "................"
      ]
    ]
  },

  fireball_fx: {
    description: "Flickering plasma / fireball projectile sprite (4 frames)",
    defaultPrimary: "#f97316",
    defaultAccent: "#fde047",
    fps: 12,
    frames: [
      [
        "................",
        "................",
        "......OOOO......",
        "....OOPPPPOO....",
        "...OPPPAAAPPO...",
        "..OPPAAWWAAPSO..",
        "..OPAAWWWWAPSO..",
        "..OPPAAWWAAPSO..",
        "...OPPPAAAPSO...",
        "....OSSPPSSO....",
        "......OOOO......",
        "................",
        "................",
        "................",
        "................",
        "................"
      ],
      [
        "................",
        ".....OO.........",
        "....OOPPOO......",
        "...OPPPAAAPOO...",
        "..OPPAAWWAAPPO..",
        ".OPPAAWWWWAPSO..",
        "..OPPAAWWAAPSO..",
        "...OPPPAAAPSO...",
        "....OSSPPSSO....",
        "......OOOO......",
        "................",
        "................",
        "................",
        "................",
        "................",
        "................"
      ],
      [
        "................",
        ".........OO.....",
        "......OOPPOO....",
        "...OOPPPAAAPO...",
        "..OPPAAWWAAPPO..",
        "..OPPAAWWWWAPSO.",
        "..OPPAAWWAAPSO..",
        "...OPPPAAAPSO...",
        "....OSSPPSSO....",
        "......OOOO......",
        "................",
        "................",
        "................",
        "................",
        "................",
        "................"
      ],
      [
        "................",
        "................",
        ".....OOOOOO.....",
        "...OOPPAAAPOO...",
        "..OPPAAWWAAPPO..",
        "..OPAAWWWWAPPO..",
        "..OPAAWWWWAPSO..",
        "..OPPAAWWAAPSO..",
        "...OPPPAAAPSO...",
        "....OSSPPSSO....",
        ".....OOOOOO.....",
        "................",
        "................",
        "................",
        "................",
        "................"
      ]
    ]
  }
});

export const SPRITE_PRESETS = Object.freeze(
  Object.fromEntries(Object.entries(ARCHETYPES).map(([k, v]) => [k, {
    description: v.description,
    defaultPrimary: v.defaultPrimary,
    defaultAccent: v.defaultAccent,
    frameCount: v.frames.length,
    fps: v.fps
  }]))
);

export const VALID_SPRITE_PRESETS = Object.freeze(Object.keys(ARCHETYPES));

function shade(rgb, factor) {
  return [
    Math.min(255, Math.max(0, Math.round(rgb[0] * factor))),
    Math.min(255, Math.max(0, Math.round(rgb[1] * factor))),
    Math.min(255, Math.max(0, Math.round(rgb[2] * factor)))
  ];
}

function lift(rgb, amount) {
  return [
    Math.min(255, Math.round(rgb[0] + (255 - rgb[0]) * amount)),
    Math.min(255, Math.round(rgb[1] + (255 - rgb[1]) * amount)),
    Math.min(255, Math.round(rgb[2] + (255 - rgb[2]) * amount))
  ];
}

export function synthesizeSpriteSheet(preset = "hero_knight", { primaryHex = "", accentHex = "", scale = 4 } = {}) {
  const kind = ARCHETYPES[preset] ? preset : "hero_knight";
  const arch = ARCHETYPES[kind];
  const pxScale = Math.max(1, Math.min(8, Math.round(Number(scale) || 4)));
  const primary = parseHexRgb(primaryHex || arch.defaultPrimary);
  const accent = parseHexRgb(accentHex || arch.defaultAccent);

  const palette = {
    O: [14, 16, 24, 255],
    P: [...primary, 255],
    H: [...lift(primary, 0.36), 255],
    S: [...shade(primary, 0.56), 255],
    A: [...accent, 255],
    W: [248, 250, 252, 255]
  };

  const baseW = 16;
  const baseH = 16;
  const frameW = baseW * pxScale;
  const frameH = baseH * pxScale;
  const frameCount = arch.frames.length;
  const sheetW = frameW * frameCount;
  const sheetH = frameH;
  const rgba = new Uint8Array(sheetW * sheetH * 4);

  for (let f = 0; f < frameCount; f++) {
    const grid = arch.frames[f];
    const xOff = f * frameW;
    for (let gy = 0; gy < baseH; gy++) {
      const row = grid[gy] || "................";
      for (let gx = 0; gx < baseW; gx++) {
        const ch = row[gx];
        const col = palette[ch];
        if (!col) continue;
        for (let sy = 0; sy < pxScale; sy++) {
          const py = gy * pxScale + sy;
          for (let sx = 0; sx < pxScale; sx++) {
            const px = xOff + gx * pxScale + sx;
            const p4 = (py * sheetW + px) * 4;
            rgba[p4] = col[0];
            rgba[p4 + 1] = col[1];
            rgba[p4 + 2] = col[2];
            rgba[p4 + 3] = col[3];
          }
        }
      }
    }
  }

  const atlas = {
    meta: {
      generator: "ZeroBloc MCP by NEANT TV",
      preset: kind,
      size: { w: sheetW, h: sheetH },
      frameSize: { w: frameW, h: frameH },
      frameCount,
      fps: arch.fps
    },
    frames: Array.from({ length: frameCount }, (_, i) => ({
      name: `${kind}_${i}`,
      x: i * frameW,
      y: 0,
      w: frameW,
      h: frameH
    })),
    animations: {
      default: { frames: Array.from({ length: frameCount }, (_, i) => i), fps: arch.fps, loop: true }
    }
  };

  return {
    preset: kind,
    width: sheetW,
    height: sheetH,
    frameWidth: frameW,
    frameHeight: frameH,
    frameCount,
    fps: arch.fps,
    png: encodeRgbaPng(sheetW, sheetH, rgba),
    atlas
  };
}

export function generateSpriteSheetFiles({
  preset = "hero_knight",
  name = "",
  projectDir = ".",
  primaryHex = "",
  accentHex = "",
  scale = 4,
  workspaceRoot = process.cwd()
} = {}) {
  const kind = ARCHETYPES[preset] ? preset : "hero_knight";
  const slug = assertSafeSlug(name || kind, "sprite name");
  const absProject = resolveInWorkspace(projectDir || ".", workspaceRoot, { mustExist: false, allowRoot: true });
  const outDir = resolveInWorkspace(path.join(absProject, "assets", "sprites"), workspaceRoot, { mustExist: false, allowRoot: false });
  fs.mkdirSync(outDir, { recursive: true });

  const sheet = synthesizeSpriteSheet(kind, { primaryHex, accentHex, scale });
  const pngPath = path.join(outDir, `${slug}.png`);
  const atlasPath = path.join(outDir, `${slug}.json`);
  sheet.atlas.meta.image = `${slug}.png`;

  fs.writeFileSync(pngPath, sheet.png);
  fs.writeFileSync(atlasPath, `${JSON.stringify(sheet.atlas, null, 2)}\n`, "utf8");

  return {
    ok: true,
    preset: kind,
    description: ARCHETYPES[kind].description,
    slug,
    pngPath,
    atlasPath,
    bytes: sheet.png.length,
    sheetSize: { width: sheet.width, height: sheet.height },
    frameSize: { width: sheet.frameWidth, height: sheet.frameHeight },
    frameCount: sheet.frameCount,
    fps: sheet.fps,
    canvasSnippet: `ctx.drawImage(img, frameIdx * ${sheet.frameWidth}, 0, ${sheet.frameWidth}, ${sheet.frameHeight}, x, y, ${sheet.frameWidth}, ${sheet.frameHeight});`
  };
}
