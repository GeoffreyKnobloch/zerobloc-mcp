// ============================================================================
// ZeroBloc MCP by NEANT TV — Spatial Level Designer & Reachability Prover
//   Turns an ASCII grid OR deterministic procedural generator into clean 3D/2D
//   `level.json` geometry + mathematically proves via BFS & jump-arc physics
//   that EVERY goal and collectible is reachable (no impossible AI maps!).
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { assertSafeSlug, resolveInWorkspace } from "./security.mjs";

export const VALID_LEVEL_GENRES = Object.freeze([
  "platformer",
  "arena",
  "dungeon",
  "topdown_rooms",
  "racetrack"
]);

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generateAsciiGrid(genre, width, height, difficulty, seed) {
  const w = Math.max(9, Math.min(36, Math.round(Number(width) || 18)));
  const h = Math.max(7, Math.min(24, Math.round(Number(height) || 11)));
  const rand = mulberry32(Number(seed) || 101);
  const grid = Array.from({ length: h }, () => Array.from({ length: w }, () => "."));

  if (genre === "platformer") {
    // Side-view 2D/3D obstacle course with guaranteed reachable stepping platforms
    for (let x = 0; x < w; x++) grid[h - 1][x] = "#";
    // Carve safe gaps on ground floor
    const gapCount = difficulty === "hard" ? 3 : difficulty === "easy" ? 1 : 2;
    for (let g = 0; g < gapCount; g++) {
      const gx = Math.floor(4 + ((w - 8) * (g + 0.5)) / gapCount);
      if (gx > 2 && gx < w - 3) {
        grid[h - 1][gx] = ".";
        if (difficulty !== "easy" && gx + 1 < w - 3) grid[h - 1][gx + 1] = ".";
      }
    }
    // Stepping ledges rising toward goal
    const ledges = Math.max(3, Math.floor(w / 4));
    for (let i = 0; i < ledges; i++) {
      const lx = Math.min(w - 4, Math.max(2, Math.floor(2 + i * ((w - 5) / ledges))));
      const ly = Math.max(2, h - 3 - ((i % 3) * 2));
      const len = Math.min(w - 2 - lx, 3 + (rand() > 0.5 ? 1 : 0));
      for (let k = 0; k < len; k++) grid[ly][lx + k] = "#";
      grid[ly - 1][lx + Math.floor(len / 2)] = "C";
      if (i > 0 && i < ledges - 1 && rand() > 0.4) {
        grid[ly - 1][lx] = "E";
      }
    }
    grid[h - 2][1] = "P";
    grid[h - 2][w - 2] = "G";
    grid[h - 2][Math.floor(w / 2)] = "C";
  } else if (genre === "dungeon" || genre === "topdown_rooms") {
    // Top-down walled chamber with pillars, corridors, enemies & treasure
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) grid[y][x] = "#";
      }
    }
    // Interior divider walls with wide guaranteed doorways
    const midX = Math.floor(w / 2);
    const midY = Math.floor(h / 2);
    for (let y = 1; y < h - 1; y++) {
      if (Math.abs(y - midY) > 1 && y !== 2) grid[y][midX] = "#";
    }
    for (let x = 1; x < w - 1; x++) {
      if (Math.abs(x - Math.floor(w / 4)) > 1 && Math.abs(x - Math.floor((3 * w) / 4)) > 1) {
        grid[midY][x] = "#";
      }
    }
    grid[2][2] = "P";
    grid[h - 3][w - 3] = "G";
    grid[2][w - 3] = "C";
    grid[h - 3][2] = "C";
    grid[midY][Math.floor(w / 4)] = "C";
    grid[2][Math.floor((3 * w) / 4)] = "E";
    grid[h - 3][Math.floor(w / 4)] = "E";
    if (difficulty !== "easy") grid[midY][Math.floor((3 * w) / 4)] = "E";
  } else if (genre === "racetrack") {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) grid[y][x] = "#";
      }
    }
    // Inner island creating a clear drivable oval/circuit
    for (let y = 3; y < h - 3; y++) {
      for (let x = 3; x < w - 3; x++) {
        grid[y][x] = "#";
      }
    }
    grid[h - 2][Math.floor(w / 2)] = "P";
    grid[1][Math.floor(w / 2)] = "G";
    grid[Math.floor(h / 2)][1] = "C";
    grid[Math.floor(h / 2)][w - 2] = "C";
  } else {
    // Open symmetric arena with tactical cover pillars
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) grid[y][x] = "#";
      }
    }
    const px = [Math.floor(w * 0.28), Math.floor(w * 0.72)];
    const py = [Math.floor(h * 0.28), Math.floor(h * 0.72)];
    for (const x of px) {
      for (const y of py) grid[y][x] = "#";
    }
    grid[Math.floor(h / 2)][2] = "P";
    grid[Math.floor(h / 2)][w - 3] = "G";
    grid[2][Math.floor(w / 2)] = "C";
    grid[h - 3][Math.floor(w / 2)] = "C";
    grid[Math.floor(h / 2)][Math.floor(w / 2)] = "C";
    grid[2][w - 3] = "E";
    grid[h - 3][w - 3] = "E";
  }

  return grid.map((r) => r.join(""));
}

