import assert from "node:assert/strict";
import { test } from "node:test";
import { distanceToLine, PASSAGE_LENGTH, ROAD_WIDTH } from "../../layout.ts";
import { BODY_RADIUS, resolvePosition } from "../../movement.ts";
import { LANDINGS } from "../../river.ts";
import { doorsOf, roomOf } from "../../rooms.ts";
import { createWorld } from "../../world.ts";
import * as AREAS from "../index.js";
import { canal, pierGate, water, wheel } from "./area.ts";
import { village } from "./index.js";

const world = createWorld(Object.values(AREAS));
const area = world.areas.find(({ id }) => id === "village");
const forest = world.areas.find(({ id }) => id === "forest");
const { center, half } = area;
const obstacles = world.areas.flatMap((other) => other.obstacles);
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const toWorld = ({ x, z }) => ({ x: center.x + x, z: center.z + z });

const CELL = 0.4;
// 町の中心を升目の角にする。町を広げて中心が動いても、同じ所を調べる
const cellOf = ({ x, z }) => [Math.round((x - center.x) / CELL), Math.round((z - center.z) / CELL)];
const free = (p) => {
  const near = obstacles.filter((o) => !("r" in o) || gap(o, p) < o.r + 1);
  return gap(p, resolvePosition(p, near, world.bounds, BODY_RADIUS)) < 0.05;
};
/** from から歩いて行ける升目。里の外（通路の先）へは広げない。 */
function reachableFrom(from) {
  const seen = new Set();
  const reached = [];
  const queue = [cellOf(from)];
  while (queue.length) {
    const [i, k] = queue.pop();
    const p = toWorld({ x: i * CELL, z: k * CELL });
    if (seen.has(`${i},${k}`) || p.z > center.z + half + 4) continue;
    seen.add(`${i},${k}`);
    if (!free(p)) continue;
    reached.push(p);
    queue.push([i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]);
  }
  return reached;
}
const entry = area.nodes[area.entry];
const reached = reachableFrom(entry);
const near = (p, reach = 0.8) => reached.some((q) => gap(p, q) < reach);

test("水車の里は森の真北に、通路1本ぶん離れてある", () => {
  assert.equal(center.x, forest.center.x);
  assert.equal(forest.center.z - center.z, forest.half + PASSAGE_LENGTH + half);
});

test("入口から、道の分かれ目、停めた車、依頼の場所、水車小屋の戸へ歩いて行ける", () => {
  const door = doorsOf([area]).find(({ room }) => room.id === "mill");
  // 川の依頼の行き先は、里の外にある
  const spots = [...Object.values(area.nodes), ...area.parking, door,
    ...area.missions.flatMap(({ start, stages }) => [start, ...stages.flatMap(({ targets }) => targets)])
      .filter((p) => Math.abs(p.x - center.x) <= half && Math.abs(p.z - center.z) <= half)];
  for (const p of spots) assert.ok(near(p), JSON.stringify(p));
});

test("入口から東の端の船着き場への口まで歩いて行ける", () => {
  const shore = toWorld(pierGate);
  const { from } = LANDINGS.find(({ id }) => id === "village");
  assert.deepEqual(shore, { x: from.x, z: from.z });
  assert.ok(near({ x: shore.x - BODY_RADIUS - 0.2, z: shore.z }));
});

test("里の中に、入ると出られない所がない。空いている升目はどこも入口とつながる", () => {
  const connected = new Set(reached.map((p) => cellOf(p).join()));
  const lost = [];
  const limit = Math.floor((half - 3) / CELL);
  for (let i = -limit; i <= limit; i++) {
    for (let k = -limit; k <= limit; k++) {
      const p = toWorld({ x: i * CELL, z: k * CELL });
      // 囲いの茂みの外側の角は、そもそも入れない
      if (((p.x - center.x) ** 4 + (p.z - center.z) ** 4) ** 0.25 > half - 4) continue;
      if (free(p) && !connected.has(`${i},${k}`)) lost.push(p);
    }
  }
  assert.deepEqual(lost.slice(0, 5), []);
});

test("水路には入れず、小さな橋と道の橋で向こう岸へ渡れる", () => {
  for (const x of [-5, 0, 9, 24]) assert.ok(!free(toWorld({ x, z: canal.z })), `${x}`);
  assert.ok(free(toWorld({ x: canal.footbridge, z: canal.z })));
  assert.ok(free(toWorld({ x: canal.roadBridge, z: canal.z })));
  for (const road of village.roads) {
    for (const p of road.points) for (const o of water) assert.ok(gap(p, o) - o.r > ROAD_WIDTH / 2, JSON.stringify(p));
  }
});

test("水車の車輪は、水路の水の上にある", () => {
  for (const x of [wheel.x - wheel.radius, wheel.x, wheel.x + wheel.radius]) {
    assert.ok(water.some((o) => gap(o, { x, z: wheel.z }) < o.r + 0.2), `${x}`);
  }
});

test("水車小屋の中で、立つ場所から戸口まで家具にふさがれない", () => {
  const room = roomOf("mill");
  for (const spot of room.standing) for (const item of room.furniture) assert.ok(gap(spot, item) > item.r + BODY_RADIUS);
});

test("森からの通路は、北のきのこの家をよけて、里の入口までまっすぐ北へ伸びる", () => {
  const [line] = area.passages;
  assert.ok(gap(line.at(-1), entry) < 1e-6);
  assert.ok(gap(line[0], forest.nodes[forest.local.exits.north]) < 1e-6);
  for (const p of line) assert.ok(Math.abs(p.x - line[0].x) < 1e-6);
  const solids = obstacles.filter((o) => "r" in o);
  for (const o of solids) assert.ok(distanceToLine(o, line) - o.r > ROAD_WIDTH / 2, JSON.stringify(o));
});

test("川の通る東の外側には、里の依頼も置物も置かない", () => {
  for (const o of village.solids) assert.ok(o.x < half, JSON.stringify(o));
});

test("森を外した世界では、草原の北は野原が使うので、里は入らない", () => {
  const { areas } = createWorld(Object.values(AREAS).filter(({ id }) => id !== "forest"));
  assert.ok(!areas.some(({ id }) => id === "village"));
});
