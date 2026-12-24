import assert from "node:assert/strict";
import { before, it } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { CarBody } from "../src/car-body.ts";
import { LOOSE_KINDS, LooseThings } from "../src/loose.ts";
import { loadPhysics, Physics } from "../src/physics.ts";
import { TICK_SECONDS } from "../src/ticks.ts";
import { CAR_RADIUS, TURBO_SPEED } from "../src/vehicle.ts";
import { createWorld } from "../src/world.js";

const world = createWorld(Object.values(AREAS));
const SPACING = 6;
// 1刻みにこれより動いたら、飛んだのではなく、別の場所へ移されている
const LEAP = 1;
before(loadPhysics);

const inside = ({ x, z }, margin) => world.bounds.some((b) =>
  x >= b.minX + margin && x <= b.maxX - margin && z >= b.minZ + margin && z <= b.maxZ - margin);

for (const area of world.areas) {
  it(`${area.id}の四方の端へ、横転した車が最高速で飛んでも、通ってよい所から出ない`, () => {
    const { center, half } = area;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const physics = new Physics(world.bounds);
      for (const { heightAt } of [area]) if (heightAt) physics.addTerrain(area);
      physics.setWalls(area.obstacles);
      const cars = [];
      for (let along = SPACING - half; along <= half - SPACING; along += SPACING) {
        const at = { x: center.x + dx * (half - 4) + dz * along, z: center.z + dz * (half - 4) + dx * along };
        const car = new CarBody(physics, { ...at, heading: 0 });
        car.setTumbling(true);
        car.body.setLinvel({ x: dx * TURBO_SPEED, y: 3, z: dz * TURBO_SPEED }, true);
        car.body.setAngvel({ x: 3, y: 0, z: 6 }, true);
        cars.push({ car, at });
      }
      for (let i = 0; i < 3 / TICK_SECONDS; i++) {
        physics.step();
        for (const { car, at } of cars) {
          car.settle();
          assert.ok(!car.tumbling || inside(car.body.translation(), CAR_RADIUS - 0.01), JSON.stringify([at, car.body.translation()]));
        }
      }
    }
  });
}

// 小物は壁の上やすき間から外へ飛べるので、壁ではなく、囲いで跳ね返す決まりまで通して確かめる
for (const area of world.areas) {
  it(`${area.id}の四方の端へ、小物が最高速で飛んでも、外へ出ず、元の場所へ急に消えない`, () => {
    const { center, half } = area;
    const kinds = Object.keys(LOOSE_KINDS);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const physics = new Physics(world.bounds);
      if (area.heightAt) physics.addTerrain(area);
      physics.setWalls(area.obstacles);
      const places = kinds.map((kind, i) => {
        const along = SPACING - half + (i * (half - SPACING) * 2) / (kinds.length - 1);
        const x = center.x + dx * (half - 4) + dz * along, z = center.z + dz * (half - 4) + dx * along;
        return { kind, x, y: (area.heightAt?.(x - center.x, z - center.z) ?? 0) + 0.8, z, turn: 0 };
      });
      const things = new LooseThings(physics, places);
      for (const { body } of things.list) body.setLinvel({ x: dx * TURBO_SPEED, y: 3, z: dz * TURBO_SPEED }, true);
      for (let i = 0; i < 3 / TICK_SECONDS; i++) {
        const before = things.list.map(({ body }) => body.translation());
        physics.step();
        things.update(TICK_SECONDS, center);
        for (const [n, { kind, body }] of things.list.entries()) {
          const now = body.translation();
          assert.ok(Math.hypot(now.x - before[n].x, now.z - before[n].z) < LEAP, `${kind} ${dx},${dz} ${JSON.stringify([before[n], now])}`);
          assert.ok(physics.isInside(body.translation()), `${kind} ${dx},${dz} ${JSON.stringify(body.translation())}`);
        }
      }
    }
  });
}
