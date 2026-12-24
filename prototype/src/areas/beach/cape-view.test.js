import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";

/** 看板の絵を描ける物の代わり。 */
class Element {
  getContext = () => new Proxy({}, { get: () => () => {}, set: () => true });
}
globalThis.document = /** @type {any} */ ({ createElement: () => new Element() });

const { shoreAt } = await import("./area.ts");
const { POOLS } = await import("./cape.ts");
const { buildCape, buildSnackBar, poolCreatures, snackModel, tideModel } = await import("./cape-view.js");
const { SNACKS } = await import("./snack-bar.ts");
const { TIDE_CREATURES } = await import("./tidepool.ts");

function meshes(object) {
  let count = 0;
  object.traverse((o) => (count += /** @type {any} */ (o).isMesh ? 1 : 0));
  return count;
}

test("岬と海の家の動かない物は、合わせて12個以下の形で描く", () => {
  const scene = new THREE.Group();
  buildCape(shoreAt, scene);
  buildSnackBar(scene);
  assert.ok(meshes(scene) <= 12, `${meshes(scene)}`);
});

test("生き物は、何種類いても、1つの池につき塗りと線の2回で描く", () => {
  for (const pool of POOLS) assert.equal(meshes(poolCreatures(pool)), 2);
});

test("すべての生き物と食べ物に、見せる形がある", () => {
  for (const { id } of TIDE_CREATURES) assert.equal(meshes(tideModel(id)), 2, id);
  for (const id of Object.keys(SNACKS)) assert.equal(meshes(snackModel(id)), 2, id);
});
