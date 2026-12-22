import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { Car } from "../src/car.js";
import { exitSpots } from "../src/exit.js";
import { BODY_RADIUS, resolvePosition } from "../src/movement.js";
import { carCircles, settleCar } from "../src/vehicle.js";
import { createWorld } from "../src/world.js";

const world = createWorld(Object.values(AREAS));
const walls = world.areas.flatMap((area) => area.obstacles);
const SPACE = 0.38;

/** 壁に押し出されたあとの場所に停めた車。物に挟まれて車が入れない所は null。 */
function park(x, z, heading) {
  const car = new Car("#f7a8b8", x, z, heading);
  settleCar(car.state, walls, world.bounds, () => {});
  const fits = carCircles(car.state).every((c) => {
    const p = resolvePosition(c, walls, world.bounds, c.r);
    return Math.hypot(p.x - c.x, p.z - c.z) < 0.05;
  });
  return fits ? car : null;
}

/** 4人が降りた場所が、体の半径込みで、物にも互いにも埋まらない。 */
function assertFree(car, others, label) {
  const spots = exitSpots(car, 4, { walls, others, bounds: world.bounds, space: SPACE });
  spots.forEach((spot, i) => {
    const around = [...walls, ...others, ...spots.slice(0, i).map((s) => ({ ...s, r: SPACE }))];
    const p = resolvePosition(spot, around, world.bounds);
    assert.ok(Math.hypot(p.x - spot.x, p.z - spot.z) < 0.02, `${label}: ${i}人目 (${spot.x.toFixed(2)}, ${spot.z.toFixed(2)})`);
  });
  return spots;
}

/** 近くに町の車と住人がいる。 */
const crowd = (car) => [
  ...carCircles({ ...car.local(2.2, 0), heading: car.state.heading }),
  { ...car.local(-1.6, 0.4), r: 0.36 }, { ...car.local(-1.5, -1), r: 0.36 }, { ...car.local(0, -2.2), r: 0.36 },
];

test("家や大きな建物の壁際で降りても、町の車や住人がいても、4人とも埋まらない", () => {
  // 茂みは囲いなので除き、家や建物と同じ大きさの物を選ぶ
  const houses = walls.filter((o) => o.kind !== "hedge" && !(o.r < 1.2));
  assert.ok(houses.length > 30);
  let parked = 0;
  houses.forEach((house, n) => {
    const box = "r" in house
      ? { minX: house.x - house.r, maxX: house.x + house.r, minZ: house.z - house.r, maxZ: house.z + house.r }
      : house;
    const x = (box.minX + box.maxX) / 2;
    const z = (box.minZ + box.maxZ) / 2;
    for (const [px, pz] of [[box.minX - 0.9, z], [box.maxX + 0.9, z], [x, box.minZ - 0.9], [x, box.maxZ + 0.9]]) {
      for (const heading of [0, Math.PI / 2, Math.PI / 4]) {
        const car = park(px, pz, heading);
        if (!car) continue;
        parked++;
        assertFree(car, [], `家${n} ${heading}`);
        assertFree(car, crowd(car), `家${n} ${heading} 混雑`);
      }
    }
  });
  assert.ok(parked > 200, `${parked}`);
});

test("桟橋の上で降りても、4人とも桟橋の上に立つ", () => {
  const beach = world.areas.find((area) => area.id === "beach");
  const { pier, center } = beach;
  const x = center.x + pier.x;
  for (let z = center.z + pier.from + 2; z <= center.z + pier.to - 1.5; z += 1) {
    for (const heading of [0, Math.PI, Math.PI / 8]) {
      const car = park(x, z, heading);
      assert.ok(car);
      for (const spot of assertFree(car, [], `桟橋 ${z} ${heading}`)) {
        assert.ok(Math.abs(spot.x - x) < pier.half + 0.2 || spot.z < center.z + pier.from, `${spot.x - x} ${spot.z - z}`);
      }
    }
  }
});

test("エリアをつなぐ通路で降りても、4人とも埋まらない", () => {
  for (const passage of world.bounds.slice(world.areas.length)) {
    const x = (passage.minX + passage.maxX) / 2;
    const z = (passage.minZ + passage.maxZ) / 2;
    for (const heading of [0, Math.PI / 2, Math.PI / 4]) {
      const car = park(x, z, heading);
      assertFree(car, crowd(car), `通路 (${x}, ${z}) ${heading}`);
    }
  }
});
