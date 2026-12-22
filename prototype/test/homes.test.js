import assert from "node:assert/strict";
import { test } from "node:test";
import { fieldArea } from "../src/areas/field/area.js";
import { meadow } from "../src/areas/meadow/area.js";
import { CAVE_FURNITURE, CAVE_WALL_RADIUS, fromHome } from "../src/homes.js";
import { HALF_SIZE } from "../src/layout.js";
import { BODY_RADIUS, resolvePosition, square } from "../src/movement.js";

const STEP = 0.1;
const cave = fieldArea.landmarks.find(({ kind }) => kind === "cave");
const obstacles = [...fieldArea.plants.map(({ x, z, solid }) => ({ x, z, r: solid })), ...fieldArea.solids];
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** 当たり判定を受けながら from から to へまっすぐ進み、たどり着いた位置を返す。 */
function walk(from, to) {
  const steps = Math.ceil(gap(from, to) / STEP);
  const stride = { x: (to.x - from.x) / steps, z: (to.z - from.z) / steps };
  let p = from;
  for (let i = 0; i < steps; i++) p = resolvePosition({ x: p.x + stride.x, z: p.z + stride.z }, obstacles, [square(HALF_SIZE)]);
  return p;
}

const inside = () => fromHome(cave, 0, 0.3);
const outside = () => fromHome(cave, 0, CAVE_WALL_RADIUS + 1.2);

test("洞窟には、正面の入口から歩いて入り、外へ戻れる", () => {
  assert.ok(gap(walk(outside(), inside()), inside()) < 0.05);
  assert.ok(gap(walk(inside(), outside()), outside()) < 0.05);
});

test("洞窟の中からは、入口のほかの壁を通り抜けられない", () => {
  for (let degrees = 70; degrees <= 290; degrees += 5) {
    const a = (degrees * Math.PI) / 180;
    const target = fromHome(cave, Math.sin(a) * 6, 0.3 + Math.cos(a) * 6);
    assert.ok(gap(walk(inside(), target), cave) < CAVE_WALL_RADIUS, `${degrees}度`);
  }
});

test("洞窟の家具には、体の半径より近づけない", () => {
  assert.ok(CAVE_FURNITURE.length >= 3);
  for (const item of CAVE_FURNITURE) {
    const center = fromHome(cave, item.x, item.z);
    assert.ok(gap(walk(inside(), center), center) >= item.r + BODY_RADIUS - 0.01, item.kind);
  }
});

test("草原のおうちには、めり込めない", () => {
  const home = meadow.landmarks.find(({ kind }) => kind === "home");
  assert.ok(meadow.solids.some((o) => o.x === home.x && o.z === home.z && o.r >= 1.8));
});
