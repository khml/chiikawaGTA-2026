import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { meadow } from "../src/areas/meadow/area.ts";
import { alleySlots, FIND_RADIUS, MEADOW_NOOKS, NOOKS, PASSAGES, WALL_HEIGHT, WALLS } from "../src/areas/meadow/nooks.ts";
import { districtOf, RESERVED } from "../src/areas/meadow/outskirts.ts";
import { FURNITURE } from "../src/decor.ts";
import { followDirection, followSlots } from "../src/follow.js";
import { distanceToLine, ROAD_WIDTH } from "../src/layout.ts";
import { BODY_RADIUS, resolvePosition } from "../src/movement.ts";
import * as THREE from "three";
import { MAZE, PEN, TRAILS } from "../src/areas/field/wide-plan.ts";
import { POOLS, TRAIL } from "../src/areas/beach/cape.ts";
import { PROMENADE } from "../src/areas/festival/park.ts";
import { digSpots, treasureSpots } from "../src/areas/beach/area.ts";
import { create as createNooks } from "../src/features/nooks.js";
import { NookBook } from "../src/nook-book.ts";
import { NOOK_TOWNS } from "../src/nook-towns.ts";
import { buildTownNooks } from "../src/nook-views.js";
import * as TREE from "../src/areas/forest/deep-plan.ts";
import { ladderFoot } from "../src/areas/forest/treehouse.ts";
import { canal, fields, pierPath } from "../src/areas/village/area.ts";
import { BAKE_SPOT, FARMER, FARMER_START, GARDEN, GRIND_SPOT, PATCHES, TEA } from "../src/areas/village/farm-plan.ts";
import { tourStops } from "../src/tour.ts";
import { WORKS } from "../src/town-works.ts";
import { packSave, openSave } from "../src/save-file.ts";
import { VILLAGER_RADIUS } from "../src/villagers.ts";
import { CAR_RADIUS } from "../src/vehicle.ts";
import { createWorld } from "../src/world.ts";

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

const [, ...OTHER_TOWNS] = NOOK_TOWNS;
const townOf = (id) => NOOK_TOWNS.find((town) => town.id === id);

/** book に ids を順に見つけさせ、もらえた家具を [見つけた合計, 家具] で返す。 */
function collect(book, ids, owned = new Set()) {
  const given = [];
  for (const id of ids) {
    book.add(id);
    for (const { gift } of book.dueRewards(owned)) {
      owned.add(gift);
      given.push([book.found.size, gift]);
    }
  }
  return given;
}
const idsOf = ({ places }) => places.map(({ id }) => id);

test("草原は4か所ごとに家具を1つずつ、合わせて3回もらえ、持っている物は二度もらえない", () => {
  assert.deepEqual(collect(new NookBook(drawer()), idsOf(MEADOW_NOOKS)), [[4, "nook-cushion"], [8, "nook-lantern"], [12, "nook-birdhouse"]]);
});

test("草原のほかの町は、その町の4か所すべてを見つけると、町ごとの家具を1つもらえる", () => {
  for (const town of OTHER_TOWNS) {
    assert.equal(town.places.length, 4, town.id);
    assert.deepEqual(collect(new NookBook(drawer()), idsOf(town)), [[4, town.rewards[0].gift]], town.id);
  }
  assert.deepEqual(OTHER_TOWNS.map(({ id }) => id), ["beach", "festival", "field", "forest", "village"]);
});

test("お礼の家具は町ごとに違い、お店では買えない", () => {
  const gifts = NOOK_TOWNS.flatMap(({ rewards }) => rewards.map(({ gift }) => gift));
  assert.equal(new Set(gifts).size, 8);
  for (const gift of gifts) {
    const item = FURNITURE.find(({ id }) => id === gift);
    assert.ok(item && !item.price, gift);
  }
});

test("ほかの町で見つけた数は、草原のお礼にも、別の町のお礼にも数えない", () => {
  const some = [...idsOf(MEADOW_NOOKS).slice(0, 3), ...OTHER_TOWNS.flatMap((town) => idsOf(town).slice(0, 3))];
  assert.deepEqual(collect(new NookBook(drawer()), some), []);
  const beach = new NookBook(drawer());
  assert.deepEqual(collect(beach, idsOf(townOf("beach"))).map(([, gift]) => gift), ["nook-bottleboat"]);
  assert.equal(beach.nextReward(MEADOW_NOOKS).count, 4);
});

