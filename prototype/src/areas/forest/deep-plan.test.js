import assert from "node:assert/strict";
import { test } from "node:test";
import { distanceToLine, PARKING_OFFSET, ROAD_WIDTH } from "../../layout.ts";
import { resolvePosition } from "../../movement.ts";
import { missionSpots } from "../../scenery.ts";
import { carCircles } from "../../vehicle.ts";
import { VILLAGER_RADIUS } from "../../villagers.ts";
import { forest } from "./area.ts";
import {
  deepNetwork, deepPlants, deepSolids, DEEP_HALF, ENTRY, EXITS, inCorridor, JUNCTIONS, LANDMARKS, LINKS, nextToward,
  parkingOf, RESTS, SIGN_SHAPES, signsOf, SPRING, TRAILS, TREEHOUSE, VALLEY, WALKS,
} from "./deep-plan.ts";
import { DEEP_RADIUS, SEATS, SPRING_RADIUS } from "./spring.ts";
import { benchSpots, groundSpots, ladderFoot } from "./treehouse.ts";
import { PADS } from "./valley.ts";

const net = deepNetwork(forest);
const added = net.roads.slice(forest.roads.length);
const spots = missionSpots(forest.missions);
const kept = [...forest.landmarks, ...spots.map((p) => ({ ...p, r: 1 }))];
const circuits = [...forest.circuits, ...WALKS];
const signs = signsOf(net, kept);
const plants = deepPlants(net, circuits, signs);
const parking = parkingOf(net);
/** 足す固い物。散らす木は、当たり判定の大きさで比べる。 */
/** @type {{ x: number, z: number, r: number, solid?: number }[]} */
const solids = [...LANDMARKS, ...deepSolids, ...signs, ...plants.map(({ x, z, solid }) => ({ x, z, r: solid }))];
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) - (a.r ?? 0) - (b.r ?? 0);
const reach = ({ x, z }) => (x ** 4 + z ** 4) ** 0.25;
/** 囲いの茂みの内側の端。 */
const INSIDE = DEEP_HALF - 4;
const where = (o) => `(${o.x.toFixed(1)}, ${o.z.toFixed(1)})`;

test("足す物は、今の森の60m四方の外で、120m四方の茂みの内側にある", () => {
  for (const o of [...LANDMARKS, ...deepSolids, ...plants]) {
    assert.ok(Math.max(Math.abs(o.x), Math.abs(o.z)) > 30, where(o));
    assert.ok(reach(o) + (("solid" in o ? Number(o.solid) : o.r)) < INSIDE, where(o));
  }
  for (const { points } of added) for (const p of points) assert.ok(reach(p) + ROAD_WIDTH / 2 < INSIDE, where(p));
});

test("固い物は、今の道と足す道をふさがない", () => {
  for (const o of solids) assert.ok(net.roadGap(o) > o.r + 0.25, where(o));
});

test("足す道は、今の置物と、依頼の場所にかからない", () => {
  for (const { from, to, points } of added) {
    for (const p of points) {
      for (const mark of forest.landmarks) assert.ok(gap(mark, p) > ROAD_WIDTH / 2, `${from}-${to} ${mark.kind}`);
      for (const spot of spots) assert.ok(gap(spot, p) > 1.5, `${from}-${to} ${where(spot)}`);
    }
  }
});

test("固い物は、今の置物と依頼の場所をふさがず、駐車場所に重ならない", () => {
  const cars = [...forest.parking, ...parking].flatMap(carCircles);
  for (const o of solids) {
    for (const b of [...kept, forest.doorstep, forest.errand.start]) assert.ok(gap(o, { r: 0, ...b }) > 0.3, `${where(o)} ${where(b)}`);
    for (const car of cars) assert.ok(gap(o, car) > 0.2, where(o));
  }
});

test("住人の散歩道は、今の置物にも、足す固い物にもふさがれない", () => {
  for (const { points } of circuits) {
    for (const o of [...solids, ...forest.landmarks]) assert.ok(distanceToLine(o, points) > o.r + VILLAGER_RADIUS, where(o));
  }
});

test("東の入口と里への北の通路の、幅14mの帯には、固い物がない", () => {
  for (const o of solids) assert.ok(!inCorridor(o, o.r), where(o));
});

test("歩く小道は固い物にふさがれず、道から木の上の家のはしご、きのこの谷、泉の水辺へ着く", () => {
  const goals = [ladderFoot(TREEHOUSE, TREEHOUSE.face), VALLEY, SPRING];
  TRAILS.forEach(({ points }, i) => {
    assert.ok(net.distanceToRoad(points[0]) < 1.5, `小道${i}の始まり`);
    assert.ok(gap({ ...points.at(-1), r: 0 }, { ...goals[i], r: 0 }) < [1.5, VALLEY.r / 2, SPRING_RADIUS + 1.5][i], `小道${i}の終わり`);
    for (const o of solids) assert.ok(distanceToLine(o, points) > o.r + 0.3, `小道${i} ${where(o)}`);
  });
});

