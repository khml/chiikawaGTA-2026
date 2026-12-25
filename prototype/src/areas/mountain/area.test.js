import assert from "node:assert/strict";
import { test } from "node:test";
import { distanceToLine, ROAD_WIDTH } from "../../layout.ts";
import { BODY_RADIUS, resolvePosition } from "../../movement.ts";
import { LANDINGS } from "../../river.ts";
import { CAR_CLIMB } from "../../terrain.ts";
import * as AREAS from "../index.js";
import { createWorld } from "../../world.ts";
import { mountain } from "./index.js";
import { heightAt, PEAK, PLAZA_RADIUS } from "./hills.ts";
import { RESERVED } from "./reserved.ts";

const grid = (step, limit = mountain.half) => {
  const count = Math.floor((limit * 2) / step) + 1;
  return Array.from({ length: count * count }, (_, i) => ({ x: (i % count) * step - limit, z: Math.floor(i / count) * step - limit }));
};
const steepness = ({ x, z }) => Math.hypot(heightAt(x + 0.1, z) - heightAt(x - 0.1, z), heightAt(x, z + 0.1) - heightAt(x, z - 0.1)) / 0.2;

test("山のどこでも、車の上れる傾きを超えない", () => {
  const steep = grid(0.25).filter((p) => steepness(p) > CAR_CLIMB - 0.03);
  assert.deepEqual(steep.slice(0, 3), []);
});

test("頂上は平らな広場で、エリアの端と通路の口は高さ0", () => {
  for (const p of grid(1, PLAZA_RADIUS)) {
    const at = { x: PEAK.x + p.x, z: PEAK.z + p.z };
    if (Math.hypot(p.x, p.z) < PLAZA_RADIUS) assert.equal(heightAt(at.x, at.z), PEAK.height);
  }
  for (const p of grid(1)) {
    if (Math.max(Math.abs(p.x), Math.abs(p.z)) > mountain.half - 3.5) assert.equal(heightAt(p.x, p.z), 0, JSON.stringify(p));
  }
});

test("車の道は村から頂上の広場まで通っていて、道の上は平らか、ゆるい坂", () => {
  const points = mountain.roads.flatMap((road) => road.points);
  assert.ok(points.some((p) => heightAt(p.x, p.z) === PEAK.height));
  assert.ok(points.some((p) => heightAt(p.x, p.z) === 0));
});

test("そりと山の遊びのために空けた場所に、固い物はない", () => {
  const plants = mountain.plants.map(({ x, z, solid }) => ({ x, z, r: solid }));
  const solids = [...plants, ...mountain.solids];
  const free = (p, r) => solids.every((o) => Math.hypot(o.x - p.x, o.z - p.z) >= o.r + r);
  // 池の場所は、水が占める
  const { sledCourses, sledJumps, lostSpots, pond, ...places } = RESERVED;
  for (const [name, p] of Object.entries(places)) assert.ok(free(p, p.r * 0.8), name);
  for (const p of [...sledJumps, ...lostSpots]) assert.ok(free(p, p.r), JSON.stringify(p));
  for (const line of [sledCourses.easy, sledCourses.fast]) {
    for (const o of solids) assert.ok(distanceToLine(o, line) >= o.r + sledCourses.halfWidth * 0.8, JSON.stringify(o));
  }
});

test("そりのコースは、頂上の小屋からふもとの返却所まで、車の道を横切らない", () => {
  const { sledCourses, sledHut, sledReturn } = RESERVED;
  for (const line of [sledCourses.easy, sledCourses.fast]) {
    assert.ok(Math.hypot(line[0].x - sledHut.x, line[0].z - sledHut.z) <= sledHut.r + 2);
    assert.ok(Math.hypot(line.at(-1).x - sledReturn.x, line.at(-1).z - sledReturn.z) <= sledReturn.r + 1);
    for (const road of mountain.roads) {
      for (const p of road.points) assert.ok(distanceToLine(p, line) > ROAD_WIDTH / 2, JSON.stringify(p));
    }
  }
});

test("町から頂上まで、野原を通る1続きの道と通路でつながっている", () => {
  const { areas, canWalk } = createWorld(Object.values(AREAS));
  const [field, top] = ["field", "mountain"].map((id) => areas.find((area) => area.id === id));
  const passage = top.passages[0];
  assert.ok(field.distanceToRoad(passage[0]) < 0.5);
  // 2つのエリアの間の、どちらの四角にも入らない所
  const between = passage.filter((p) => p.z < field.center.z - field.half && p.z > top.center.z + top.half);
  assert.ok(between.length > 2);
  assert.ok(canWalk(between[0], between.at(-1), []));
});

test("エリアを回る依頼は、先につないだ山を勝手に足さない", () => {
  const { areas } = createWorld(Object.values(AREAS));
  const tour = areas.find(({ id }) => id === "field").missions.find((m) => m.title.includes("旗めぐり"));
  assert.equal(tour.stages[0].targets.length, areas.filter(({ beyond }) => !beyond).length);
});

const CELL = 0.5;
/** 村の通路の口から歩いて行ける升目と、空いているのに行けない升目。 */
function walk() {
  const world = createWorld(Object.values(AREAS));
  const area = world.areas.find(({ id }) => id === "mountain");
  const { center, half } = area;
  const obstacles = /** @type {import("../../movement.ts").Circle[]} */ (area.obstacles);
  const { bounds } = world;
  const free = (i, k) => {
    const p = { x: i * CELL, z: k * CELL };
    const near = obstacles.filter((o) => Math.hypot(o.x - p.x, o.z - p.z) < o.r + 1);
    const q = resolvePosition(p, near, bounds, BODY_RADIUS);
    return Math.hypot(p.x - q.x, p.z - q.z) < 0.05;
  };
  const start = area.nodes[area.entry];
  const seen = new Set();
  const reached = [];
  const queue = [[Math.round(start.x / CELL), Math.round(start.z / CELL)]];
  while (queue.length) {
    const [i, k] = queue.pop();
    const [x, z] = [i * CELL - center.x, k * CELL - center.z];
    // 通路を南へ戻った先は、野原
    if (seen.has(`${i},${k}`) || z > half + 4) continue;
    seen.add(`${i},${k}`);
    if (!free(i, k)) continue;
    reached.push({ x, z });
    queue.push([i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]);
  }
  return { reached, center };
}

test("歩いて、船着き場の口のほかは、外周の茂みの外へ出られない", () => {
  const { reached, center } = walk();
  const { from } = LANDINGS.find(({ id }) => id === "mountain");
  const atPier = ({ x, z }) => Math.hypot(center.x + x - from.x, center.z + z - from.z) < 5;
  const out = reached.filter(({ x, z }) => z < mountain.half - 2 && (x ** 4 + z ** 4) ** 0.25 > mountain.half - 2.4 && !atPier({ x, z }));
  assert.deepEqual(out.slice(0, 3), []);
});

test("村から、空けた場所のすべてへ歩いて行ける", () => {
  const { reached } = walk();
  const { sledCourses, sledJumps, lostSpots, pond, ...places } = RESERVED;
  // 池は、岸まで行ければよい
  assert.ok(reached.some((q) => Math.hypot(q.x - pond.x, q.z - pond.z) < pond.r + 1));
  for (const p of [...Object.values(places), ...sledJumps, ...lostSpots, ...sledCourses.easy, ...sledCourses.fast]) {
    assert.ok(reached.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 1), JSON.stringify(p));
  }
});
