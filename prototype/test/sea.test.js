import assert from "node:assert/strict";
import { test } from "node:test";
import { beach, LADDER_HALF, rope } from "../src/areas/beach/area.js";
import { meadow } from "../src/areas/meadow/area.js";
import { slide } from "../src/shove.js";
import { BODY_RADIUS, resolvePosition } from "../src/movement.js";
import { createSea, openWater, SWIM_DEPTH, SWIM_FROM, SwimRing, WADE_WIDTH } from "../src/sea.js";
import { CAR_RADIUS, collideCar, driveCar } from "../src/vehicle.js";
import { createWorld } from "../src/world.js";

const world = createWorld([meadow, beach]);
const [, area] = world.areas;
const { shoreAt, pier, rental } = beach.sea;
const sea = createSea(world.areas);
const nearSea = area.obstacles.filter((o) => (o.z ?? o.maxZ) > area.center.z + 5);
const at = (x, z) => ({ x: x + area.center.x, z: z + area.center.z });
const local = (p) => ({ x: p.x - area.center.x, z: p.z - area.center.z });
const walls = { shore: nearSea, wade: openWater(nearSea, "wade"), swim: openWater(nearSea, "swim") };
const STEP = 0.1;
const move = (p, { x, z }, solid) => resolvePosition({ x: p.x + x * STEP, z: p.z + z * STEP }, solid, world.bounds);
const onPier = ({ x, z }) => Math.abs(x - pier.x) < pier.half && z < pier.to;

const offshore = [];
for (let x = -25; x <= 25; x += 1.25) {
  for (let z = 20; z <= 27.8; z += 0.65) {
    const p = resolvePosition(at(x, z), walls.swim, world.bounds);
    if (sea.isOffshore(p)) offshore.push(p);
  }
}
const DIRECTIONS = Array.from({ length: 12 }, (_, i) => ({ x: Math.sin((i * Math.PI) / 6), z: Math.cos((i * Math.PI) / 6) }));

test("沖へ行くほど深くなり、3mを過ぎると泳ぐ深さになる。桟橋の上と砂浜は陸のまま", () => {
  let last = 0;
  for (let out = 0; out <= 8; out += 0.2) {
    const depth = sea.depthAt(at(-5, shoreAt(-5) + out));
    assert.ok(depth >= last);
    assert.equal(depth > SWIM_FROM, out > WADE_WIDTH + 0.36, `${out}`);
    last = depth;
  }
  assert.equal(last, SWIM_DEPTH);
  assert.equal(sea.depthAt(at(-5, 12)), 0);
  assert.equal(sea.depthAt(at(pier.x, pier.to - 0.5)), 0);
});

test("海のないところは、どこも陸として答える", () => {
  const dry = createSea(createWorld([meadow]).areas);
  assert.equal(dry.depthAt({ x: 0, z: 100 }), 0);
  assert.equal(dry.rentalGap({ x: 0, z: 0 }), null);
});

test("沖のどこからでも、浜へ戻る向きに進めば、浅い所まで戻れる", () => {
  assert.ok(offshore.length > 300);
  for (const start of offshore) {
    let p = start;
    for (let i = 0; i < 400 && sea.isOffshore(p); i++) p = move(p, sea.homeward(p), walls.swim);
    assert.ok(!sea.isOffshore(p), JSON.stringify(local(start)));
  }
});

test("どちらへ泳ぎ続けても、ロープの外、囲いの裏、桟橋の中へは入らない", () => {
  for (const start of offshore.filter((_, i) => i % 3 === 0)) {
    for (const direction of DIRECTIONS) {
      let p = start;
      const beside = local(start).z < pier.to - 0.5;
      for (let i = 0; i < 300; i++) {
        p = move(p, direction, walls.swim);
        const q = local(p);
        assert.ok(Math.abs(q.x) <= rope.x && q.z <= rope.z, `${JSON.stringify(q)}`);
        if (beside && q.z > shoreAt(q.x) && q.z < pier.to - 0.5) assert.ok(!onPier(q), `${JSON.stringify(q)}`);
        if (!sea.isOffshore(p)) break;
      }
    }
  }
});

