// 90m四方にした野原を町に置いたときの決まり。
import assert from "node:assert/strict";
import { test } from "node:test";
import { BASE, byDistance, GOAL, SIZES } from "../src/area-sizes.ts";
import { fieldArea } from "../src/areas/field/area.ts";
import { MAZE, OUTER_SPOTS, PEN, WIDE_PARKING } from "../src/areas/field/wide-plan.ts";
import * as AREAS from "../src/areas/index.js";
import { HALF_SIZE } from "../src/layout.ts";
import { gapToRiver } from "../src/river.ts";
import { BODY_RADIUS, resolvePosition, square } from "../src/movement.ts";
import { hedge } from "../src/scenery.ts";
import { carCircles, collideCar, driveCar } from "../src/vehicle.ts";
import { createWorld } from "../src/world.ts";

const world = createWorld(Object.values(AREAS));
const field = world.areas.find(({ id }) => id === "field");
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const round = (v) => Math.round(v * 100) / 100;
const xz = ({ x, z }) => [round(x), round(z)];
const sum = (list) => ({ x: list.reduce((n, p) => n + p.x, 0), z: list.reduce((n, p) => n + p.z, 0) });

test("野原は90m四方", () => {
  assert.equal(SIZES.field, 45);
  assert.equal(field.half, SIZES.field);
});

// 値は、60m四方だったとき（2918dce）の area.ts から写した
test("前からある道、家、置物、依頼の場所、住人、駐車場所、草木は、町の中の同じ座標に残る", () => {
  const { nodes, landmarks, parking, circuits, residents, doorstep, errand, quests, missions, plants } = fieldArea;
  assert.deepEqual(Object.fromEntries(Object.entries(nodes).map(([id, { x, z }]) => [id, [x, z]])),
    { entry: [1, 21], west: [-20, 8], northwest: [-18, -17], north: [1, -16.7], northeast: [17, -18], east: [21, 6] });
  assert.deepEqual(landmarks.map(({ kind, x, z }) => [kind, x, z]), [
    ["cave", -15, 19.8], ["windmill", -6.5, -22.6], ["shed", 14, -9.6], ["cart", -13.8, 6.3], ["desk", 3.3, 12.4],
    ["signboard", -3.4, 12.2], ["pile", -14.6, -9], ["pile", 12.6, 7.6], ["pile", 9.6, -13.2], ["pile", -3, -22.4],
  ]);
  assert.deepEqual(parking.slice(0, 2).map(xz), [[-7.87, 11.86], [9.14, 11.02]]);
  assert.deepEqual(circuits.slice(0, 3).map(({ points }) => [xz(points[0]), xz(points[18])]),
    [[[-13.1, 0], [-14.6, 3.99]], [[16.88, 2.4], [15, 6.29]], [[5.27, -12.4], [-1, -11.07]]]);
  assert.deepEqual([residents[0], doorstep, errand.start, quests[0].start].map(xz), [[3.4, 13.8], [11.84, 14.62], [-10.24, 15.69], [5.6, 12.9]]);
  const [exam, haul, hunt, weeding] = missions;
  assert.deepEqual([exam, haul, hunt, weeding].map(({ title, seconds, start }) => [title, seconds, xz(start)]), [
    ["草むしり検定", 30, [0, 12]], ["干し草はこび", 90, [-4.09, 17.44]], ["怖いやつの討伐", undefined, [5.6, 12.9]], ["原っぱの草むしり", 100, [-7, 11]],
  ]);
  assert.deepEqual(haul.stages.map((s) => s.targets.map(xz)), [[[-20.4, -4.61], [20.08, -7.42], [12.84, 13.86]], [[-6.23, -15.83]]]);
  assert.deepEqual(hunt.stages[0].targets.map(xz), [[0, 0]]);
  assert.deepEqual([exam, weeding].map((m) => xz(sum(m.stages[0].targets))), [[0.67, -0.16], [0, -0.4]]);
  const scattered = plants.filter((p) => !p.fence);
  assert.equal(scattered.length, 17);
  assert.deepEqual(xz(sum(scattered)), [43.94, 15.23]);
});

test("いまの60m四方の外は、歩けるどこに立っても、14m以内に遊び、置物、休む所、大きな木や岩がある", () => {
  const { half, landmarks } = fieldArea;
  const things = [
    ...[PEN, MAZE.rect].map((r) => (p) => Math.hypot(Math.max(r.minX - p.x, 0, p.x - r.maxX), Math.max(r.minZ - p.z, 0, p.z - r.maxZ))),
    ...[...landmarks, ...OUTER_SPOTS].map((o) => (p) => gap(p, o) - o.r),
  ];
  const fence = hedge(half).map(({ x, z, solid }) => ({ x, z, r: solid }));
  for (let x = -half; x <= half; x += 0.5) {
    for (let z = -half; z <= half; z += 0.5) {
      const p = { x, z };
      if (Math.max(Math.abs(x), Math.abs(z)) <= HALF_SIZE) continue;
      // 囲いの茂みの外は歩けない
      if ((Math.abs(x) ** 4 + Math.abs(z) ** 4) ** 0.25 > half - 2.4 || gap(p, resolvePosition(p, fence, [square(half)], BODY_RADIUS)) > 1e-6) continue;
      assert.ok(things.some((to) => to(p) <= 14), JSON.stringify(p));
    }
  }
});

