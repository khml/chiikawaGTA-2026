import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { Angling, BITE_SECONDS, fishingSpot, PULL_SECONDS, WAIT_SECONDS } from "../src/fishing.js";
import { createWorld } from "../src/world.js";

const { areas } = createWorld(Object.values(AREAS));
const meadow = areas.find(({ id }) => id === "meadow");
const beach = areas.find(({ id }) => id === "beach");
const [pond] = meadow.ponds;
const onBeach = (x, z) => ({ x: x + beach.center.x, z: z + beach.center.z });

test("池の岸のどこからでも竿を出せて、浮きは池の中に落ちる", () => {
  for (let a = 0; a < 6.3; a += 0.4) {
    const spot = fishingSpot({ x: pond.x + Math.cos(a) * (pond.rx + 0.5), z: pond.z + Math.sin(a) * (pond.rz + 0.5) }, areas);
    assert.equal(spot?.place, "pond", `${a}`);
    assert.ok(Math.hypot((spot.float.x - pond.x) / pond.rx, (spot.float.z - pond.z) / pond.rz) < 1);
  }
});

test("池や海から離れた所では、竿を出せない", () => {
  assert.equal(fishingSpot({ x: pond.x + pond.rx + 3, z: pond.z }, areas), null);
  assert.equal(fishingSpot(onBeach(0, 2), areas), null);
  assert.equal(fishingSpot(onBeach(0, beach.sea.shoreAt(0) + 3), areas), null);
  assert.equal(fishingSpot({ x: 0, z: 0 }, areas), null);
});

test("海辺の波打ち際と桟橋で竿を出せて、浮きは海に落ちる", () => {
  const { shoreAt, pier } = beach.sea;
  const shore = fishingSpot(onBeach(-8, shoreAt(-8) - 0.8), areas);
  assert.equal(shore.place, "sea");
  assert.ok(shore.float.z - beach.center.z > shoreAt(-8));
  const deck = fishingSpot(onBeach(pier.x + 1, pier.to - 4), areas);
  assert.equal(deck.place, "pier");
  assert.ok(Math.abs(deck.float.x - beach.center.x - pier.x) > pier.half);
});

const biting = () => {
  const angling = new Angling(() => 0);
  assert.equal(angling.update(WAIT_SECONDS[0]), "bite");
  return angling;
};

test("浮きが沈んでいる間に引くと、短い引き合いのあとに釣れる", () => {
  const angling = biting();
  assert.equal(angling.pull(), "hooked");
  assert.equal(angling.pull(), null);
  assert.equal(angling.update(PULL_SECONDS), "caught");
});

test("引くのが遅いと逃げられて、そのまま次の魚を待つ", () => {
  const angling = biting();
  assert.equal(angling.update(BITE_SECONDS), "escaped");
  assert.equal(angling.phase, "waiting");
});

test("沈む前に引くと待ち直しになり、連打では釣れない", () => {
  const angling = new Angling(() => 0);
  for (let i = 0; i < 100; i++) {
    assert.equal(angling.update(0.2), null);
    assert.equal(angling.pull(), "early");
  }
});
