import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { loadPhysics, Physics } from "../src/physics.ts";
import { TICK_SECONDS } from "../src/ticks.ts";
import { ChipPool, createWreckage, WRECKS } from "../src/wreckage.js";

const BOUNDS = [{ minX: -20, maxX: 20, minZ: -20, maxZ: 20 }];
before(loadPhysics);

/** 大きさ1の箱を、エリアの中の (2, 3) に立てて、+X へ走る車で壊す。 */
function smash(kind, { speed = 6, seconds = 3, walls = [], from = 0, shape = new THREE.BoxGeometry(0.8, 1.4, 0.8).translate(0, 0.7, 0) } = {}) {
  const physics = new Physics(BOUNDS);
  physics.setWalls(walls);
  const area = new THREE.Group();
  area.position.set(from, 0, 0);
  const mesh = new THREE.Mesh(shape);
  mesh.position.set(2, 0, 3);
  area.add(mesh);
  const tossed = createWreckage(physics)({ mesh }, { kind, speed, direction: { x: 1, z: 0 } });
  tossed.follow();
  const start = mesh.position.clone();
  for (let i = 0; i < seconds / TICK_SECONDS; i++) {
    physics.step();
    tossed.follow();
  }
  return { physics, mesh, tossed, start, bodies: () => physics.world.bodies.len() };
}
/** 竿の上に布が付いた、旗の形。 */
const FLAG = () => mergeGeometries([new THREE.BoxGeometry(0.08, 1.1, 0.08).translate(0, 0.55, 0), new THREE.BoxGeometry(0.46, 0.28, 0.05).translate(0.25, 0.94, 0)]);
const upOf = (mesh) => new THREE.Vector3(0, 1, 0).applyQuaternion(mesh.quaternion).y;

describe("車が壊した小物", () => {
  it("壊れた瞬間は、立っていた所にある", () => {
    const { start } = smash("table", { from: 5 });
    assert.ok(start.distanceTo(new THREE.Vector3(2, 0, 3)) < 1e-4, start.toArray().join());
  });

  for (const kind of Object.keys(WRECKS)) {
    it(`${kind}は、車の進む向きへ飛んで倒れ、地面の上で止まる`, () => {
      const { mesh } = smash(kind, { seconds: 6, ...(kind === "flag" && { shape: FLAG() }) });
      assert.ok(mesh.position.x > 2.5, `${mesh.position.x}`);
      const lowest = new THREE.Box3().setFromObject(mesh, true).min.y;
      assert.ok(lowest > -0.12 && lowest < 0.1, `${lowest}`);
    });
  }

  it("速く当たるほど、遠くへ飛ぶ", () => {
    assert.ok(smash("table", { speed: 8 }).mesh.position.x > smash("table", { speed: 3 }).mesh.position.x + 0.5);
  });

  it("壁を抜けない", () => {
    const { mesh } = smash("table", { speed: 9, walls: [{ minX: 4, maxX: 4.3, minZ: -5, maxZ: 9 }] });
    assert.ok(mesh.position.x < 4.6, `${mesh.position.x}`);
  });

  it("旗は、すぐ隣に岩があっても、立ったまま残らない", () => {
    for (const speed of [3, 5, 8]) {
      const { mesh } = smash("flag", { speed, shape: FLAG(), walls: [{ x: 4.45, z: 2.5, r: 2 }] });
      assert.ok(upOf(mesh) < Math.SQRT1_2, `${speed}: ${upOf(mesh)}`);
    }
  });

  it("元に戻るときは、物理の体が残らない", () => {
    const { tossed, bodies } = smash("table");
    assert.equal(bodies(), 1);
    tossed.release();
    assert.equal(bodies(), 0);
    tossed.release();
  });

  it("つぶれる物やはじける物は、受け持たない", () => {
    assert.equal(createWreckage(new Physics(BOUNDS))({ mesh: new THREE.Mesh() }, { kind: "castle" }), null);
  });
});

describe("かけら", () => {
  const scatter = (limit, count) => {
    const physics = new Physics(BOUNDS);
    const pool = new ChipPool(physics, limit);
    pool.emit({ x: 0, y: 1, z: 0 }, { colors: ["#fff"], count, size: 0.1 });
    const run = (seconds) => {
      for (let i = 0; i < seconds / TICK_SECONDS; i++) {
        physics.step();
        pool.step(TICK_SECONDS);
      }
    };
    return { physics, pool, run };
  };

  it("地面に落ちて、沈まずに止まる", () => {
    const { pool, run } = scatter(8, 6);
    run(2);
    assert.equal(pool.alive.length, 6);
    for (const p of pool.alive) assert.ok(p.y > 0 && p.y < 0.2, `${p.y}`);
  });

  it("上限を超えても、時間がたって消えても、物理の体が余らない", () => {
    const { physics, pool, run } = scatter(8, 6);
    pool.emit({ x: 1, y: 1, z: 0 }, { colors: ["#fff"], count: 20 });
    assert.equal(physics.world.bodies.len(), 8);
    run(5);
    assert.equal(pool.alive.length, 0);
    assert.equal(physics.world.bodies.len(), 0);
  });
});
