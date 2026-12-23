import assert from "node:assert/strict";
import { before, it } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { CarBody } from "../src/car-body.ts";
import { loadPhysics, Physics } from "../src/physics.ts";
import { TICK_SECONDS } from "../src/ticks.ts";
import { CAR_RADIUS, TURBO_SPEED } from "../src/vehicle.ts";
import { createWorld } from "../src/world.js";

const world = createWorld(Object.values(AREAS));
const SPACING = 6;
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
