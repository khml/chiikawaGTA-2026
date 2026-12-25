import assert from "node:assert/strict";
import { test } from "node:test";
import { insideMaze } from "../src/areas/field/maze.ts";
import { MAZE } from "../src/areas/field/wide-plan.ts";
import * as AREAS from "../src/areas/index.js";
import { Car } from "../src/car.js";
import { exitSpots } from "../src/exit.ts";
import { BODY_RADIUS, resolvePosition } from "../src/movement.ts";
import { carCircles, settleCar } from "../src/vehicle.ts";
import { createWorld } from "../src/world.ts";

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
  spots.forEach((spot, i) => assert.ok(walksOut(car, spot, others), `${label}: ${i}人目は閉じた所`));
  return spots;
}

/** spot から、物と停まっている車に体が重ならずに歩いて、車から6m離れられるか。 */
function walksOut(car, spot, others, fixed = walls) {
  const { x, z } = car.state;
  const solid = [...fixed.filter((o) => Math.hypot((o.x ?? o.minX) - x, (o.z ?? o.minZ) - z) < 20),
    ...carCircles(car.state), ...others];
  const free = (p) => {
    const q = resolvePosition(p, solid, world.bounds);
    return Math.hypot(q.x - p.x, q.z - p.z) < 0.03;
  };
  const seen = new Set();
  const queue = [spot];
  while (queue.length) {
    const p = queue.pop();
    if (Math.hypot(p.x - x, p.z - z) > 6) return true;
    for (const [dx, dz] of [[0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2], [0.14, 0.14], [-0.14, 0.14], [0.14, -0.14], [-0.14, -0.14]]) {
      const next = { x: p.x + dx, z: p.z + dz };
      const key = `${Math.round((next.x - spot.x) * 10)},${Math.round((next.z - spot.z) * 10)}`;
      if (seen.has(key) || !free(next)) continue;
      seen.add(key);
      queue.push(next);
    }
  }
  return false;
}

/** 近くに町の車と住人がいる。 */
const crowd = (car) => [
  ...carCircles({ ...car.local(2.2, 0), heading: car.state.heading }),
  { ...car.local(-1.6, 0.4), r: 0.36 }, { ...car.local(-1.5, -1), r: 0.36 }, { ...car.local(0, -2.2), r: 0.36 },
];

const inSea = (x, z) => world.areas.some(({ center, half, sea }) => sea
  // 岸の端の四角は縁がエリアの外へ少し出るので、横は広めに見る
  && Math.abs(x - center.x) <= half + 2 && Math.abs(z - center.z) <= half && z - center.z > sea.shoreAt(x - center.x));

const inMaze = (x, z) => {
  const { center } = world.areas.find((area) => area.id === "field");
  return insideMaze(MAZE, { x: x - center.x, z: z - center.z });
};

test("家や大きな建物の壁際で降りても、町の車や住人がいても、4人とも埋まらない", () => {
  // 茂みは囲いなので除き、家や建物と同じ大きさの物を選ぶ
  const houses = walls.filter((o) => o.kind !== "hedge" && !(o.r < 1.2)).filter((_, i) => i % 4 === 0);
  assert.ok(houses.length > 10);
  let parked = 0;
  houses.forEach((house, n) => {
    const box = "r" in house
      ? { minX: house.x - house.r, maxX: house.x + house.r, minZ: house.z - house.r, maxZ: house.z + house.r }
      : house;
    const x = (box.minX + box.maxX) / 2;
    const z = (box.minZ + box.maxZ) / 2;
    for (const [px, pz] of [[box.minX - 0.9, z], [box.maxX + 0.9, z], [x, box.minZ - 0.9], [x, box.maxZ + 0.9]]) {
      for (const heading of [0, Math.PI / 2, Math.PI / 4]) {
        // 海の上と花の迷路の中には車で行けないので、そこに停めた姿は調べない
        if (inSea(px, pz) || inMaze(px, pz)) continue;
        const car = park(px, pz, heading);
        if (!car) continue;
        parked++;
        assertFree(car, [], `家${n} ${heading}`);
        assertFree(car, crowd(car), `家${n} ${heading} 混雑`);
      }
    }
  });
  assert.ok(parked > 50, `${parked}`);
});

test("桟橋の上で降りても、4人とも桟橋の上に立つ", () => {
  const beach = world.areas.find((area) => area.id === "beach");
  const { pier, center } = beach;
  const x = center.x + pier.x;
  // 砂浜の上の桟橋には柵がないので、柵が始まる所から先を海の上とみなす
  const sea = Math.min(...walls.filter((o) => Math.abs(Math.abs(o.x - x) - pier.half - 0.2) < 0.01).map((o) => o.z));
  for (let z = center.z + pier.from + 2; z <= center.z + pier.to - 1.5; z += 1) {
    for (const heading of [0, Math.PI, Math.PI / 8]) {
      const car = park(x, z, heading);
      assert.ok(car);
      for (const spot of assertFree(car, [], `桟橋 ${z} ${heading}`)) {
        assert.ok(Math.abs(spot.x - x) < pier.half + 0.2 || spot.z < sea, `${spot.x - x} ${spot.z - z}`);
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

const OPEN = [{ minX: -20, maxX: 20, minZ: -20, maxZ: 20 }];

test("車と壁と停めた車で閉じた所には降りない", () => {
  const car = new Car("#f7a8b8", 0, 0, 0);
  const wall = [{ minX: 2.2, maxX: 3, minZ: -2, maxZ: 2 }];
  const parked = [1.9, -1.9].flatMap((z) => [0.9, 1.5, 2.1].map((x) => ({ x, z, r: 0.45 })));
  const spots = exitSpots(car, 4, { walls: wall, others: parked, bounds: OPEN, space: SPACE });
  for (const spot of spots) assert.ok(walksOut(car, spot, parked, wall), `(${spot.x}, ${spot.z})`);
});

test("体より狭い隙間の先には降りない", () => {
  const car = new Car("#f7a8b8", 0, 0, 0);
  const posts = Array.from({ length: 29 }, (_, i) => ({ x: -1.2, z: -10.55 + i * 0.7, r: 0.1 }));
  const spots = exitSpots(car, 4, { walls: posts, others: [], bounds: OPEN, space: SPACE });
  for (const spot of spots) assert.ok(spot.x > -1.2, `(${spot.x}, ${spot.z})`);
});
