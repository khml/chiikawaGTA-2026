// 120m四方にした海辺の町全体の配置。岬や海の家の表だけを調べる cape.test.js と違い、草木も置いた町で調べる。
import assert from "node:assert/strict";
import { test } from "node:test";
import { findPath } from "../../../e2e/pilot.mjs";
import { HALF_SIZE } from "../../layout.ts";
import { BODY_RADIUS, resolvePosition } from "../../movement.ts";
import { CAR_RADIUS } from "../../vehicle.ts";
import { createWorld } from "../../world.ts";
import * as AREAS from "../index.js";
import { shoreAt } from "./area.ts";
import { coastAt, ORDER, POOLS, ROCKS, SEATS, STALL, standSpotOf, TIP } from "./cape.ts";
import { ORNAMENTS } from "./outer.ts";

const world = createWorld(Object.values(AREAS));
const beach = world.areas.find(({ id }) => id === "beach");
const { center, half, local } = beach;
const at = ({ x, z }) => ({ x: x + center.x, z: z + center.z });
const obstacles = world.areas.flatMap((area) => area.obstacles);
const round = ({ x, z }) => [Math.round(x * 100) / 100, Math.round(z * 100) / 100];
const free = (p, radius = BODY_RADIUS) => {
  const q = resolvePosition(at(p), beach.obstacles, world.bounds, radius);
  return Math.hypot(q.x - center.x - p.x, q.z - center.z - p.z) < 1e-9;
};

test("海辺は120m四方", () => {
  assert.equal(half, 60);
});

test("いまの60m四方の分かれ目、道、散歩道、駐車場所、名所、海の家、桟橋は、町の中の同じ場所にある", () => {
  const nodes = {
    entry: [-1, -21], northeast: [20, -13], southeast: [19, 4], middle: [0, 3], southwest: [-19, 4], northwest: [-20, -13],
  };
  for (const [id, spot] of Object.entries(nodes)) assert.deepEqual(round(local.nodes[id]), spot, id);
  const middles = [
    ["entry", "northeast", 8.93, -15.5], ["northeast", "southeast", 20.9, -4.42], ["southeast", "middle", 9.56, 2.3],
    ["middle", "southwest", -9.44, 4.7], ["southwest", "northwest", -20.9, -4.42], ["northwest", "entry", -11.12, -18.47],
    ["entry", "middle", 0.8, -9.05],
  ];
  for (const [from, to, ...spot] of middles) {
    const road = local.roads.find((r) => r.from === from && r.to === to);
    assert.deepEqual(round(road.points[Math.floor(road.points.length / 2)]), spot, `${from} ${to}`);
  }
  assert.deepEqual(local.circuits.slice(0, 3).map((c) => round(c.points[0])), [[14, -7.4], [-6.41, -7.2], [-6.27, 10.6]]);
  assert.deepEqual(local.parking.slice(0, 2).map(round), [[9.76, -1.39], [-9.69, -15.06]]);
  assert.deepEqual(local.landmarks.map((l) => [l.kind, ...round(l)]), [
    ["seahouse", 18, 11.2], ["boat", -21.4, 11.6], ["campfire", 1, 9.8], ["castle", 5.6, 12.8], ["parasol", -3.4, 13],
    ["parasol", 13.6, 13.4], ["parasol", -17.4, 13.6], ["house", 10, -7.2], ["house", -11, -7.2],
  ]);
  assert.deepEqual([local.sea.rental, local.sea.islet].map(round), [[18.77, 8.72], [19.5, 24.8]]);
  assert.deepEqual([local.sea.pier.x, local.sea.pier.from, local.sea.pier.to], [10, 15, 25]);
});

test("いまの依頼は、始まりと行き先と制限時間が変わらない", () => {
  const table = [
    ["貝ひろい", 80, [-2.6, 7.6], [[-6.5, 14.6], [-9.4, 13.9], [-14.6, 14.4], [-19.2, 8.4], [-5.2, 9.2], [-1.4, 14.9], [3.2, 14.3], [7.6, 10.4], [12.4, 10.2], [15.6, 14.6]]],
    ["うきわのお届け", 70, [3.72, 1.64], [[16.22, 4.07], [-21.7, -4.37], [10.26, -15.87], [-11.36, 5.55]]],
    ["貝もぐり", 130, [-6.5, 13.7], [[-17, 25], [-14.2, 23.2], [-11.4, 25.6], [-8.8, 23], [-6, 25.8], [-3.4, 23], [-0.6, 25.4], [2.2, 24.6]]],
    ["小島の宝さがし", undefined, [11, 12], [[17.2, 24.2], [22, 24], [19.6, 24.9]]],
    ["夜の宝探し", 150, [3.2, 8.6], [[-18, 9.6], [-14, 13.8], [-13, 8.4], [-8, 13.6], [-5.6, 9.4], [-5, 12.6], [-1, 13.8], [4.8, 9.8], [7.6, 13.4], [8.6, 9.2], [12.8, 8], [15.4, 14]]],
    ["風のわたげ", 100, [-9, 7.5], [[-16, 10], [-12, 12], [-8, 10.5], [-4.5, 12.5], [2.5, 12], [6.5, 9]]],
  ];
  assert.deepEqual(table.map(([title]) => {
    const { seconds, start, stages } = local.missions.find((m) => m.title === title);
    return [title, seconds, round(start), stages.flatMap((s) => s.targets.map(round))];
  }), table);
  assert.deepEqual(round(local.doorstep), [10.26, -15.87]);
  assert.deepEqual(round(local.errand.start), [-0.27, -12.59]);
});

