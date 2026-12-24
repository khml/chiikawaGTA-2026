import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { meadow } from "../src/areas/meadow/area.js";
import { alleySlots, FIND_RADIUS, NOOKS, PASSAGES, WALL_HEIGHT, WALLS } from "../src/areas/meadow/nooks.ts";
import { districtOf, RESERVED } from "../src/areas/meadow/outskirts.js";
import { FURNITURE } from "../src/decor.ts";
import { followDirection, followSlots } from "../src/follow.js";
import { distanceToLine, ROAD_WIDTH } from "../src/layout.js";
import { BODY_RADIUS, resolvePosition } from "../src/movement.ts";
import { NOOK_REWARDS, NookBook } from "../src/nook-book.ts";
import { packSave, openSave } from "../src/save-file.ts";
import { VILLAGER_RADIUS } from "../src/villagers.ts";
import { CAR_RADIUS } from "../src/vehicle.ts";
import { createWorld } from "../src/world.js";

const world = createWorld(Object.values(AREAS));
const obstacles = world.areas.flatMap((area) => area.obstacles);
const stands = (p, radius = BODY_RADIUS, list = obstacles) => {
  const q = resolvePosition(p, list, world.bounds, radius);
  return Math.hypot(q.x - p.x, q.z - p.z) < 0.02;
};

/** 中央から歩いて行ける升目。 */
function walk(step = 0.25) {
  const key = (a, b) => `${a},${b}`;
  const seen = new Set([key(0, 0)]);
  const reached = [];
  const queue = [[0, 0]];
  while (queue.length) {
    const [i, k] = queue.pop();
    for (const [a, b] of [[i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]]) {
      const [x, z] = [a * step, b * step];
      if (seen.has(key(a, b)) || Math.max(Math.abs(x), Math.abs(z)) > 60) continue;
      seen.add(key(a, b));
      const near = obstacles.filter((o) => !("r" in o) || Math.hypot(o.x - x, o.z - z) < o.r + 1);
      if (!stands({ x, z }, BODY_RADIUS, near)) continue;
      reached.push({ x, z });
      queue.push([a, b]);
    }
  }
  return reached;
}

test("隠れた場所は12か所で、名前、一言、手がかりがすべて違い、4つの地区のどれにもある", () => {
  assert.equal(NOOKS.length, 12);
  for (const key of ["id", "name", "word", "hint"]) assert.equal(new Set(NOOKS.map((n) => n[key])).size, 12, key);
  assert.equal(new Set(NOOKS.map(districtOf)).size, 4);
});

test("12か所すべてに、中央から歩いて行ける", () => {
  const reached = walk();
  for (const nook of NOOKS) {
    assert.ok(stands(nook), `立てない ${nook.id}`);
    assert.ok(reached.some((p) => Math.hypot(p.x - nook.x, p.z - nook.z) < 0.3), nook.id);
  }
});

test("隠れた場所は、道、ほかの人の場所、依頼の場所、住人の通り道から離れている", () => {
  const { shopping, tower, busStops, boulevard } = RESERVED;
  const spots = meadow.missions.flatMap(({ start, stages }) => [start, ...stages.flatMap(({ targets }) => targets)]);
  for (const nook of NOOKS) {
    assert.ok(meadow.distanceToRoad(nook) > ROAD_WIDTH / 2 + 0.5, `道 ${nook.id}`);
    assert.ok(Math.hypot(Math.max(shopping.minX - nook.x, 0, nook.x - shopping.maxX), Math.max(shopping.minZ - nook.z, 0, nook.z - shopping.maxZ)) > FIND_RADIUS, `商店街 ${nook.id}`);
    assert.ok(distanceToLine(nook, [boulevard.from, boulevard.to]) > boulevard.halfWidth, `大通り ${nook.id}`);
    assert.ok(Math.hypot(nook.x - tower.x, nook.z - tower.z) > tower.r + FIND_RADIUS, `展望台 ${nook.id}`);
    for (const stop of busStops) assert.ok(Math.hypot(nook.x - stop.x, nook.z - stop.z) > 1.6 + FIND_RADIUS, `${stop.id} ${nook.id}`);
    for (const p of spots) assert.ok(Math.hypot(nook.x - p.x, nook.z - p.z) > FIND_RADIUS + 1, `依頼 ${nook.id}`);
    for (const { points } of meadow.circuits) assert.ok(distanceToLine(nook, points) > 1, `住人 ${nook.id}`);
  }
});

test("路地の塀は、空けてある路地の中だけにあり、住人の通り道をふさがない", () => {
  const boxes = Object.values(RESERVED.alleys);
  for (const wall of WALLS) {
    assert.ok(boxes.some((b) => wall.minX >= b.minX - 1e-9 && wall.maxX <= b.maxX + 1e-9 && wall.minZ >= b.minZ - 1e-9 && wall.maxZ <= b.maxZ + 1e-9), JSON.stringify(wall));
    for (const { points } of meadow.circuits) {
      for (const p of points) assert.ok(Math.hypot(Math.max(wall.minX - p.x, 0, p.x - wall.maxX), Math.max(wall.minZ - p.z, 0, p.z - wall.maxZ)) > VILLAGER_RADIUS, JSON.stringify({ p, wall }));
    }
  }
});