test("はしごの所から桟橋へ上がれて、先端から海へ出られる。通れるのは、はしごの幅だけ", () => {
  const cross = (x, from, to, solid) => {
    let p = at(x, from);
    for (let i = 0; i < 60; i++) {
      const q = move(p, { x: 0, z: Math.sign(to - from) }, solid);
      if ((local(p).z < pier.to) !== (local(q).z < pier.to)) assert.ok(Math.abs(local(q).x - pier.x) < LADDER_HALF);
      p = q;
    }
    return local(p).z;
  };
  assert.ok(cross(pier.x, 27, 22, walls.swim) < 23);
  assert.ok(cross(pier.x, 23, 28, walls.swim) > 27);
  for (const side of [-1.4, -1.1, 1.1, 1.4]) cross(pier.x + side, 23, 28, walls.swim);
  assert.ok(cross(pier.x, 23, 28, walls.wade) < pier.to);
});

test("浅い所までのキャラは、3mから先へ行けない", () => {
  for (let x = -24; x <= 24; x += 0.5) {
    if (Math.abs(x - pier.x) < 3) continue;
    let p = at(x, 13);
    for (let i = 0; i < 150; i++) p = move(p, { x: 0, z: 1 }, walls.wade);
    const q = local(p);
    assert.ok(q.z > shoreAt(q.x) + 1.5 || q.z < 15, `x=${x} z=${q.z}`);
    assert.ok(!sea.isOffshore(p), `x=${x} z=${q.z}`);
  }
});

test("沖で解散しても押し飛ばされず、浅い所へ戻ると、また3mまでになる", () => {
  assert.equal(sea.reachOf(at(-5, 26), "wade"), "swim");
  assert.equal(sea.reachOf(at(-5, shoreAt(-5) + 1), "wade"), "wade");
  assert.equal(sea.reachOf(at(-5, shoreAt(-5) + 1), "swim"), "swim");
});

test("車は、最高速で向かっても、浜からも桟橋の先と横からも海へ出ない", () => {
  for (const [x, z, headings] of [
    ...[-20, -12, -4, 3, 16, 22].map((sx) => [sx, 11, [0, 0.5, -0.5]]),
    [pier.x, 18, [0, 0.1, -0.1]], [pier.x, 22, [Math.PI / 2, -Math.PI / 2, 0.7, -0.7]],
  ]) {
    for (const heading of headings) {
      let car = { ...at(x, z), heading, speed: 11, steer: 0 };
      for (let i = 0; i < 240; i++) {
        car = collideCar(driveCar(car, { forward: true }, 1 / 60, 11), nearSea, world.bounds);
        const q = local(car);
        const dry = Math.abs(q.x - pier.x) < pier.half + 0.4 ? q.z < pier.to : q.z < shoreAt(q.x) + CAR_RADIUS;
        assert.ok(dry, `${x},${z},${heading} → ${JSON.stringify(q)}`);
      }
    }
  }
});

test("押された車も、海へ滑り込まない", () => {
  for (const [x, z, vx, vz] of [[-8, 13, 0, 9], [3, 13, 4, 9], [pier.x, 21, 0, 9], [pier.x, 21, 9, 0]]) {
    const car = { ...at(x, z), heading: 0, speed: 0, steer: 0, push: { vx, vz, spin: 0 } };
    for (let i = 0; i < 180; i++) slide([car], 1 / 60, nearSea, world.bounds);
    const q = local(car);
    assert.ok(Math.abs(q.x - pier.x) < pier.half + 0.4 ? q.z < pier.to : q.z < shoreAt(q.x) + CAR_RADIUS, JSON.stringify(q));
  }
});

test("浮き輪は海の家の店先で借りられ、店先へは浜から歩いて行ける", () => {
  assert.notEqual(sea.rentalGap(at(rental.x, rental.z)), null);
  assert.equal(sea.rentalGap(at(rental.x - 3, rental.z)), null);
  const p = at(rental.x, rental.z);
  const q = resolvePosition(p, area.obstacles, world.bounds);
  assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < BODY_RADIUS / 2);
});

test("浮き輪は返せる。車に乗る、海辺を出る、交代するのどれでも、海の家へ戻る", () => {
  const ring = new SwimRing(sea);
  const here = { who: 1, position: at(-5, 26), driving: false };
  assert.equal(ring.toggle(1), true);
  assert.equal(ring.update(here), false);
  assert.equal(ring.wearer, 1);
  assert.equal(ring.toggle(1), false);
  assert.equal(ring.update(here), false);
  for (const change of [{ driving: true }, { position: { x: 0, z: 0 } }, { who: 2 }]) {
    ring.toggle(1);
    assert.equal(ring.update({ ...here, ...change }), true);
    assert.equal(ring.wearer, null);
  }
});
