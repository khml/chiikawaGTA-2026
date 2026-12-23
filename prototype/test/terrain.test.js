import { MissionBoard } from "../src/missions.ts";
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { climbStep, groundAt, isHilly, useGround, WALK_CLIMB, worldHeight } from "../src/terrain.ts";
import { createWorld } from "../src/world.js";

afterEach(() => useGround(null));

describe("地面の高さの窓口", () => {
  const hill = { center: { x: 100, z: -50 }, half: 10, heightAt: (x, z) => x + z };

  it("高さを書いたエリアの中では、中心を原点にした高さになり、外は0", () => {
    useGround(worldHeight([{ center: { x: 0, z: 0 }, half: 30 }, hill]));
    assert.equal(groundAt(103, -48), 5);
    assert.equal(groundAt(0, 0), 0);
    assert.equal(groundAt(111, -50), 0);
  });

  it("高さは0より下にならない", () => {
    useGround(worldHeight([hill]));
    assert.equal(groundAt(92, -52), 0);
  });

  it("山より前からある5つのエリアは、どこも平ら", () => {
    const world = createWorld(Object.values(AREAS).filter((area) => area.id !== "mountain"));
    assert.equal(world.heightAt, null);
    useGround(world.heightAt);
    assert.equal(isHilly(), false);
    const to = { x: 1.01, z: 2 };
    assert.equal(climbStep({ x: 1, z: 2 }, to), to);
  });
});

describe("歩いて上れる傾き", () => {
  const slope = (grade) => useGround((x) => Math.max(0, x * grade));

  it("限度より緩い坂は上れる", () => {
    slope(WALK_CLIMB - 0.1);
    const to = { x: 5.02, z: 0 };
    assert.equal(climbStep({ x: 5, z: 0 }, to), to);
  });

  it("限度より急な坂は、正面からも斜めからも上れず、横へはずれる", () => {
    slope(WALK_CLIMB + 0.5);
    assert.deepEqual(climbStep({ x: 5, z: 0 }, { x: 5.02, z: 0 }), { x: 5, z: 0 });
    assert.deepEqual(climbStep({ x: 5, z: 0 }, { x: 5.02, z: 0.04 }), { x: 5, z: 0.04 });
  });

  it("どんなに急でも、下りられる", () => {
    slope(8);
    const to = { x: 4.98, z: 0 };
    assert.equal(climbStep({ x: 5, z: 0 }, to), to);
  });
});

describe("坂の上の目印", () => {
  const mission = {
    title: "ためし", start: { x: 20, z: 0 }, reward: 10,
    stages: [{ text: "光まで", short: "光まで", targets: [{ x: 0.5, z: 0 }] }],
  };
  const begin = () => {
    const board = new MissionBoard([mission]);
    // 開始の光は、外から入ったときに始まる
    board.update(0.1, { x: 10, z: 0, driving: false });
    board.update(0.1, { x: 20, z: 0, driving: false });
    return board;
  };

  it("崖の下からは、上の光を取れない", () => {
    useGround((x) => (x > 0 ? 3 : 0));
    const board = begin();
    board.update(0.1, { x: -0.5, z: 0, driving: false });
    assert.ok(board.active);
  });

  it("同じ高さに来れば、取れる", () => {
    useGround((x) => (x > 0 ? 3 : 0));
    const board = begin();
    assert.equal(board.update(0.1, { x: 1, z: 0, driving: false }).type, "completed");
  });
});