const ends = ({ minX, maxX, minZ, maxZ }) => (maxZ - minZ > maxX - minX
  ? [{ x: (minX + maxX) / 2, z: minZ }, { x: (minX + maxX) / 2, z: maxZ }]
  : [{ x: minX, z: (minZ + maxZ) / 2 }, { x: maxX, z: (minZ + maxZ) / 2 }]);
const between = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });

test("4つの路地は、人は端から端まで通れて、車は入れない", () => {
  for (const [name, passage] of Object.entries(PASSAGES)) {
    const [a, b] = ends(passage);
    for (let i = 0; i <= 40; i++) assert.ok(stands(between(a, b, i / 40)), `${name} ${i}`);
    for (const end of [a, b]) assert.ok(!stands(end, CAR_RADIUS), `車 ${name} ${JSON.stringify(end)}`);
  }
});

test("塀は、いちばん低くしたカメラより低い", () => {
  // 視点の注目の高さ0.75m、距離4.2m、いちばん小さい上下の角度0.05
  assert.ok(WALL_HEIGHT < 0.75 + 4.2 * Math.sin(0.05));
});

test("路地では仲間の向かう場所が後ろの1列になり、外ではこれまでどおり", () => {
  const slots = alleySlots({ x: -23, z: -28.5 }, Math.PI / 2, 3);
  assert.deepEqual(slots.map(({ z }) => z), [-28.5, -28.5, -28.5]);
  assert.ok(slots.every(({ x }, i) => x < -23 - 0.8 * i));
  assert.equal(alleySlots({ x: 0, z: 0 }, 0, 3), null);
});

test("路地を通り抜けても、仲間ははぐれずについて来る", () => {
  for (const [name, passage] of Object.entries(PASSAGES)) {
    for (const [from, to] of [ends(passage), ends(passage).reverse()]) {
      const length = Math.hypot(to.x - from.x, to.z - from.z);
      const unit = { x: (to.x - from.x) / length, z: (to.z - from.z) / length };
      const at = (d) => ({ x: from.x + unit.x * d, z: from.z + unit.z * d });
      const leader = { position: at(-3), object: { rotation: { y: Math.atan2(unit.x, unit.z) } } };
      const followers = [1, 2, 3].map((i) => ({ position: resolvePosition({ x: at(-3 - i).x + unit.z, z: at(-3 - i).z - unit.x }, obstacles, world.bounds) }));
      const speed = 3;
      for (let t = 0; t < (length + 6) / speed + 3; t += 1 / 60) {
        const d = Math.min(length + 3, -3 + speed * t);
        leader.position = at(d);
        const slots = followSlots(leader, obstacles, world.bounds);
        followers.forEach((follower, i) => {
          const move = followDirection(follower, slots[i]);
          follower.position = resolvePosition({
            x: follower.position.x + move.direction.x * move.speed / 60,
            z: follower.position.z + move.direction.z * move.speed / 60,
          }, obstacles, world.bounds);
        });
      }
      followers.forEach((f, i) => assert.ok(Math.hypot(f.position.x - leader.position.x, f.position.z - leader.position.z) < 4, `${name} 仲間${i} ${JSON.stringify(f.position)}`));
    }
  }
});

const drawer = (record = null) => ({ record, read() { return this.record; }, write(next) { this.record = JSON.parse(JSON.stringify(next)); } });

test("見つけた場所は1回だけ数え、開き直しても残る", () => {
  const store = drawer();
  const book = new NookBook(store);
  assert.ok(book.add("cats"));
  assert.ok(!book.add("cats"));
  assert.deepEqual([...new NookBook(store).found], ["cats"]);
});

test("壊れた記録でも起動でき、今ある場所だけを戻す", () => {
  for (const record of [null, 3, { found: "cats" }, { found: [1, "nowhere"] }]) assert.equal(new NookBook(drawer(record)).found.size, 0);
  assert.deepEqual([...new NookBook(drawer({ found: ["nowhere", "barn", "barn"] })).found], ["barn"]);
});

test("4か所ごとに家具を1つずつ、合わせて3回もらえ、持っている物は二度もらえない", () => {
  const book = new NookBook(drawer());
  const owned = new Set();
  const given = [];
  for (const { id } of NOOKS) {
    book.add(id);
    for (const { gift } of book.dueRewards(owned)) {
      owned.add(gift);
      given.push([book.found.size, gift]);
    }
  }
  assert.deepEqual(given, NOOK_REWARDS.map(({ count, gift }) => [count, gift]));
  assert.deepEqual(NOOK_REWARDS.map(({ count }) => count), [4, 8, 12]);
  for (const { gift } of NOOK_REWARDS) {
    const item = FURNITURE.find(({ id }) => id === gift);
    assert.ok(item && !item.price, gift);
  }
});

test("見つけた記録は、セーブの書き出しと読み込みを通っても残る", () => {
  const key = "chiikawa-town:nooks";
  const { records } = openSave(packSave({ [key]: JSON.stringify({ found: ["cats", "bridge"] }) }));
  assert.equal(new NookBook(drawer(JSON.parse(records[key]))).found.size, 2);
});
