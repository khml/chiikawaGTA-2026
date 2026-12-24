import assert from "node:assert/strict";
import { test } from "node:test";
import { meadow } from "../src/areas/meadow/area.js";
import { CROSSWALK, CROSSWALK_DEPTH, createWalkers, crossingSeconds, STOP_LINE, stepWalkers, walkerCircles } from "../src/crossing.ts";
import { distanceToLine, pointOn } from "../src/layout.js";
import { CYCLE_SECONDS, greenLeft, lightsAt } from "../src/signals.ts";
import { Traffic } from "../src/traffic.ts";
import { CAR_RADIUS } from "../src/vehicle.ts";
import { VILLAGER_RADIUS } from "../src/villagers.ts";

const DT = 1 / 60;
const north = meadow.nodes.north;
const posts = meadow.outskirts.signalPosts;
const none = () => [];
/** 秒の間、住人を進めて、1刻みごとに each を呼ぶ。 */
function run(walkers, seconds, { from = 0, vehicles = none, cars = [] } = {}, each = () => {}) {
  for (let k = 0; k < seconds / DT; k++) {
    const time = from + k * DT;
    stepWalkers(walkers, DT, time, vehicles, cars);
    each(time);
  }
}

test("渡る住人は2人で、南の脇道と、大通りの西側を渡る", () => {
  const [side, boulevard] = createWalkers(north);
  assert.ok(side.ends.every((p) => p.z > north.z + 5) && (side.ends[0].x - north.x) * (side.ends[1].x - north.x) < 0);
  assert.ok(boulevard.ends.every((p) => p.x < north.x - 2.5) && (boulevard.ends[0].z - north.z) * (boulevard.ends[1].z - north.z) < 0);
});

test("渡りきれる青のときだけ歩き出し、渡り終えるまで青のまま、信号のたびに行き来する", () => {
  const walkers = createWalkers(north);
  const was = walkers.map(() => false);
  const arrived = walkers.map(() => []);
  run(walkers, CYCLE_SECONDS * 6, {}, (time) => walkers.forEach((w, i) => {
    if (w.moving) assert.equal(lightsAt(time)[w.with], "green", `${i} ${time}`);
    if (w.moving && !was[i]) assert.ok(greenLeft(time, w.with) >= crossingSeconds(w), `${i} ${time}`);
    if (was[i] && !w.moving) arrived[i].push(w.from);
    was[i] = w.moving;
  }));
  for (const ends of arrived) assert.deepEqual(ends.slice(0, 4), [1, 0, 1, 0]);
});

test("残りの青では渡りきれないときは、青でも歩き出さない", () => {
  for (const [i, approach] of ["main", "side"].entries()) {
    const walkers = createWalkers(north);
    let time = 0;
    while (!(greenLeft(time, approach) > 0 && greenLeft(time, approach) < crossingSeconds(walkers[i]) - 0.1)) time += DT;
    stepWalkers(walkers, DT, time, none);
    assert.equal(walkers[i].moving, false);
  }
});

test("渡る所に車がいる間は歩き出さず、停止線で待つ車は妨げにならない", () => {
  const [side] = createWalkers(north);
  const onCrossing = [{ x: north.x, z: side.ends[0].z, r: CAR_RADIUS }];
  stepWalkers([side], DT, 0, () => onCrossing);
  assert.equal(side.moving, false);
  // 停止線の先へ鼻先を出さない車
  const waiting = [{ x: north.x - 1.25, z: north.z + STOP_LINE.side + CAR_RADIUS, r: CAR_RADIUS }];
  stepWalkers([side], DT, 0, () => waiting);
  assert.equal(side.moving, true);
});

