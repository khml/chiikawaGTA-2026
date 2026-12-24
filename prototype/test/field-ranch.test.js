import assert from "node:assert/strict";
import { test } from "node:test";
import { ANIMAL_RADIUS, NOTICE_DISTANCE, Ranch, TOUCH_REACH } from "../src/areas/field/ranch.ts";
import { PEN, penThings } from "../src/areas/field/wide-plan.ts";
import { BODY_RADIUS, resolvePosition, square } from "../src/movement.ts";

const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const STEP = 1 / 30;
const things = penThings();
const middle = { x: (PEN.minX + PEN.maxX) / 2, z: (PEN.minZ + PEN.maxZ) / 2 };
const person = (p, speed = 0) => ({ x: p.x, z: p.z, speed });
const run = (ranch, seconds, visitor = null, others = []) => {
  for (let i = 0; i < seconds / STEP; i++) ranch.update(STEP, visitor, others);
};

/** 動物が柵の中にいて、物、動物どうし、people のどれにも重ならないこと。 */
function assertClear(ranch, people = []) {
  ranch.animals.forEach((a, i) => {
    assert.ok(a.x >= PEN.minX + ANIMAL_RADIUS - 1e-6 && a.x <= PEN.maxX - ANIMAL_RADIUS + 1e-6, `x ${a.x}`);
    assert.ok(a.z >= PEN.minZ + ANIMAL_RADIUS - 1e-6 && a.z <= PEN.maxZ - ANIMAL_RADIUS + 1e-6, `z ${a.z}`);
    assert.ok(gap(a, resolvePosition(a, things, [square(100)], ANIMAL_RADIUS)) < 0.01, "物に重なる");
    for (const o of [...people, ...ranch.animals.slice(i + 1).map(({ x, z }) => ({ x, z, r: ANIMAL_RADIUS }))]) {
      assert.ok(gap(a, o) > ANIMAL_RADIUS + o.r - 0.02, `重なる ${gap(a, o)}`);
    }
  });
}

test("だれもいなくても、柵の中を歩き回る", () => {
  const ranch = new Ranch(PEN, things);
  const start = ranch.animals.map(({ x, z }) => ({ x, z }));
  let moved = start.map(() => 0);
  for (let i = 0; i < 120 / STEP; i++) {
    ranch.update(STEP, null);
    assertClear(ranch);
    moved = ranch.animals.map((a, k) => Math.max(moved[k], gap(a, start[k])));
  }
  assert.ok(moved.every((d) => d > 1), `${moved}`);
});

test("人が歩いて近づくと寄ってくるが、重ならない", () => {
  const ranch = new Ranch(PEN, things);
  const [a] = ranch.animals;
  const at = { x: a.x > middle.x ? a.x - 3 : a.x + 3, z: a.z };
  run(ranch, 5, person(at));
  assert.ok(gap(a, at) < 1.6, `${gap(a, at)}`);
  assertClear(ranch, [{ ...at, r: BODY_RADIUS }]);
});

test("走って近づくと、少し離れる", () => {
  const ranch = new Ranch(PEN, things);
  run(ranch, 8, person(middle));
  const [a] = ranch.animals;
  const before = gap(a, middle);
  assert.ok(before < NOTICE_DISTANCE);
  run(ranch, 1, person(middle, 2.4));
  assert.ok(gap(a, middle) > before + 0.5, `${before} -> ${gap(a, middle)}`);
});

test("人が隅まで追い込んでも、柵の外へ出ず、人や仲間と重ならない", () => {
  const ranch = new Ranch(PEN, things);
  const corners = [[PEN.minX, PEN.minZ], [PEN.maxX, PEN.maxZ], [PEN.maxX, PEN.minZ], [PEN.minX, PEN.maxZ]];
  let at = { ...middle };
  for (const [x, z] of [...corners, ...corners]) {
    const to = { x: x < middle.x ? x + 0.4 : x - 0.4, z: z < middle.z ? z + 0.4 : z - 0.4 };
    const from = at;
    for (let i = 1; i <= 400; i++) {
      at = { x: from.x + ((to.x - from.x) * i) / 400, z: from.z + ((to.z - from.z) * i) / 400 };
      const friend = { x: at.x, z: Math.min(PEN.maxZ - 1, at.z + 0.9), r: BODY_RADIUS };
      ranch.update(STEP, person(at, i % 200 < 100 ? 2.4 : 0.9), [friend]);
      assertClear(ranch, [{ ...at, r: BODY_RADIUS }, friend]);
    }
  }
});

test("手の届く動物をなでると喜び、草をあげると食べる。終わるまで同じことは重ならない", () => {
  for (const act of ["pet", "feed"]) {
    const ranch = new Ranch(PEN, things);
    const [a] = ranch.animals;
    const near = ranch.nearest({ x: a.x + 1, z: a.z });
    assert.equal(near.index, 0);
    assert.equal(ranch[act](near.index), true);
    assert.equal(a.mood, act === "pet" ? "happy" : "eating");
    assert.equal(ranch[act](near.index), false);
    const at = { x: a.x, z: a.z };
    run(ranch, 2);
    assert.ok(gap(a, at) < 0.01, "反応している間は歩かない");
    run(ranch, 4);
    assert.equal(ranch[act](near.index), true);
  }
});

test("手の届かない動物と、離れようとしている動物には、触れない", () => {
  const ranch = new Ranch(PEN, things);
  assert.equal(ranch.nearest({ x: PEN.minX - 20, z: 0 }), null);
  const [a] = ranch.animals;
  const at = { x: a.x + TOUCH_REACH - 0.2, z: a.z };
  ranch.update(STEP, person(at, 2.4));
  assert.equal(a.mood, "shy");
  assert.equal(ranch.pet(0), false);
});
