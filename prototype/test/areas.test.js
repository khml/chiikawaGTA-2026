// 登録したすべてのエリアが守る決まり。エリアを足すと、自動で対象になる。
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import * as AREAS from "../src/areas/index.js";
import { template } from "../src/areas/_template/index.js";
import { distanceToLine, HALF_SIZE, outward, pitchBetween, ROAD_WIDTH, SIDES } from "../src/layout.ts";
import { BODY_RADIUS } from "../src/movement.ts";
import { Traffic } from "../src/traffic.ts";
import { CAR_RADIUS, carCircles } from "../src/vehicle.ts";
import { residentsIn, VILLAGER_RADIUS, Villagers } from "../src/villagers.ts";
import { createWorld } from "../src/world.ts";

const folder = fileURLToPath(new URL("../src/areas/", import.meta.url));
const registered = Object.values(AREAS);
const hub = registered.find((area) => !area.side);
// ひな型は、写した人が最初から正しい状態で始められるように、同じ決まりで調べる
const cases = [...createWorld(registered).areas, createWorld([hub, template]).areas[1]];
const gapTo = (p, o) => ("r" in o ? Math.hypot(p.x - o.x, p.z - o.z) - o.r : Math.hypot(
  Math.max(o.minX - p.x, 0, p.x - o.maxX), Math.max(o.minZ - p.z, 0, p.z - o.maxZ)));

for (const area of cases) {
  const { name, center, circuits, distanceToRoad, half, landmarks, missions, obstacles, parking, passages, roads } = area;

  test(`${name}：道と通路の上に、何も置かれていない`, () => {
    for (const points of [...roads.map((r) => r.points), ...passages]) {
      for (const p of points) for (const o of obstacles) assert.ok(gapTo(p, o) > ROAD_WIDTH / 2, JSON.stringify({ p, o }));
    }
    // 線の点の間隔より小さい物が、点の間に入り込むのも見逃さない
    for (const o of obstacles.filter((o) => "r" in o)) assert.ok(distanceToRoad(o) - o.r > ROAD_WIDTH / 2, JSON.stringify(o));
  });

  test(`${name}：道は囲いの内側にあり、どの分かれ目も2本以上の道につながる`, () => {
    for (const { points } of roads) {
      for (const p of points) assert.ok(Math.max(Math.abs(p.x - center.x), Math.abs(p.z - center.z)) < half - 5, JSON.stringify(p));
    }
    for (const id of Object.keys(area.nodes)) {
      assert.ok(roads.filter(({ from, to }) => from === id || to === id).length >= 2, id);
    }
  });

  test(`${name}：散歩道は、道や置物から離れている`, () => {
    circuits.forEach(({ points }, i) => points.forEach((p) => {
      assert.ok(distanceToRoad(p) > ROAD_WIDTH / 2 + VILLAGER_RADIUS, `散歩道${i} 道 ${JSON.stringify(p)}`);
      for (const o of obstacles) assert.ok(gapTo(p, o) > VILLAGER_RADIUS, `散歩道${i} ${JSON.stringify(o)}`);
    }));
  });

  test(`${name}：停めてある車は、道、置物、散歩道に重ならない`, () => {
    parking.flatMap(carCircles).forEach((c) => {
      assert.ok(distanceToRoad(c) > ROAD_WIDTH / 2 + CAR_RADIUS, `道 ${JSON.stringify(c)}`);
      for (const o of obstacles) assert.ok(gapTo(c, o) > CAR_RADIUS, JSON.stringify(o));
      for (const { points } of circuits) assert.ok(distanceToLine(c, points) > CAR_RADIUS + VILLAGER_RADIUS, JSON.stringify(c));
    });
  });

  test(`${name}：住人は10分歩いても、車道に出ず、物にめり込まない`, () => {
    const villagers = new Villagers(circuits, area.villagers, residentsIn(area));
    const cars = parking.map((place) => ({ ...place, speed: 0 }));
    for (let t = 0; t < 600; t += 1 / 30) {
      villagers.update(1 / 30, [], cars, null);
      // 持ち場の住人の場所は residents.test.js で調べる
      for (const v of villagers.list.filter((o) => !o.post)) {
        assert.ok(distanceToRoad(v) > ROAD_WIDTH / 2, `車道 ${v.x},${v.z}`);
        for (const o of obstacles) assert.ok(gapTo(v, o) > 0, `物 ${JSON.stringify(o)}`);
      }
    }
  });

  test(`${name}：名所どうしは重ならない`, () => {
    landmarks.forEach((a, i) => landmarks.slice(i + 1).forEach((b) =>
      assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > a.r + b.r, `${a.kind} ${b.kind}`)));
  });

  test(`${name}：依頼があり、目的地はどれも物にふさがれていない`, () => {
    assert.ok(missions.length);
    for (const { title, start, stages } of missions) {
      const spots = [{ ...start, radius: CAR_RADIUS },
        ...stages.flatMap((s) => s.targets.map((t) => ({ ...t, radius: s.onFoot ? BODY_RADIUS : CAR_RADIUS })))];
      for (const spot of spots) {
        for (const o of obstacles) assert.ok(gapTo(spot, o) > spot.radius, `${title} ${JSON.stringify({ spot, o })}`);
      }
    }
  });

  test(`${name}：集めて回る依頼は、一番きつい制限時間でも間に合う`, () => {
    // 時間制限のない依頼は、間に合わないことがない
    for (const mission of missions.filter(({ seconds, stages }) => seconds && stages.every((s) => !s.play))) {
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
      assert.ok(seconds < mission.seconds * 0.7, `${mission.title}: ${seconds.toFixed(1)}秒`);
    }
  });

  test(`${name}：町の車は10分走っても、ぶつからず、詰まらず、車体が道からはみ出さない`, () => {
    const traffic = new Traffic(area, area.traffic);
    const touching = (a, b) => carCircles(a).some((p) => carCircles(b).some((q) => Math.hypot(p.x - q.x, p.z - q.z) < p.r + q.r - 0.02));
    let last = traffic.cars.map(({ x, z }) => ({ x, z }));
    for (let t = 0; t < 600; t += 1 / 30) {
      traffic.update(1 / 30, [], { x: 999, z: 999 });
      traffic.cars.forEach((car, i) => {
        // 詰まった車は別の道へ移されて stuck が0に戻るので、移されたことは位置の飛びで見つける
        const moved = Math.hypot(car.x - last[i].x, car.z - last[i].z);
        assert.ok(moved < 0.3, `車${i}が${moved.toFixed(1)}m飛んだ（${t.toFixed(0)}秒）`);
        // 分かれ目では車体の角が外へ振れるので、丸く広げて敷く分（props/ground.js）までを道とする
        const turning = Object.values(area.nodes).some((n) => Math.hypot(n.x - car.x, n.z - car.z) < 5);
        const edge = ROAD_WIDTH / 2 + (turning ? 0.25 : 0);
        for (const c of carCircles(car)) assert.ok(distanceToRoad(c) + c.r < edge, `道の外 ${c.x},${c.z}`);
        for (const other of traffic.cars.slice(i + 1)) assert.ok(!touching(car, other), "衝突");
      });
      last = traffic.cars.map(({ x, z }) => ({ x, z }));
    }
  });
}

