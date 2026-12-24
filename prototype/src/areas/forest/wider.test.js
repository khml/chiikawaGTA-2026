// 森を広げても、前からある物が動かず、奥のどこからでも帰り道が見つかることを確かめる。
import assert from "node:assert/strict";
import { test } from "node:test";
import { resolvePosition } from "../../movement.ts";
import { createRouter } from "../../route.ts";
import { missionSpots } from "../../scenery.ts";
import { createWorld } from "../../world.ts";
import * as AREAS from "../index.js";
import { DEEP_HALF, ENTRY, EXITS, SPRING, TREEHOUSE, VALLEY } from "./deep-plan.ts";

const world = createWorld(Object.values(AREAS));
const forest = world.areas.find(({ id }) => id === "forest");
const { center, nodes, obstacles } = forest;
/** 依頼の場所。広げる前の値。 */
const SPOTS = [[0.5, 4.4], [-8.5, -23.1], [-18.3, 19.5], [17.1, 19.3], [-22, -6.7], [19.8, -18.6], [9, -2.6], [9, 5.3], [-15.2, -15.9], [3, -19], [19.6, 4.6], [-16, 0]];
const same = (actual, expected) => assert.deepEqual(actual.map(({ x, z }) => [x, z].map((v) => Number(v.toFixed(1)))), expected);

test("家、お店、依頼の場所は、60m四方だったときと同じ所にある", () => {
  assert.equal(AREAS.forest.half, DEEP_HALF);
  const marks = (kind) => AREAS.forest.landmarks.filter((mark) => mark.kind === kind);
  same(marks("mushhouse"), [[9, 8.8], [-18.5, -17.5], [3, -22.5]]);
  same([...marks("ramen"), ...marks("sphinx")], [[9, -6], [-20.8, 0]]);
  same(AREAS.forest.residents, [[9.6, -5.5]]);
  same(missionSpots(AREAS.forest.missions), SPOTS);
});

test("人の通れる所なら、森のどこからでも、入口と里への通路までの道案内が見つかる", () => {
  const router = createRouter(world.areas);
  const goals = [nodes[ENTRY], nodes[EXITS.north]];
  const starts = [TREEHOUSE, VALLEY, SPRING].map(({ x, z }) => ({ x: center.x + x + 5, z: center.z + z }));
  for (let x = -54; x <= 54; x += 9) for (let z = -54; z <= 54; z += 9) if ((x ** 4 + z ** 4) ** 0.25 < 54) starts.push({ x: center.x + x, z: center.z + z });
  for (const spot of starts) {
    const from = resolvePosition(spot, obstacles, world.bounds);
    for (const to of goals) {
      const { points, length } = router.route(from, to);
      const end = points.at(-1);
      assert.ok(Number.isFinite(length) && Math.hypot(end.x - to.x, end.z - to.z) < 1, JSON.stringify({ from, to }));
    }
  }
});
