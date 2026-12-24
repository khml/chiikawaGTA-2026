import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { fishingSpot } from "../src/fishing.ts";
import { distanceToLine, networkOf } from "../src/layout.ts";
import { createRouter, NEAR } from "../src/route.ts";
import { ARRIVE, Guidance, placesIn, STRAY } from "../src/route-guide.ts";
import { createWorld } from "../src/world.ts";

const world = createWorld(Object.values(AREAS));
const router = createRouter(world.areas);
const places = placesIn(world.areas);
const junctions = [...new Map(world.areas.flatMap(({ nodes }) => Object.values(nodes)).map((p) => [`${p.x},${p.z}`, p])).values()];
const lines = world.areas.flatMap((area) => [...area.roads.map((r) => r.points), ...area.passages]);

const between = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const lengthOf = (points) => points.slice(1).reduce((sum, p, i) => sum + between(points[i], p), 0);
const onRoad = (p) => Math.min(...lines.map((points) => distanceToLine(p, points))) < 0.01;

/** テストだけの総当たり（ワーシャル・フロイド法）。分かれ目どうしの最短の道のり。 */
function shortestBetweenJunctions() {
  const index = (p) => junctions.findIndex((q) => between(p, q) < 0.01);
  const table = junctions.map((_, i) => junctions.map((_, j) => (i === j ? 0 : Infinity)));
  for (const points of lines) {
    const [a, b] = [index(points[0]), index(points.at(-1))];
    assert.ok(a >= 0 && b >= 0, "道の両端は分かれ目");
    table[a][b] = table[b][a] = Math.min(table[a][b], lengthOf(points));
  }
  junctions.forEach((_, k) => junctions.forEach((_, i) => junctions.forEach((_, j) => {
    table[i][j] = Math.min(table[i][j], table[i][k] + table[k][j]);
  })));
  return table;
}

test("どの分かれ目からどの分かれ目へも、道の上を通るいちばん短い道が見つかる", () => {
  const shortest = shortestBetweenJunctions();
  junctions.forEach((from, i) => junctions.forEach((to, j) => {
    const { length } = router.route(from, to, { road: true });
    assert.ok(Math.abs(length - shortest[i][j]) < 0.01, `${i}→${j}: ${length} と ${shortest[i][j]}`);
  }));
});

test("遠回りの道と近道があると、近道を選ぶ", () => {
  const line = (...points) => points.map(([x, z]) => ({ x, z }));
  const area = { ...networkOf({}, [{ points: line([0, 0], [0, 40], [60, 40], [60, 0]) }, { points: line([0, 0], [60, 0]) }]), obstacles: [] };
  const found = createRouter([area]).route({ x: 0, z: 0 }, { x: 60, z: 0 }, { road: true });
  assert.equal(found.length, 60);
});

test("どの場所からどの場所へも、歩きでも車でも道が見つかる", () => {
  const spots = [...places, ...world.areas.flatMap((area) => [...area.parking, area.doorstep])];
  for (const from of spots) {
    for (const to of spots) {
      for (const road of [false, true]) {
        const found = router.route(from, to, { road });
        assert.ok(found && Number.isFinite(found.length), `${from.x},${from.z} → ${to.x},${to.z}`);
      }
    }
  }
});

test("車の道は道の上だけを通り、道を外れた行き先は残りの距離が分かる", () => {
  for (const to of places) {
    const found = router.route(junctions[0], to, { road: true });
    assert.ok(found.points.every(onRoad), to.label);
    assert.ok(Math.abs(found.gap - between(found.points.at(-1), to)) < 0.01);
  }
});

test("歩きの道は、いる所から行き先まで切れ目なくつながり、道を使うより遠回りにならない", () => {
  // 道の曲がりの分だけ、乗る点の選び方で差が出る
  const bend = 1;
  for (const from of places) {
    for (const to of places) {
      const walk = router.route(from, to);
      assert.ok(between(walk.points[0], from) < 0.01 && between(walk.points.at(-1), to) < 0.01);
      const car = router.route(from, to, { road: true });
      const viaNearest = between(from, car.points[0]) + car.length + car.gap;
      const usable = router.clear(from, car.points[0]) && router.clear(car.points.at(-1), to);
      if (usable) assert.ok(walk.length <= viaNearest + bend, `${from.label}→${to.label}`);
    }
  }
});

test("歩きで近い所へは、道へ回らずまっすぐ向かう", () => {
  const from = { x: 2, z: -3 };
  const to = { x: from.x + NEAR / 3, z: from.z + 1 };
  assert.equal(router.route(from, to).points.length, 2);
});