test("町の車がよけるのは渡っている子だけで、利用者の車が来ると跳んでよける", () => {
  const walkers = createWalkers(north);
  assert.deepEqual(walkerCircles(walkers), []);
  run(walkers, 1);
  assert.equal(walkerCircles(walkers).length, 1);
  const [side] = walkers;
  const car = { x: side.x, z: side.z + 2, heading: Math.PI, speed: 8 };
  run(walkers, 0.2, { from: 1, cars: [car] });
  assert.ok(side.dodging && side.height > 0.5);
  run(walkers, 1, { from: 1.2 });
  assert.ok(!side.dodging && side.height === 0);
});

test("信号の柱は、車道、車線、散歩道、ほかの固い物、花にかからず、大通りに空けた幅の外に立つ", () => {
  const { paths } = new Traffic(meadow, 1);
  const { from, to, halfWidth } = meadow.outskirts.reserved.boulevard;
  for (const post of posts) {
    const where = `${post.x},${post.z}`;
    assert.ok(meadow.roadGap(post) > post.r, where);
    assert.ok(distanceToLine(post, [from, to]) - post.r > halfWidth, where);
    for (const path of paths) assert.ok(distanceToLine(post, path.points) > CAR_RADIUS + post.r, where);
    for (const { points } of meadow.circuits) assert.ok(distanceToLine(post, points) > VILLAGER_RADIUS + post.r, where);
    const others = meadow.solids.filter((o) => "r" in o && Math.hypot(o.x - post.x, o.z - post.z) > 0.01);
    for (const o of others) assert.ok(Math.hypot(o.x - post.x, o.z - post.z) > o.r + post.r + 0.5, `${where} ${o.x},${o.z}`);
    for (const flower of meadow.outskirts.flowers) assert.ok(Math.hypot(flower.x - post.x, flower.z - post.z) > 0.5 + post.r, where);
    assert.ok(meadow.solids.some((o) => o.x === post.x && o.z === post.z), `${where} が当たり判定に無い`);
  }
});

test("どちらの信号も、大通りの両向きと脇道に灯りを向ける", () => {
  for (const id of meadow.signals) {
    const near = posts.filter((p) => Math.hypot(p.x - meadow.nodes[id].x, p.z - meadow.nodes[id].z) < 9);
    assert.deepEqual(near.flatMap(({ heads }) => heads.map(({ approach }) => approach)).sort(), ["main", "main", "side"], id);
  }
});

test("渡る住人の待つ所と通り道は固い物にかからず、待つ所は車道と車線の外にある", () => {
  for (const { ends } of createWalkers(north)) {
    for (const end of ends) assert.ok(meadow.roadGap(end) > VILLAGER_RADIUS, `${end.x},${end.z}`);
    for (const o of meadow.solids.filter((o) => "r" in o)) assert.ok(distanceToLine(o, ends) > o.r + VILLAGER_RADIUS, `${o.x},${o.z}`);
  }
});

test("停止線は町の車の鼻先のすぐ先にあり、横断歩道は停止線より交差点の側で、交わる道にかからない", () => {
  const traffic = new Traffic(meadow, 1);
  const lanes = traffic.lanes.filter((lane) => lane.approach);
  assert.equal(lanes.length, 6);
  for (const lane of lanes) {
    const node = meadow.nodes[lane.to];
    const stopped = pointOn(lane, lane.length - lane.stop);
    const ahead = Math.hypot(stopped.x - node.x, stopped.z - node.z) - STOP_LINE[lane.approach];
    assert.ok(ahead > 1.3 && ahead < 1.8, `${lane.from}>${lane.to} ${ahead}`);
  }
  assert.ok(CROSSWALK.boulevard + CROSSWALK_DEPTH / 2 < STOP_LINE.main);
  assert.ok(CROSSWALK.side + CROSSWALK_DEPTH / 2 < STOP_LINE.side);
  assert.ok(CROSSWALK.side - CROSSWALK_DEPTH / 2 >= 5, "大通りにかかる");
  assert.ok(CROSSWALK.boulevard - CROSSWALK_DEPTH / 2 >= 2.5, "脇道にかかる");
});
