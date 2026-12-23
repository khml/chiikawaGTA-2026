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
