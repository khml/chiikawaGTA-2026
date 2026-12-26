import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { Destruction, RESTORE_SECONDS } from "../src/destruction.ts";
import { resolvePosition } from "../src/movement.ts";
import { NearWalls } from "../src/near-walls.ts";
import { Surroundings } from "../src/town/surroundings.ts";
import { collideCar, driveCar, idOf } from "../src/vehicle.ts";
import { createWorld } from "../src/world.ts";

const world = createWorld(Object.values(AREAS));
const all = world.areas.flatMap((area) => area.obstacles);

/** 歩ける範囲の全体を、step メートルおきに。物の中や壁の際も含む。 */
function* everywhere(step) {
  for (const { minX, maxX, minZ, maxZ } of world.bounds) {
    for (let x = minX; x <= maxX; x += step) for (let z = minZ; z <= maxZ; z += step) yield { x, z };
  }
}

describe("近くの物だけを調べる当たりの計算", () => {
  it("町じゅうのどこでも、押し戻した位置が、すべての物を調べたときと一致する", () => {
    const walls = new NearWalls();
    const walker = {};
    let pushed = 0;
    for (const p of everywhere(0.7)) {
      const expected = resolvePosition(p, all, world.bounds);
      assert.deepEqual(resolvePosition(p, walls.around(walker, p, all), world.bounds), expected);
      if (expected.x !== p.x || expected.z !== p.z) pushed++;
    }
    assert.ok(pushed > 1000, `押し戻された所が${pushed}か所しかない`);
  });

  it("町じゅうのどこでも、車のぶつかり方と止まる位置が、すべての物を調べたときと一致する", () => {
    const walls = new NearWalls();
    const car = {};
    let hits = 0;
    let turn = 0;
    for (const p of everywhere(3.1)) {
      const before = { ...p, heading: (turn += 0.7), speed: 12, steer: 0 };
      const run = (list) => collideCar(driveCar(before, { forward: true }, 1 / 60), list, world.bounds);
      const expected = run(all);
      assert.deepEqual(run(walls.around(car, p, all)), expected);
      hits += expected.hits.length;
    }
    assert.ok(hits > 100, `ぶつかった所が${hits}か所しかない`);
  });

  it("選ぶ物は、町のすべての物の1割より少ない", () => {
    const walls = new NearWalls();
    const counts = [...everywhere(9)].map((p) => walls.around({}, p, all).length);
    assert.ok(counts.reduce((a, b) => a + b) / counts.length < all.length / 10);
  });
});

describe("壊れる物と、道をふさぐ物の一覧", () => {
  const target = all.find(({ kind }) => kind === "bush");
  const at = { x: target.x, z: target.z };

  function town() {
    const destruction = new Destruction();
    destruction.register(["bush"]);
    const views = world.areas.map((area) => ({ area }));
    const around = new Surroundings({ world, views, boards: [{}], characters: [], destruction, features: { solids: [] }, hud: { announce() {} } });
    around.visit(at);
    return { around, destruction, blocks: () => around.obstaclesNear(around, at).includes(target) };
  }
  const smash = (destruction) => destruction.apply([{ target, speed: 9, direction: { x: 1, z: 0 }, point: at, broke: true }], all);

  it("壊れた物は次の刻みから通れ、生え直した物は次の刻みからふさぐ", () => {
    const { destruction, blocks } = town();
    assert.equal(blocks(), true);
    smash(destruction);
    assert.equal(destruction.isBroken(idOf(target)), true);
    assert.equal(blocks(), false);
    destruction.update(RESTORE_SECONDS + 1, { x: 9999, z: 9999 }, []);
    assert.equal(blocks(), true);
  });

  it("別のエリアへ移ると、そのエリアの物がふさぐ", () => {
    const { around } = town();
    const { center } = world.areas.at(-1);
    around.visit(center);
    const near = around.obstaclesNear(around, center);
    assert.equal(near.includes(target), false);
    assert.ok(world.areas.at(-1).obstacles.some((o) => near.includes(o)));
  });
});
