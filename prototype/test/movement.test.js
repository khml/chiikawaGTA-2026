import assert from "node:assert/strict";
import { test } from "node:test";
import { BODY_RADIUS, inputDirection, resolvePosition, turnToward } from "../src/movement.ts";

const near = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} ≒ ${expected}`);

test("前入力はカメラの向いている方向へ進む", () => {
  const ahead = inputDirection({ forward: true }, 0);
  near(ahead.x, 0);
  near(ahead.z, -1);
  const turned = inputDirection({ forward: true }, Math.PI / 2);
  near(turned.x, -1);
  near(turned.z, 0);
});

test("右入力はカメラから見て右へ進む", () => {
  const d = inputDirection({ right: true }, 0);
  near(d.x, 1);
  near(d.z, 0);
});

test("斜め入力でも速くならない", () => {
  const d = inputDirection({ forward: true, right: true }, 0.7);
  near(Math.hypot(d.x, d.z), 1);
});

test("反対方向の同時入力では動かない", () => {
  assert.deepEqual(inputDirection({ left: true, right: true }, 1), { x: 0, z: 0 });
});

test("建物の壁の手前で止まる", () => {
  const box = { minX: 1, maxX: 3, minZ: -1, maxZ: 1 };
  near(resolvePosition({ x: 0.9, z: 0 }, [box], 20).x, 1 - BODY_RADIUS);
});

test("建物の中に入り込んでも外へ出る", () => {
  const box = { minX: 1, maxX: 3, minZ: -1, maxZ: 1 };
  near(resolvePosition({ x: 2.8, z: 0 }, [box], 20).x, 3 + BODY_RADIUS);
});

test("木の中心にいても外へ出る", () => {
  const p = resolvePosition({ x: 2, z: 2 }, [{ x: 2, z: 2, r: 0.3 }], 20);
  near(Math.hypot(p.x - 2, p.z - 2), 0.3 + BODY_RADIUS);
});

test("町の端より外へは出ない", () => {
  near(resolvePosition({ x: 99, z: 0 }, [], 20).x, 20 - BODY_RADIUS);
});

test("振り向きは近い方の回転を選ぶ", () => {
  assert.ok(turnToward(3, -3, 0.5) > 3);
});

/** 障害物を1つも飛ばさずに、並び順のまま3回ずつ押し戻す、元の決まりどおりの計算。 */
function pushedByAll(position, obstacles, radius) {
  let p = position;
  const away = (o) => {
    const [dx, dz] = [p.x - o.x, p.z - o.z];
    const [distance, reach] = [Math.hypot(dx, dz), radius + o.r];
    if (distance >= reach) return p;
    return distance ? { x: o.x + (dx / distance) * reach, z: o.z + (dz / distance) * reach } : { x: o.x + reach, z: o.z };
  };
  const out = (o) => {
    const near = { x: Math.max(o.minX, Math.min(p.x, o.maxX)), z: Math.max(o.minZ, Math.min(p.z, o.maxZ)), r: 0 };
    if (near.x !== p.x || near.z !== p.z) return away(near);
    return [
      { depth: p.x - o.minX, x: o.minX - radius, z: p.z }, { depth: o.maxX - p.x, x: o.maxX + radius, z: p.z },
      { depth: p.z - o.minZ, x: p.x, z: o.minZ - radius }, { depth: o.maxZ - p.z, x: p.x, z: o.maxZ + radius },
    ].reduce((a, b) => (a.depth <= b.depth ? a : b));
  };
  for (let i = 0; i < 3; i++) for (const o of obstacles) p = "r" in o ? away(o) : out(o);
  return p;
}

test("離れた障害物を飛ばしても、込み合った所で押し戻される先は、すべてを順に調べたときと1桁も違わない", () => {
  let seed = 7;
  const random = (least, most) => least + ((seed = (seed * 16807) % 2147483647) / 2147483647) * (most - least);
  const obstacles = Array.from({ length: 120 }, (_, i) => {
    const [x, z] = [random(-15, 15), random(-15, 15)];
    return i % 3 ? { x, z, r: random(0.1, 1.5) } : { minX: x, maxX: x + random(0.2, 3), minZ: z, maxZ: z + random(0.2, 3) };
  });
  let moved = 0;
  for (let i = 0; i < 4000; i++) {
    // 角や、ちょうど触れる所も入るよう、半分は障害物の真上から始める
    const o = obstacles[i % obstacles.length];
    const from = i % 2 ? { x: random(-15, 15), z: random(-15, 15) } : { x: o.x ?? o.minX, z: o.z ?? o.maxZ };
    const { x, z } = resolvePosition(from, obstacles, 100, BODY_RADIUS);
    const expected = pushedByAll(from, obstacles, BODY_RADIUS);
    assert.deepEqual([x, z], [expected.x, expected.z]);
    if (x !== from.x) moved++;
  }
  assert.ok(moved > 1000);
});
