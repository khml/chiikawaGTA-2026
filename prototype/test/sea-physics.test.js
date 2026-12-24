import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { beach } from "../src/areas/beach/area.ts";
import { meadow } from "../src/areas/meadow/area.js";
import { CarBody } from "../src/car-body.ts";
import { LOOSE_KINDS } from "../src/loose.ts";
import { loadPhysics, Physics } from "../src/physics.ts";
import { TICK_SECONDS } from "../src/ticks.ts";
import { CAR_RADIUS, TURBO_SPEED } from "../src/vehicle.ts";
import { createWorld } from "../src/world.js";

const world = createWorld([meadow, beach]);
const [, area] = world.areas;
const { shoreAt, pier } = beach.sea;
before(loadPhysics);

/** 浜と桟橋の上から、海へ向かう出発の位置と向き（0は沖、正は東寄り）。 */
const LAUNCHES = [
  ...[-22, -16, -10, -4, 2, 16, 22].flatMap((x) => [0, 0.6, -0.6].map((heading) => ({ x, z: 11.5, heading }))),
  ...[0, 0.15, -0.15].map((heading) => ({ x: pier.x, z: 18, heading })),
  ...[Math.PI / 2, -Math.PI / 2, 0.7, -0.7].map((heading) => ({ x: pier.x, z: 21, heading })),
];

function seaside() {
  const physics = new Physics(world.bounds);
  physics.setWalls(area.obstacles);
  return physics;
}

/** body を seconds 秒動かし、海に出た所があれば、その位置（エリアの中心から）を返す。margin は、波打ち際を越えてよい長さ。 */
function escaped(physics, body, seconds, margin, each = () => {}) {
  for (let i = 0; i < seconds / TICK_SECONDS; i++) {
    physics.step();
    each();
    const at = body.translation();
    const [x, z] = [at.x - area.center.x, at.z - area.center.z];
    const onPier = Math.abs(x - pier.x) < pier.half + 0.4;
    if (onPier ? z > pier.to : z > shoreAt(x) + margin) return { x, z };
  }
  return null;
}

const toward = (heading, speed) => ({ x: Math.sin(heading) * speed, y: 3, z: Math.cos(heading) * speed });

describe("海辺の物理", () => {
  for (const kind of Object.keys(LOOSE_KINDS)) {
    it(`${kind}は、車の最高速で海へ飛ばしても、浜からも桟橋からも海へ出ない`, () => {
      for (const { x, z, heading } of LAUNCHES) {
        const physics = seaside();
        const body = physics.addLoose(LOOSE_KINDS[kind], { x: area.center.x + x, y: 0.5, z: area.center.z + z });
        body.setLinvel(toward(heading, TURBO_SPEED), true);
        assert.equal(escaped(physics, body, 5, 0.5), null, `${x},${z},${heading}`);
      }
    });
  }

  it("横転した車は、最高速で海へ向かっても、浜からも桟橋からも海へ出ない", () => {
    for (const { x, z, heading } of LAUNCHES) {
      const physics = seaside();
      const car = new CarBody(physics, { x: area.center.x + x, z: area.center.z + z, heading });
      car.setTumbling(true);
      car.body.setLinvel(toward(heading, TURBO_SPEED), true);
      car.body.setAngvel({ x: 3, y: 0, z: 6 }, true);
      assert.equal(escaped(physics, car.body, 4, CAR_RADIUS, () => car.settle()), null, `${x},${z},${heading}`);
    }
  });
});