test("道の上を、岬の先、潮だまり、注文する所、いす、東の浜まで歩いて行ける", () => {
  const from = at({ x: local.nodes.middle.x, z: local.nodes.middle.z });
  const spots = [TIP, ORDER, ...SEATS.map(standSpotOf), { x: 45, z: 12 }, { x: -45, z: -45 }, { x: 45, z: -45 },
    ...POOLS.map((p) => ({ x: p.x + p.r + 0.5, z: p.z }))];
  for (const spot of spots) assert.ok(findPath({ bounds: world.bounds, obstacles, lines: [] }, from, at(spot), "walk"), JSON.stringify(spot));
});

test("泳げる範囲の外の岬は、陸として歩ける", () => {
  const { x, z } = TIP;
  assert.ok(z > shoreAt(x) + 10, "いまの波打ち際より南");
  assert.ok(z < local.sea.shoreAt(x));
  assert.ok(free(TIP));
});

test("海沿いの道と駐車場所に、固い物も植物も重ならない", () => {
  for (const o of beach.obstacles.filter((o) => "r" in o)) assert.ok(beach.distanceToRoad(o) - o.r > 1.25, JSON.stringify(o));
  for (const spot of beach.parking) {
    for (const o of beach.obstacles.filter((o) => "r" in o)) assert.ok(Math.hypot(o.x - spot.x, o.z - spot.z) > o.r + 0.85, JSON.stringify(o));
  }
});

test("北の通路から町の中へは、車の幅で通れる", () => {
  for (let z = -59; z <= local.nodes.entry.z; z += 0.5) {
    assert.ok(free({ x: local.nodes.entry.x, z }, CAR_RADIUS), `${z}`);
  }
});

test("外側のどこに立っても、14m以内に置物、建物、休む所、大きな木や岩のどれかがある", () => {
  const big = local.plants.filter((p) => !p.fence && ["tree", "palm", "rock"].includes(p.kind));
  const things = [...ORNAMENTS, ...ROCKS, ...POOLS, ...SEATS, STALL, ...local.landmarks, ...big];
  const bare = [];
  for (let x = -55; x <= 55; x += 2) {
    for (let z = -55; z <= 55; z += 2) {
      if (Math.max(Math.abs(x), Math.abs(z)) < HALF_SIZE || (x ** 4 + z ** 4) ** 0.25 > half - 5) continue;
      if (z > coastAt(shoreAt, x) || !free({ x, z })) continue;
      if (!things.some((o) => Math.hypot(o.x - x, o.z - z) < 14)) bare.push([x, z]);
    }
  }
  assert.deepEqual(bare, []);
});

test("足した置物は、ほかの置物、岩、潮だまり、いまの名所と重ならず、陸の囲いの内側にある", () => {
  const others = [...ROCKS, ...POOLS, ...local.landmarks, STALL];
  ORNAMENTS.forEach((a, i) => {
    for (const b of [...others, ...ORNAMENTS.slice(i + 1)]) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > a.r + b.r, `${a.kind} ${JSON.stringify(b)}`);
    assert.ok(a.z + a.r < coastAt(shoreAt, a.x) - 0.5 && (a.x ** 4 + a.z ** 4) ** 0.25 < half - 4, `${a.kind} ${a.x},${a.z}`);
    assert.ok(Math.max(Math.abs(a.x), Math.abs(a.z)) > 9, a.kind);
  });
});

test("海辺の依頼は、足した置物をよけて歩く道のりでも、制限時間の7割で終えられる", () => {
  // 遊びを挟む依頼は、道のりだけでは時間が決まらないので、いまの確認（各遊びのテストと e2e）に任せる
  for (const mission of beach.missions.filter(({ seconds, stages }) => seconds && stages.every((s) => !s.play))) {
    let here = mission.start;
    let seconds = 0;
    for (const stage of mission.stages) {
      const left = [...stage.targets];
      const mode = stage.onFoot ? "walk" : "drive";
      while (left.length) {
        left.sort((a, b) => Math.hypot(a.x - here.x, a.z - here.z) - Math.hypot(b.x - here.x, b.z - here.z));
        const next = left.shift();
        const path = findPath({ bounds: world.bounds, obstacles: beach.obstacles, lines: [] }, here, next, mode);
        assert.ok(path, `${mission.title} ${JSON.stringify(next)}`);
        seconds += path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - path[i].x, p.z - path[i].z), 0) / (stage.onFoot ? 1.5 : 4);
        here = next;
      }
    }
    assert.ok(seconds < mission.seconds * 0.7, `${mission.title}: ${seconds.toFixed(1)}秒`);
  }
});

test("海辺から出る、または海辺へ届けるおつかいは、広がった道のりでも制限時間の7割で走れる", () => {
  const errands = world.areas.flatMap((area) => area.missions.map((mission) => ({ area, mission })))
    .filter(({ area, mission }) => mission.seconds && mission.stages.every((s) => !s.play)
      && (area.id === "beach") !== mission.stages.every((s) => s.targets.every((p) => world.areaAt(p) === beach))
      && (area.id === "beach" || mission.stages.some((s) => s.targets.some((p) => world.areaAt(p) === beach))));
  assert.ok(errands.length >= 1);
  const lines = world.areas.flatMap((area) => [...area.roads.map((r) => r.points), ...area.passages]);
  for (const { mission } of errands) {
    let here = mission.start;
    let seconds = 0;
    for (const stage of mission.stages) {
      for (const next of stage.targets) {
        const path = findPath({ bounds: world.bounds, obstacles, lines }, here, next, "drive");
        assert.ok(path, mission.title);
        seconds += path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - path[i].x, p.z - path[i].z), 0) / 6;
        here = next;
      }
    }
    assert.ok(seconds < mission.seconds * 0.7, `${mission.title}: ${seconds.toFixed(1)}秒 / ${mission.seconds}秒`);
  }
});