test("エリアの名前はフォルダーと同じで、方角は重ならない", () => {
  // 同じ所から同じ方角へは、1つしかつなげない
  const sides = registered.filter((area) => area.side).map((area) => `${area.beyond ?? hub.id}:${area.side}`);
  assert.equal(new Set(sides).size, sides.length);
  for (const { id, side, lines, name } of registered) {
    assert.ok(existsSync(join(folder, id, "index.js")), id);
    assert.ok(name && lines.length && (!side || side in SIDES), id);
  }
});

test("エリアは、ほかのエリアのファイルを読み込まない", () => {
  for (const file of readdirSync(folder, { recursive: true }).filter((f) => /\.m?js$/.test(f) && f !== "index.js")) {
    const own = file.split("/")[0];
    for (const [, path] of readFileSync(join(folder, file), "utf8").matchAll(/from "(\.[^"]+)"/g)) {
      const target = relative(folder, join(dirname(join(folder, file)), path));
      // 操作の確認とテストでは、行き来の起点になる草原を参照してよい
      if (basename(file).startsWith("e2e") || file.endsWith(".test.js")) continue;
      assert.ok(target.startsWith("..") || target.split("/")[0] === own, `${file} → ${path}`);
    }
  }
});

test("エリアの先につないだエリアは、つなぎ元の向こう側にあり、つなぎ元を外すと中心の空いた方角につながる", () => {
  for (const area of registered.filter(({ beyond }) => beyond)) {
    const parent = registered.find(({ id }) => id === area.beyond);
    const centerIn = (list, id) => createWorld(list).areas.find((other) => other.id === id).center;
    const { x, z } = SIDES[area.side];
    const [from, to] = [centerIn(registered, parent.id), centerIn(registered, area.id)];
    assert.equal((to.x - from.x) * x + (to.z - from.z) * z, pitchBetween(parent, area), area.id);
    // 同じ方角が埋まっていると、重ならないように、そのエリアは入らない
    if (registered.some((other) => other.side === area.side && !other.beyond)) continue;
    const moved = centerIn(registered.filter((other) => other !== parent), area.id);
    assert.equal(moved.x * x + moved.z * z, pitchBetween(hub, area), area.id);
  }
});

test("どのエリアを外しても、残りで世界を作れる", () => {
  for (const area of registered.filter(({ side }) => side)) {
    const { areas, areaAt } = createWorld(registered.filter((other) => other !== area));
    const left = registered.filter((other) => other.beyond === area.id
      && registered.some((blocker) => blocker !== area && blocker.side === other.side && !blocker.beyond));
    assert.equal(areas.length, registered.length - 1 - left.length);
    // 先にエリアをつないであるエリアを外すと、そのエリアが中心へ寄って、空いた所に入る
    if (area.beyond || registered.some((other) => other.beyond === area.id)) continue;
    const { x, z } = SIDES[area.side];
    assert.equal(areaAt({ x: x * pitchBetween(hub, area), z: z * pitchBetween(hub, area) }), undefined);
    // 出口の茂みが元に戻り、通路の入口をふさぐ
    const mouth = outward(area.side, hub.half - 2.4);
    assert.ok(areas[0].plants.some((p) => Math.hypot(p.x - mouth.x, p.z - mouth.z) < 2.6));
  }
});
