import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BASE_RADIUS, creekCircles, deckSpots, doorOf, doorSpots, keepOnDeck, scopeOf, startGlide, stepGlide, WALK_INNER, WALK_OUTER,
} from "../src/areas/meadow/tower.ts";
import { meadow } from "../src/areas/meadow/area.js";
import { RESERVED } from "../src/areas/meadow/outskirts.js";
import { BODY_RADIUS, resolvePosition } from "../src/movement.ts";

const center = RESERVED.tower;
const gap = (a, b = center) => Math.hypot(a.x - b.x, a.z - b.z);
const onDeck = (p) => gap(p) >= WALK_INNER - 1e-9 && gap(p) <= WALK_OUTER + 1e-9;

test("展望台の扉の前は、空けた場所の中にあり、物に当たらずに立てる", () => {
  for (const spot of [doorOf(center), ...doorSpots(center)]) {
    assert.ok(gap(spot) < center.r);
    const stood = resolvePosition(spot, meadow.solids, [{ minX: -60, maxX: 60, minZ: -60, maxZ: 60 }]);
    assert.ok(gap(stood, spot) < 0.01);
  }
});

test("塔の胴は、地上では通り抜けられない", () => {
  const stood = resolvePosition(center, meadow.solids, [{ minX: -60, maxX: 60, minZ: -60, maxZ: 60 }]);
  assert.ok(gap(stood) >= BASE_RADIUS + BODY_RADIUS - 1e-6);
});

test("上では、外へ歩いても内へ歩いても、歩ける輪から出ない", () => {
  for (const r of [0, 0.5, 2.5, 3.6, 20]) {
    for (let a = 0; a < 6; a++) assert.ok(onDeck(keepOnDeck(center, { x: center.x + Math.sin(a) * r, z: center.z + Math.cos(a) * r })));
  }
});

test("昇った4人は上の床に並び、望遠鏡の前には立たない", () => {
  for (const spot of deckSpots(center, 4)) {
    assert.ok(onDeck(spot));
    assert.ok(gap(spot, scopeOf(center)) > 0.9);
  }
  assert.ok(onDeck(scopeOf(center)));
});

function fly(heading, { landing = (p) => p, hurried = false } = {}) {
  const glide = { ...startGlide(deckSpots(center, 1)[0], 9, heading), hurried };
  const path = [];
  for (let i = 0; i < 3000 && !glide.done; i++) {
    stepGlide(glide, 1 / 60, { heading, center, limit: 55, landing });
    path.push({ ...glide });
  }
  return { glide, path };
}

test("滑空は、ゆっくり下りながら遠くまで進み、地面で終わる", () => {
  const { glide, path } = fly(Math.PI / 4);
  assert.ok(glide.done);
  assert.equal(glide.height, 0);
  assert.ok(gap(glide) > 25);
  assert.ok(path.length > 60 * 10);
});

test("滑空は、どの向きでもエリアの囲いの内側に留まる", () => {
  for (let a = 0; a < 6; a++) {
    for (const p of fly(a).path) assert.ok((p.x ** 4 + p.z ** 4) ** 0.25 <= 55 + 1e-9);
  }
});

test("降りられない所の上では、降りられる所まで行ってから着く", () => {
  const spot = { x: -20, z: -20 };
  const { glide } = fly(0, { landing: () => spot });
  assert.ok(glide.done);
  assert.deepEqual([glide.x, glide.z], [spot.x, spot.z]);
});

test("急いで着地すると、数秒で降りる", () => {
  const { glide, path } = fly(Math.PI / 4, { hurried: true });
  assert.ok(glide.done);
  assert.ok(path.length < 60 * 3);
});

test("小川は、降りる所の候補からふさがれる", () => {
  const circles = creekCircles(meadow.outskirts.creek);
  for (const point of meadow.outskirts.creek) assert.ok(circles.some((c) => gap(c, point) < 0.3));
});