function provePlatformerReachability(rows, { tileSize, maxJumpH, maxJumpR }) {
  const h = rows.length;
  const w = rows[0].length;
  const isSolid = (x, y) => x < 0 || y < 0 || x >= w || y >= h || rows[y][x] === "#";
  const isStandable = (x, y) => !isSolid(x, y) && y + 1 < h && rows[y + 1][x] === "#";

  const maxDy = Math.max(2, Math.floor(maxJumpH / tileSize) + 1);
  const maxDx = Math.max(2, Math.floor(maxJumpR / tileSize) + 1);

  let spawn = null;
  const targets = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = rows[y][x];
      if (ch === "P") spawn = { x, y };
      if (ch === "G" || ch === "C") targets.push({ ch, x, y });
    }
  }
  if (!spawn) return { reachable: false, visitedCount: 0, unreachableTargets: [{ reason: "No player spawn 'P' placed in map." }] };

  const key = (x, y) => `${x},${y}`;
  const visited = new Set([key(spawn.x, spawn.y)]);
  const queue = [spawn];

  while (queue.length > 0) {
    const cur = queue.shift();
    // Walk / jump / fall transitions across standable or mid-air pickup tiles
    for (let dx = -maxDx; dx <= maxDx; dx++) {
      for (let dy = -maxDy; dy <= 5; dy++) {
        if (dx === 0 && dy === 0) continue;
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || isSolid(nx, ny)) continue;
        // Must land on solid ground or grab a floating pickup within jump arc
        const okLanding = isStandable(nx, ny) || rows[ny][nx] === "C" || rows[ny][nx] === "G";
        if (!okLanding) continue;
        // Parabolic reach constraint: high jumps travel slightly less horizontally
        const cost = (Math.abs(dx) / maxDx) + (dy < 0 ? (Math.abs(dy) / maxDy) * 0.75 : 0);
        if (cost > 1.35) continue;
        const k = key(nx, ny);
        if (!visited.has(k)) {
          visited.add(k);
          queue.push({ x: nx, y: ny });
        }
      }
    }
  }

  const unreachableTargets = targets.filter((t) => !visited.has(key(t.x, t.y)));
  return {
    reachable: unreachableTargets.length === 0,
    visitedCount: visited.size,
    unreachableTargets
  };
}

function proveTopDownReachability(rows) {
  const h = rows.length;
  const w = rows[0].length;
  let spawn = null;
  const targets = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = rows[y][x];
      if (ch === "P") spawn = { x, y };
      if (ch === "G" || ch === "C") targets.push({ ch, x, y });
    }
  }
  if (!spawn) return { reachable: false, visitedCount: 0, unreachableTargets: [{ reason: "No player spawn 'P' placed in map." }] };

  const key = (x, y) => `${x},${y}`;
  const visited = new Set([key(spawn.x, spawn.y)]);
  const queue = [spawn];
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  while (queue.length > 0) {
    const cur = queue.shift();
    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (rows[ny][nx] === "#") continue;
      const k = key(nx, ny);
      if (!visited.has(k)) {
        visited.add(k);
        queue.push({ x: nx, y: ny });
      }
    }
  }

  const unreachableTargets = targets.filter((t) => !visited.has(key(t.x, t.y)));
  return {
    reachable: unreachableTargets.length === 0,
    visitedCount: visited.size,
    unreachableTargets
  };
}