test("外側の休む所は、道、通路、駐車場所、町づくりで建つ物、囲いの茂みから離れている", () => {
  const fence = hedge(fieldArea.half);
  for (const spot of OUTER_SPOTS) {
    const at = { x: field.center.x + spot.x, z: field.center.z + spot.z };
    assert.ok(field.distanceToRoad(at) > spot.r + 3.5, JSON.stringify(spot));
    for (const p of WIDE_PARKING) assert.ok(gap(spot, p) > spot.r + 2.5, JSON.stringify(spot));
    // かざぐるまの丘（town-works.ts）
    assert.ok(gap(spot, { x: 7.25, z: -22 }) > spot.r + 3, JSON.stringify(spot));
    for (const bush of fence) assert.ok(gap(spot, bush) > spot.r + bush.solid, JSON.stringify(spot));
  }
});

test("車は、迷路の入口にも出口にも、鼻先を入れられない", () => {
  for (const [{ at }, way] of [[MAZE.entrance, 1], [MAZE.exit, -1]]) {
    for (const offset of [-0.3, -0.15, 0, 0.15, 0.3]) {
      let car = { x: at.x - way * 3, z: at.z + offset, heading: (way * Math.PI) / 2, speed: 0, steer: 0 };
      for (let t = 0; t < 4; t += 1 / 60) car = collideCar(driveCar(car, { forward: true }, 1 / 60), MAZE.walls, [square(100)]);
      for (const c of carCircles(car)) {
        // 車体の丸が、垣根の外側の面より中へ入らない
        assert.ok(way * (c.x - at.x) + c.r < 0.6, `${way} ${offset} ${c.x - at.x}`);
      }
    }
  }
});

test("野原で受ける依頼と、野原へ届ける依頼は、広げた道のりでも時間内に終えられる", () => {
  const inField = (p) => world.areaAt(p) === field;
  const missions = world.areas.flatMap(({ id, missions: list }) => list.filter((m) => m.seconds
    && m.stages.every((s) => !s.play) && (id === "field" || m.stages.some((s) => s.targets.some(inField)))));
  assert.ok(missions.length >= 3);
  for (const mission of missions) {
    let here = mission.start;
    let seconds = 0;
    for (const stage of mission.stages) {
      const left = [...stage.targets];
      while (left.length) {
        const cost = (t) => Math.abs(t.x - here.x) + Math.abs(t.z - here.z);
        left.sort((a, b) => cost(a) - cost(b));
        seconds += cost(left[0]) / (stage.onFoot ? 1.5 : 4);
        here = left.shift();
      }
    }
    assert.ok(seconds < mission.seconds * 0.75, `${mission.title}: ${seconds.toFixed(1)}/${mission.seconds}秒`);
  }
});

test("野原との配達の時間は、町が広がった道のりの分だけ延びる", () => {
  const { errand } = fieldArea;
  const delivery = field.missions.find(({ title }) => title === errand.title);
  assert.equal(delivery.seconds, byDistance(errand.seconds, ["field", "beach"]));
  assert.ok(byDistance(errand.seconds, ["field", "beach"], { ...BASE, field: GOAL.field }) > errand.seconds);
});

test("川は野原にかからず、西の道から船着き場まで歩いて行ける", () => {
  const { x, z } = field.center;
  for (let along = -field.half; along <= field.half; along++) {
    for (const p of [{ x: x - field.half, z: z + along }, { x: x + along, z: z - field.half }]) {
      assert.ok(gapToRiver(p) > 0, JSON.stringify(p));
    }
  }
  const landing = world.landings.find(({ id }) => id === "field").from;
  const start = field.nodes.west;
  for (let t = 0; t <= 1; t += 0.01) {
    // 西の道の分かれ目から、まず船着き場の南北の位置へ寄せて、まっすぐ西へ向かう
    for (const p of [{ x: start.x, z: start.z + (landing.z - start.z) * t }, { x: start.x + (landing.x + 1 - start.x) * t, z: landing.z }]) {
      assert.ok(gap(p, resolvePosition(p, field.obstacles, world.bounds, BODY_RADIUS)) < 1e-6, JSON.stringify(p));
    }
  }
});