test("分かれ道は、どれも2本以上の道につながり、行き止まりがない", () => {
  for (const id of Object.keys({ ...JUNCTIONS, ...net.nodes })) {
    assert.ok(net.roads.filter(({ from, to }) => from === id || to === id).length >= 2, id);
  }
  assert.equal(new Set(LINKS.map(([a, b]) => [a, b].sort().join())).size, LINKS.length);
});

test("道しるべは3本以上が集まる分かれ道すべてにあり、分かれ道ごとに形が違う", () => {
  const forks = Object.keys(net.nodes).filter((id) => net.roads.filter(({ from, to }) => from === id || to === id).length >= 3);
  assert.deepEqual(Object.keys(SIGN_SHAPES).sort(), forks.sort());
  assert.equal(new Set(Object.values(SIGN_SHAPES)).size, forks.length);
  for (const { junction, x, z } of signs) assert.ok(gap(net.nodes[junction], { x, z }) < 11, junction);
});

test("どの分かれ道からも、道しるべの指す道をたどると、入口と里への通路に着く", () => {
  for (const [id, goal] of Object.keys(net.nodes).flatMap((id) => [ENTRY, EXITS.north].map((goal) => /** @type {[string, string]} */ ([id, goal])))) {
    let here = id;
    for (let step = 0; step < 20 && here !== goal; step++) here = nextToward(net, here, goal);
    assert.equal(here, goal, `${id}から${goal}`);
  }
});

test("道しるべの矢印は、入口と里へ向かう最初の道の向きを指す", () => {
  for (const { junction, toEntrance, toVillage } of signs) {
    for (const [goal, heading] of /** @type {[string, number][]} */ ([[ENTRY, toEntrance], [EXITS.north, toVillage]])) {
      const next = nextToward(net, junction, goal);
      if (!next) continue;
      const points = net.roadBetween(junction, next);
      const ahead = points[10];
      const toward = Math.atan2(ahead.x - points[0].x, ahead.z - points[0].z);
      assert.ok(Math.cos(toward - heading) > 0.9, `${junction} ${goal}`);
    }
  }
});

test("駐車場所は道ばたにある", () => {
  for (const spot of parking) assert.ok(Math.abs(net.distanceToRoad(spot) - PARKING_OFFSET) < 0.25, where(spot));
});

test("外側は、どこに立っても14m以内に何かがある", () => {
  const things = [...LANDMARKS, ...deepSolids, ...signs, ...plants];
  for (let x = -INSIDE; x <= INSIDE; x += 2) {
    for (let z = -INSIDE; z <= INSIDE; z += 2) {
      if (Math.max(Math.abs(x), Math.abs(z)) < 30 || reach({ x, z }) > INSIDE) continue;
      const nearest = Math.min(...things.map((o) => gap(o, { x, z })));
      assert.ok(nearest <= 14, `(${x}, ${z}) ${nearest.toFixed(1)}m`);
    }
  }
});

test("広げた森で樽を置く所（17, -22）の周り1.5mは、固い物も足す道も空けてある", () => {
  const barrel = { x: 17, z: -22, r: 1.5 };
  for (const o of solids) assert.ok(gap(o, barrel) > 0, where(o));
  for (const { points } of added) for (const p of points) assert.ok(gap(barrel, p) > ROAD_WIDTH / 2, where(p));
});

const open = [{ minX: -DEEP_HALF, maxX: DEEP_HALF, minZ: -DEEP_HALF, maxZ: DEEP_HALF }];
const unmoved = (p) => gap(resolvePosition(p, solids, open), p) < 0.01;

test("木の上の家のはしごの足と、降りた4人の立つ所は、何にも重ならない", () => {
  const stood = [ladderFoot(TREEHOUSE, TREEHOUSE.face), ...groundSpots(TREEHOUSE, TREEHOUSE.face)];
  for (const spot of stood) {
    assert.ok(unmoved(spot), where(spot));
    assert.ok(net.roadGap(spot) > 0.5, where(spot));
  }
});

test("水辺の切り株は水の外にあり、泉の深い所へは入れず、浅瀬へは入れる", () => {
  for (const seat of SEATS) assert.ok(Math.hypot(seat.x, seat.z) - seat.r > SPRING_RADIUS);
  assert.ok(!unmoved(SPRING));
  assert.ok(unmoved({ x: SPRING.x, z: SPRING.z - (DEEP_RADIUS + SPRING_RADIUS) / 2 }));
});

test("弾むきのこと、休む切り株の前は、固い物に重ならない", () => {
  for (const pad of PADS) assert.ok(unmoved({ x: VALLEY.x + pad.x, z: VALLEY.z + pad.z }));
  for (const { x, z, face } of RESTS) assert.ok(unmoved({ x: x + Math.sin(face) * 0.9, z: z + Math.cos(face) * 0.9 }), where({ x, z }));
});

test("木の上の家の縁側には、4人が重ならずに座れる", () => {
  const seats = benchSpots(TREEHOUSE, TREEHOUSE.face, 4);
  seats.forEach((a, i) => seats.slice(i + 1).forEach((b) => assert.ok(gap(a, b) > 0.72)));
});
