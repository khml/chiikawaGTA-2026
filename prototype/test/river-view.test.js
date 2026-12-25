import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { create } from "../src/features/river.js";
import { nearestOnRiver, onRiver, RIVER } from "../src/river.ts";
import { createWorld } from "../src/world.ts";

/** 看板の絵を描ける物の代わり。 */
class Element {
  getContext = () => new Proxy({}, { get: (_, name) => (name === "measureText" ? () => ({ width: 10 }) : () => {}), set: () => true });
}
globalThis.document = /** @type {any} */ ({ createElement: () => new Element() });
const AREAS = await import("../src/areas/index.js");

function riverTown() {
  const world = createWorld(Object.values(AREAS));
  const leader = { position: new THREE.Vector3() };
  const scene = new THREE.Scene();
  const river = create({ world, scene, leader, features: new Map() });
  const visit = ({ x, z }) => {
    leader.position.set(x, 0, z);
    river.step(1 / 15);
    scene.updateMatrixWorld(true);
  };
  return { river, scene, visit, village: world.areas.find(({ id }) => id === "village") };
}

/** (x, z) の真下にある水面。 */
const waterAt = (surface, { x, z }) => new THREE.Raycaster(new THREE.Vector3(x, 5, z), new THREE.Vector3(0, -1, 0))
  .intersectObject(surface).length > 0;

test("川のどこにいても、水面と岸の砂を3回で描き、水面は山から海まで途切れない", () => {
  const { river, visit } = riverTown();
  for (let along = 0; along <= RIVER.length; along += 20) {
    visit(onRiver(along));
    assert.ok(river.surface.visible);
    assert.equal(river.surface.children.length, 3);
  }
  for (let along = 0.5; along < RIVER.length - 0.5; along += 0.5) {
    const at = onRiver(along);
    assert.ok(waterAt(river.surface, at), `${along}m（${at.x.toFixed(1)}, ${at.z.toFixed(1)}）`);
  }
});

test("里の水路の水は、川まで続く", () => {
  const { river, visit, village } = riverTown();
  visit(village.center);
  const [bank, shallow] = river.surface.children;
  const outlet = { x: village.center.x + village.half, z: village.center.z };
  const box = new THREE.Box3().setFromObject(shallow);
  // 川の水は、里の側へは張り出さない。水路の分だけ、里の囲いまで届く
  assert.ok(box.min.x < nearestOnRiver(outlet).x - nearestOnRiver(outlet).half - 5, String(box.min.x));
  assert.ok(new THREE.Box3().setFromObject(bank).min.x < box.min.x);
});

test("川から離れると、水面も岸も描かない", () => {
  const { river, visit } = riverTown();
  visit(onRiver(50));
  visit({ x: 170, z: 0 });
  assert.equal(river.surface.visible, false);
  assert.ok(river.pieces.every(({ group }) => !group?.visible));
});