test("前の版の記録を読むと、草原の記録と家具は変わらず、続きからお礼がもらえる", () => {
  const before = idsOf(MEADOW_NOOKS).slice(0, 7);
  const store = drawer({ found: before });
  const book = new NookBook(store);
  const owned = new Set(["nook-cushion"]);
  assert.deepEqual([...book.found], before);
  assert.deepEqual(book.dueRewards(owned), []);
  assert.deepEqual(collect(book, [idsOf(townOf("field"))[0], idsOf(MEADOW_NOOKS)[7]], owned), [[9, "nook-lantern"]]);
  assert.deepEqual(store.record.found.slice(0, 7), before);
  assert.deepEqual([...owned], ["nook-cushion", "nook-lantern"]);
});

test("場所の id、名前、一言、手がかりは町をまたいでも重ならず、新しい id は町の名前で始まる", () => {
  const all = NOOK_TOWNS.flatMap(({ places }) => places);
  for (const key of ["id", "name", "word", "hint"]) assert.equal(new Set(all.map((n) => n[key])).size, 32, key);
  for (const town of OTHER_TOWNS) for (const { id } of town.places) assert.ok(id.startsWith(`${town.id}-`), id);
});

const placeOf = (id) => world.areas.find((area) => area.id === id);
const inWorld = (id, { x, z }) => ({ x: x + placeOf(id).center.x, z: z + placeOf(id).center.z });
const gapTo = (o, p) => ("r" in o ? Math.hypot(o.x - p.x, o.z - p.z) - o.r : Math.hypot(Math.max(o.minX - p.x, 0, p.x - o.maxX), Math.max(o.minZ - p.z, 0, p.z - o.maxZ)));