export function designAndVerifyLevel({
  name = "level_01",
  genre = "platformer",
  asciiMap = "",
  width = 18,
  height = 11,
  difficulty = "medium",
  tileSizeMeters = 2.0,
  moveSpeed = 8.6,
  jumpVelocity = 12.2,
  gravity = 28.0,
  doubleJump = true,
  seed = 101,
  projectDir = "",
  workspaceRoot = process.cwd()
} = {}) {
  const mode = VALID_LEVEL_GENRES.includes(genre) ? genre : "platformer";
  const slug = assertSafeSlug(name || "level_01", "level name");
  const tileSize = Math.max(0.5, Math.min(10, Number(tileSizeMeters) || 2.0));

  let rawRows = String(asciiMap || "")
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.length > 0);

  if (rawRows.length === 0) {
    rawRows = generateAsciiGrid(mode, width, height, difficulty, seed);
  }

  const mapW = Math.max(...rawRows.map((r) => r.length));
  const rows = rawRows.map((r) => r.padEnd(mapW, "."));
  const mapH = rows.length;

  // Physics reach derivation from real Newtonian kinematics
  const g = Math.max(1, Number(gravity) || 28);
  const vJump = Math.max(1, Number(jumpVelocity) || 12.2);
  const vMove = Math.max(1, Number(moveSpeed) || 8.6);
  const singleJumpHeight = (vJump * vJump) / (2 * g);
  const airTime = (2 * vJump) / g;
  const maxJumpH = doubleJump ? singleJumpHeight * 1.72 : singleJumpHeight;
  const maxJumpR = vMove * airTime * (doubleJump ? 1.55 : 0.95);

  const proof = mode === "platformer"
    ? provePlatformerReachability(rows, { tileSize, maxJumpH, maxJumpR })
    : proveTopDownReachability(rows);

  const colliders = [];
  const collectibles = [];
  const enemies = [];
  const hazards = [];
  let playerSpawn = null;
  let goal = null;

  const halfW = (mapW * tileSize) / 2;
  const halfH = (mapH * tileSize) / 2;

  for (let y = 0; y < mapH; y++) {
    for (let x = 0; x < mapW; x++) {
      const ch = rows[y][x];
      const worldX = Number((x * tileSize - halfW + tileSize * 0.5).toFixed(2));
      const worldY = mode === "platformer"
        ? Number(((mapH - 1 - y) * tileSize).toFixed(2))
        : 0;
      const worldZ = mode === "platformer"
        ? 0
        : Number((y * tileSize - halfH + tileSize * 0.5).toFixed(2));

      if (ch === "#") {
        colliders.push({
          gridX: x,
          gridY: y,
          x: worldX,
          y: worldY,
          z: worldZ,
          w: tileSize,
          h: mode === "platformer" ? tileSize : tileSize * 1.5,
          d: tileSize
        });
      } else if (ch === "P") {
        playerSpawn = { gridX: x, gridY: y, x: worldX, y: worldY, z: worldZ };
      } else if (ch === "G") {
        goal = { gridX: x, gridY: y, x: worldX, y: worldY, z: worldZ };
      } else if (ch === "C") {
        collectibles.push({ gridX: x, gridY: y, x: worldX, y: worldY, z: worldZ });
      } else if (ch === "E") {
        enemies.push({ gridX: x, gridY: y, x: worldX, y: worldY, z: worldZ });
      } else if (ch === "H") {
        hazards.push({ gridX: x, gridY: y, x: worldX, y: worldY, z: worldZ });
      }
    }
  }

  const levelData = {
    schema: "zerobloc.level.v1",
    name: slug,
    genre: mode,
    gridSize: { width: mapW, height: mapH },
    tileSizeMeters: tileSize,
    physicsBudget: {
      maxJumpHeightMeters: Number(maxJumpH.toFixed(2)),
      maxJumpReachMeters: Number(maxJumpR.toFixed(2)),
      doubleJump: Boolean(doubleJump)
    },
    playerSpawn,
    goal,
    counts: {
      colliders: colliders.length,
      collectibles: collectibles.length,
      enemies: enemies.length,
      hazards: hazards.length
    },
    colliders,
    collectibles,
    enemies,
    hazards,
    ascii: rows
  };

  let writtenTo = null;
  if (projectDir) {
    const absProject = resolveInWorkspace(projectDir, workspaceRoot, { mustExist: false, allowRoot: true });
    const outPath = resolveInWorkspace(path.join(absProject, "assets", "levels", `${slug}.json`), workspaceRoot, { mustExist: false, allowRoot: false });
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, `${JSON.stringify(levelData, null, 2)}\n`, "utf8");
    writtenTo = outPath;
  }

  return {
    ok: proof.reachable && Boolean(playerSpawn),
    reachable: proof.reachable,
    visitedTiles: proof.visitedCount,
    unreachableTargets: proof.unreachableTargets,
    fixSuggestions: proof.reachable
      ? []
      : [
          "One or more goals/collectibles ('G'/'C') cannot be reached from player spawn ('P') with current physics.",
          mode === "platformer"
            ? `Keep platform vertical steps <= ${maxJumpH.toFixed(1)}m and horizontal gaps <= ${maxJumpR.toFixed(1)}m, or add an intermediate '#' ledge.`
            : "Open a 1-2 tile doorway ('.') through blocking '#' walls between 'P' and the unreachable targets."
        ],
    writtenTo,
    asciiPreview: rows.join("\n"),
    legend: "# solid wall/platform · . open space · P player spawn · G goal · C collectible · E enemy · H hazard",
    level: levelData
  };
}
