import assert from "node:assert/strict";
import { test } from "node:test";
import { template } from "../src/areas/_template/index.js";
import * as AREAS from "../src/areas/index.js";
import { PASSAGE_LENGTH, pitchBetween, SIDES } from "../src/layout.ts";
import { mapWindow } from "../src/minimap.js";
import { resolvePosition } from "../src/movement.ts";
import { nearBridge } from "../src/river.ts";
import { CAR_RADIUS } from "../src/vehicle.ts";
import { createWorld } from "../src/world.ts";

const registered = Object.values(AREAS);
const hub = registered.find((area) => !area.side);
const worlds = {
  "草原だけ": [hub],
  "ひな型を足した世界": [hub, template],
  "登録したすべて": registered,
};
const STEP = 0.5;

/** 草原の中央から、体の半径を保ったまま歩いて行ける所をすべて調べる。 */
function reachable({ areas, bounds }) {
  const obstacles = areas.flatMap((area) => area.obstacles);
  const stands = (x, z) => {
    const near = obstacles.filter((o) => ("r" in o ? Math.hypot(o.x - x, o.z - z) < o.r + 1 : true));
    const p = resolvePosition({ x, z }, near, bounds);
    return Math.hypot(p.x - x, p.z - z) < 0.05;
  };
  const seen = new Set(["0,0"]);
  const queue = [[0, 0]];
  while (queue.length) {
    const [i, k] = queue.pop();
    for (const [a, b] of [[i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]]) {
      const key = `${a},${b}`;
      if (seen.has(key) || !stands(a * STEP, b * STEP)) continue;
      seen.add(key);
      queue.push([a, b]);
    }
  }
  return [...seen].map((key) => key.split(",").map((v) => v * STEP));
}

for (const [name, areas] of Object.entries(worlds)) {
  const world = createWorld(areas);
  test(`${name}：すべてのエリアへ歩いて行け、囲いの外へは出られない`, () => {
    const spots = reachable(world);
    for (const { center, name: area } of world.areas) {
      const inside = spots.filter(([x, z]) => Math.max(Math.abs(x - center.x), Math.abs(z - center.z)) < 20);
      assert.ok(inside.length > 1500, `${area} ${inside.length}`);
    }
    for (const { id, from } of world.landings) {
      assert.ok(spots.some(([x, z]) => Math.hypot(x - from.x, z - from.z) < 1.5), `${id}の船着き場`);
    }
    // 船着き場への口のように、エリアがわざと空けた所は、囲いの切れ目に数えない
    const opened = (x, z) => world.areas.some(({ center, local }) =>
      (local.openings ?? []).some((o) => Math.hypot(center.x + o.x - x, center.z + o.z - z) < o.r));
    for (const [x, z] of spots) {
      // 囲いの外は四角のかどと、縁の細いすき間。橋の上は欄干まで、船着き場は桟橋の手前まで歩ける
      const outside = world.areas.every(({ center, half, passages }) => {
        const [dx, dz] = [Math.abs(x - center.x), Math.abs(z - center.z)];
        const beyond = (dx ** 4 + dz ** 4) ** 0.25 > half - 1.5;
        return beyond && !(world.river && (nearBridge({ x, z }) || world.landings.some(({ from }) => Math.hypot(from.x - x, from.z - z) < 5))) && passages.every((line) => line.every((p) => Math.hypot(p.x - x, p.z - z) > 6));
      });
      assert.ok(!outside || opened(x, z), `(${x}, ${z})`);
    }
  });

  test(`${name}：通路の真ん中を、車が何にも触れずに通れる`, () => {
    const obstacles = world.areas.flatMap((area) => area.obstacles);
    for (const p of world.areas[0].passages.flat()) {
      const q = resolvePosition(p, obstacles, world.bounds, CAR_RADIUS);
      assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 1e-9, `(${p.x}, ${p.z})`);
    }
  });
}

test("エリアを足しても、草原の名所、道、依頼の場所は動かない", () => {
  const [alone] = createWorld([hub]).areas;
  const [joined] = createWorld([hub, template]).areas;
  for (const key of ["nodes", "roads", "landmarks", "missions", "parking", "shop", "circuits"]) assert.deepEqual(joined[key], alone[key]);
  assert.ok(joined.plants.length < alone.plants.length, "出口の茂みが空く");
});

test("通路に入ると両端のエリアが動き、奥にいる間は片方だけが動く", () => {
  const world = createWorld([hub, template]);
  const { x, z } = SIDES[template.side];
  const near = (along) => world.near({ x: x * along, z: z * along }).map(({ id }) => id);
  assert.deepEqual(near(0), ["meadow"]);
  const pitch = pitchBetween(hub, template);
  assert.deepEqual(near(hub.half + PASSAGE_LENGTH / 2), ["meadow", template.id]);
  assert.deepEqual(near(pitch), [template.id]);
});

test("地図は、エリアの中では動かず、通路でなめらかに次のエリアへ移る", () => {
  const { areas } = createWorld([hub, template]);
  const { x, z } = SIDES[template.side];
  const pitch = pitchBetween(hub, template);
  const at = (along) => mapWindow({ x: x * along, z: z * along }, areas);
  const centered = (along, half) => ({ x: x * along + 0, z: z * along + 0, half });
  const [near, far] = areas.map(({ half }) => half);
  const same = (actual, expected) => {
    for (const key of ["x", "z", "half"]) assert.ok(Math.abs(actual[key] - expected[key]) < 1e-9, `${key} ${actual[key]}`);
  };
  same(at(near - 1), centered(0, near));
  same(at(pitch - far + 1), centered(pitch, far));
  same(at(near + PASSAGE_LENGTH / 2), centered(pitch / 2, (near + far) / 2));
});

const errands = (areas) => createWorld(areas).areas.filter(({ errand }) => errand)
  .map((area) => ({ area, mission: area.missions.at(-1) }));

test("エリアをまたぐ配達は、よそのエリアの、車でふさがれずに行ける場所へ届ける", () => {
  const world = createWorld(registered);
  const obstacles = world.areas.flatMap((area) => area.obstacles);
  assert.ok(errands(registered).length);
  for (const { area, mission } of errands(registered)) {
    const [target] = mission.stages[0].targets;
    assert.notEqual(world.areaAt(target).id, area.id, mission.title);
    assert.equal(world.areaAt(mission.start).id, area.id, mission.title);
    for (const p of [mission.start, target]) {
      const free = resolvePosition(p, obstacles, world.bounds, CAR_RADIUS);
      assert.ok(Math.hypot(free.x - p.x, free.z - p.z) < 1e-9, `${mission.title} ${JSON.stringify(p)}`);
    }
  }
});

test("届け先のエリアを外しても、配達は草原へ届けられる", () => {
  for (const { errand, id } of registered.filter((area) => area.errand && area.errand.to !== hub.id)) {
    const world = createWorld(registered.filter((area) => area.id !== errand.to));
    const place = world.areas.find((area) => area.id === id);
    const [stage] = place.missions.at(-1).stages;
    assert.equal(world.areaAt(stage.targets[0]).id, hub.id);
    assert.ok(stage.text.includes(hub.name), stage.text);
  }
});
