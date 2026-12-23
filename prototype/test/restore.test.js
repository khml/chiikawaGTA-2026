import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { Destruction } from "../src/destruction.ts";
import { Villagers } from "../src/villagers.ts";
import { createWorld } from "../src/world.js";

const FAR = { x: 500, z: 500 };

test("持ち場の住人がそばにいても小物は戻り、通りかかる住人がいる間は待つ", () => {
  const meadow = createWorld(Object.values(AREAS)).areas.find((area) => area.id === "meadow");
  const table = meadow.obstacles.find((o) => o.kind === "table");
  const destruction = new Destruction();
  destruction.apply([{ target: table, speed: 8, direction: { x: 1, z: 0 }, point: table, broke: true }], meadow.obstacles);
  const villagers = new Villagers(meadow.circuits, 1);
  Object.assign(villagers.list[0], { x: table.x, z: table.z });

  destruction.update(61, FAR, villagers.passingCircles);
  assert.ok(destruction.isBroken(table.id));
  villagers.list[0].post = { face: 0 };
  destruction.update(1, FAR, villagers.passingCircles);
  assert.ok(!destruction.isBroken(table.id));
});