/** 町の道の上から、町の中を歩いて goals のすべての近くへ行けたかを返す。 */
function reachesInTown(area, goals, step = 0.25) {
  const { center, half } = area;
  const start = area.roads[0].points[0];
  const cell = (p) => [Math.round((p.x - center.x) / step), Math.round((p.z - center.z) / step)];
  const seen = new Set();
  const queue = [cell(start)];
  const left = new Set(goals);
  while (queue.length && left.size) {
    const [i, k] = queue.pop();
    const key = `${i},${k}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const p = { x: center.x + i * step, z: center.z + k * step };
    if (Math.max(Math.abs(i), Math.abs(k)) * step > half) continue;
    if (!stands(p, BODY_RADIUS, area.obstacles.filter((o) => gapTo(o, p) < 1))) continue;
    for (const goal of left) if (Math.hypot(p.x - goal.x, p.z - goal.z) < 0.3) left.delete(goal);
    queue.push([i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]);
  }
  return goals.map((goal) => !left.has(goal));
}

test("草原のほかの町の20か所すべてに、道から歩いて行ける", () => {
  for (const town of OTHER_TOWNS) {
    const area = placeOf(town.id);
    const goals = town.places.map((nook) => inWorld(town.id, nook));
    goals.forEach((p, i) => assert.ok(stands(p), `立てない ${town.places[i].id}`));
    reachesInTown(area, goals).forEach((reached, i) => assert.ok(reached, town.places[i].id));
  }
});

test("新しい隠れた場所は、道、駐車場所、依頼の場所、散歩道、遊びの場所、置かれた物と重ならない", () => {
  const missions = world.areas.flatMap(({ missions }) => missions)
    .flatMap(({ start, stages }) => [start, ...stages.flatMap(({ targets }) => targets)]);
  const walks = { beach: [[TRAIL, 1.6]], festival: [[PROMENADE.points, 1.6]], field: TRAILS.map((points) => [points, 1.6]),
    forest: TREE.TRAILS.map(({ points }) => [points, 1.6]), village: [[pierPath, 2]],
  };
  const rects = {
    field: [PEN, MAZE.rect], village: [GARDEN, TEA, { minX: canal.from, maxX: canal.to, minZ: canal.z - canal.half, maxZ: canal.z + canal.half }],
  };
  const spots = {
    beach: [...POOLS, ...digSpots, ...treasureSpots],
    forest: [{ ...TREE.TREEHOUSE, r: 5 }, { ...TREE.SPRING, r: 5 }, { ...TREE.VALLEY }, ...TREE.RESTS, ladderFoot(TREE.TREEHOUSE, TREE.TREEHOUSE.face)],
    village: [...PATCHES, FARMER, FARMER_START, BAKE_SPOT, GRIND_SPOT, ...fields],
  };
  for (const town of OTHER_TOWNS) {
    const area = placeOf(town.id);
    for (const local of town.places) {
      const p = inWorld(town.id, local);
      const far = (q, gap, what) => assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > gap, `${what} ${local.id}`);
      assert.ok(Math.max(Math.abs(local.x), Math.abs(local.z)) < area.half - 2, `町の外 ${local.id}`);
      assert.ok(area.distanceToRoad(p) > ROAD_WIDTH / 2 + 0.5, `道 ${local.id}`);
      for (const q of area.parking) far(q, 2.5, "駐車");
      for (const q of missions) far(q, FIND_RADIUS + 1, "依頼");
      for (const { points } of area.circuits) assert.ok(distanceToLine(p, points) > 1.6, `住人 ${local.id}`);
      for (const [points, gap] of walks[town.id] ?? []) assert.ok(distanceToLine(local, points) > gap, `小道 ${local.id}`);
      for (const rect of rects[town.id] ?? []) assert.ok(gapTo(rect, local) > 1.4, `遊び場 ${local.id}`);
      for (const q of spots[town.id] ?? []) assert.ok(Math.hypot(local.x - q.x, local.z - q.z) > (q.r ?? 0) + 1.4, `遊び場 ${local.id}`);
      for (const work of WORKS.filter((w) => w.area === town.id && w.at)) assert.ok(Math.hypot(local.x - work.at.x, local.z - work.at.z) > 3, `町づくり ${work.id} ${local.id}`);
      // 飾りが置物や植物に埋もれない広さ
      for (const q of area.obstacles) assert.ok(gapTo(q, p) > 1.4, `物 ${local.id} ${JSON.stringify(q)}`);
      for (const q of area.plants) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > q.r + 1.2, `植物 ${local.id}`);
    }
  }
});

test("どの町の隠れた場所も、町めぐりバスの乗り場の中心から3mより離れている", () => {
  const stops = tourStops(world.areas);
  for (const town of NOOK_TOWNS) {
    for (const nook of town.places) {
      const p = inWorld(town.id, nook);
      for (const stop of stops) assert.ok(Math.hypot(p.x - stop.x, p.z - stop.z) > 3, `${stop.id} ${nook.id}`);
    }
  }
});

test("森の隠れた場所は、後ろに回ったカメラが囲いの外の大木に入らない内側にある", () => {
  for (const { id, x, z } of townOf("forest").places) assert.ok(Math.hypot(x, z) <= 52, id);
});

test("新しい飾りは町ごとに1つの形にまとめ、三角形は1つの町で4000枚以内", () => {
  for (const { id, places } of OTHER_TOWNS) {
    const group = new THREE.Group();
    buildTownNooks(id, group);
    assert.equal(group.children.length, places.length + 1, id);
    const triangles = group.children.reduce((sum, { geometry }) => sum + (geometry.index?.count ?? geometry.attributes.position.count) / 3, 0);
    assert.ok(triangles <= 4000, `${id} ${triangles}`);
  }
});

/** 町の代わり。操作中の子を at に立たせて、遊びを1回進める。 */
function visit(at, { driving = null, flying = false, riding = false, busy = null } = {}) {
  const leader = { position: at, flying, riding, object: { rotation: { y: 0 } } };
  const store = new Map();
  const town = {
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) },
    shop: { owned: new Set(), receive() {} }, save() {}, say() {},
    world, leader, driving, view: { pitch: 0.3 }, features: { busy },
  };
  const nooks = createNooks(town);
  nooks.step(0.1, { indoors: null, paused: false });
  return [...nooks.book.found];
}

test("どの町の場所も歩いて着くと見つかり、車、空、乗り物、展望台やとうだいの上からは見つからない", () => {
  for (const town of NOOK_TOWNS) {
    const [nook] = town.places;
    const at = inWorld(town.id, nook);
    assert.deepEqual(visit(at), [nook.id], town.id);
    for (const [name, state] of Object.entries({
      車とそり: { driving: {} }, 空: { flying: true }, 舟と観覧車とバス: { riding: true }, 展望台ととうだい: { busy: { label: "おりる" } },
    })) assert.deepEqual(visit(at, state), [], `${town.id} ${name}`);
  }
});

test("見つけた記録は、セーブの書き出しと読み込みを通っても残る", () => {
  const key = "chiikawa-town:nooks";
  const { records } = openSave(packSave({ [key]: JSON.stringify({ found: ["cats", "bridge"] }) }));
  assert.equal(new NookBook(drawer(JSON.parse(records[key]))).found.size, 2);
});