test("歩きで遠い所へは、道に沿って向かう", () => {
  const { points } = router.route(world.areas[0].parking[0], junctions.at(-1));
  assert.ok(points.slice(1, -1).every(onRoad));
  assert.ok(points.length > 10);
});

test("家や池をまっすぐ突き抜ける道は出さない", () => {
  const [pond] = world.areas[0].ponds;
  const [west, east] = [{ x: pond.x - pond.rx - 1, z: pond.z }, { x: pond.x + pond.rx + 1, z: pond.z }];
  assert.equal(router.clear(west, east), false);
  assert.ok(router.route(west, east).points.length > 2);
});

test("地図の場所には、店、部屋、釣り場があり、釣り場では竿を出せる", () => {
  for (const kind of ["shop", "room", "fishing"]) assert.ok(places.some((p) => p.kind === kind), kind);
  for (const spot of places.filter((p) => p.kind === "fishing")) assert.ok(fishingSpot(spot, world.areas), spot.label);
});

test("道を求める計算は、画面が止まらない速さで終わる", () => {
  const spots = [...places, { x: 0, z: 0 }, { x: -29, z: 108 }];
  const start = performance.now();
  let count = 0;
  for (const from of spots) {
    for (const road of [false, true]) {
      router.route(from, spots[(count += 7) % spots.length], { road });
    }
  }
  const each = (performance.now() - start) / (spots.length * 2);
  assert.ok(each < 30, `1回 ${each.toFixed(1)}ms`);
});

const target = (p, more) => ({ label: "行き先", point: () => p, ...more });

/** 案内の線の上を step ずつ進む。起きたことを順に返す。 */
function follow(guide, start, driving, step = 1) {
  let at = { ...start };
  const events = [];
  for (let i = 0; i < 2000 && guide.destination; i++) {
    const event = guide.update({ ...at, driving });
    if (event) events.push(event);
    if (!guide.points) break;
    const next = guide.points.find((p) => between(at, p) > 0.01) ?? guide.goal;
    const d = between(at, next);
    const k = Math.min(1, step / d);
    at = { x: at.x + (next.x - at.x) * k, z: at.z + (next.z - at.z) * k };
  }
  return { events, at };
}

test("案内に沿って進むと、歩きでも車でも着き、案内が消える", () => {
  const from = world.areas[0].parking[0];
  for (const driving of [false, true]) {
    const to = driving ? junctions.at(-1) : places.find(({ label }) => label === "海辺の桟橋");
    const guide = new Guidance(router);
    guide.start(target(to));
    const { events, at } = follow(guide, from, driving);
    assert.deepEqual(events, ["arrived"]);
    assert.ok(between(at, to) <= ARRIVE[driving ? "car" : "walk"]);
    assert.equal(guide.destination, null);
    assert.equal(guide.points, null);
  }
});

test("道をそれたら、いる所から道を求め直す", () => {
  const guide = new Guidance(router);
  guide.start(target(junctions.at(-1)));
  guide.update({ ...world.areas[0].parking[0], driving: false });
  const away = { x: -15, z: 15, driving: false };
  guide.update(away);
  assert.ok(between(guide.points[0], away) <= STRAY);
});

test("車で行けない所は、道の終わりで降りるよう知らせ、案内は続ける", () => {
  const beach = world.areas.find(({ id }) => id === "beach").center;
  const to = { x: beach.x + 19.5, z: beach.z + 24.8 };
  const guide = new Guidance(router);
  guide.start(target(to));
  const { at } = follow(guide, world.areas[0].parking[0], true);
  assert.ok(guide.parked);
  assert.ok(guide.destination);
  assert.ok(between(at, to) > ARRIVE.car);
});

test("次々替わる依頼の行き先は、着いても案内を続け、次の行き先へ向ける", () => {
  let now = junctions[2];
  const guide = new Guidance(router);
  guide.start({ label: "依頼", point: () => now, stay: true });
  assert.equal(guide.update({ ...now, driving: false }), null);
  assert.equal(guide.points, null);
  now = junctions.at(-1);
  guide.update({ ...junctions[2], driving: false });
  assert.ok(guide.points);
  now = null;
  assert.equal(guide.update({ x: 0, z: 0, driving: false }), "lost");
  assert.equal(guide.destination, null);
});

test("動く相手を追いかけると、相手の今の場所へ案内する", () => {
  const spot = { x: junctions.at(-1).x, z: junctions.at(-1).z };
  const guide = new Guidance(router);
  guide.start(target(spot));
  guide.update({ x: 0, z: 0, driving: false });
  spot.x += 6;
  guide.update({ x: 0, z: 0, driving: false });
  assert.ok(between(guide.points.at(-1), spot) < 0.01);
});
