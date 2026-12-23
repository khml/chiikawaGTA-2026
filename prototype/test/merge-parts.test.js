import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { evenColor, mergeParts } from "../src/style.js";

/** three.js の部品だけで、1つずつ写してまとめたもの。 */
function mergedByThree(recipes) {
  return mergeGeometries(recipes.map(({ geometry, color, matrix }) => {
    const part = geometry.index ? geometry.toNonIndexed() : new THREE.BufferGeometry().copy(geometry);
    part.deleteAttribute("uv");
    part.applyMatrix4(matrix);
    return part.setAttribute("color", evenColor(part.attributes.position.count, new THREE.Color(color)));
  }));
}

const posed = (position, rotation, scale) => new THREE.Matrix4().compose(
  new THREE.Vector3(...position), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)), new THREE.Vector3(...scale));

describe("部品を1つの形にまとめる", () => {
  const recipes = [
    { geometry: new THREE.SphereGeometry(0.7, 9, 6), color: "#ff8fab", matrix: posed([1, 2, 3], [0.3, 1.1, -0.4], [1, 0.5, 2]) },
    { geometry: new RoundedBoxGeometry(1, 2, 3, 2, 0.2), color: "#5b4636", matrix: posed([-4, 0, 1], [0, 0.7, 0], [1, 1, 1]) },
    { geometry: new THREE.CylinderGeometry(0.4, 0.6, 2, 7), color: "white", matrix: posed([0, -1, 0], [Math.PI / 2, 0, 0], [-1, 1, 1]) },
  ];

  it("場所、向き、色が、three.js の部品でまとめたものと1つも違わない", () => {
    const [mine, theirs] = [mergeParts(recipes), mergedByThree(recipes)];
    for (const name of ["position", "normal", "color"]) assert.deepEqual(mine.attributes[name].array, theirs.attributes[name].array, name);
    assert.deepEqual(Object.keys(mine.attributes).sort(), Object.keys(theirs.attributes).sort());
  });

  it("元の部品は変わらない", () => {
    const before = recipes.map(({ geometry }) => [...geometry.attributes.position.array]);
    mergeParts(recipes);
    recipes.forEach(({ geometry }, i) => assert.deepEqual([...geometry.attributes.position.array], before[i]));
  });

  it("画面の外かどうかを調べるための大きさを持つ", () => assert.ok(mergeParts(recipes).boundingSphere.radius > 1));
});
