import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as THREE from "three";
import { skipStillObjects } from "../src/still.js";

const original = THREE.Object3D.prototype.updateMatrixWorld;

/** 親、子、孫と、骨を持つ同じ形の木。 */
function tree() {
  const nodes = [new THREE.Group(), new THREE.Mesh(), new THREE.Bone(), new THREE.Mesh(), new THREE.PerspectiveCamera()];
  nodes[0].add(nodes[1], nodes[4]);
  nodes[1].add(nodes[2]);
  nodes[2].add(nodes[3]);
  return nodes;
}

/** いつも同じ並びの、0以上1未満の数。 */
function numbers(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

const CHANGES = [
  (o, n) => o.position.set(n(), n(), n()),
  (o, n) => (o.rotation.y = n() * 6),
  (o, n) => o.quaternion.set(n(), n(), n(), n()).normalize(),
  (o, n) => o.scale.setScalar(0.5 + n()),
  (o, n) => o.matrixAutoUpdate && o.applyMatrix4(new THREE.Matrix4().makeTranslation(n(), n(), n())),
  (o, n) => (o.matrixAutoUpdate = false, o.matrix.makeTranslation(n(), n(), n()), o.matrixWorldNeedsUpdate = true),
  (o) => (o.matrixAutoUpdate = true),
  (o) => (o.visible = !o.visible),
];

describe("動いていない物の計算を省く", () => {
  it("動かし方と付け替えの組み合わせによらず、すべての物の位置が three.js の計算と一致する", () => {
    const [plain, skipping] = [tree(), tree()];
    const next = numbers(7);
    for (let frame = 0; frame < 3000; frame++) {
      const [which, change, seed] = [Math.floor(next() * 5), Math.floor(next() * (CHANGES.length + 1)), Math.ceil(next() * 1e6)];
      for (const nodes of [plain, skipping]) {
        if (change < CHANGES.length) CHANGES[change](nodes[which], numbers(seed));
        else if (which) {
          nodes[which === 3 ? 0 : 1 - (which % 2)].add(nodes[3]);
          // three.js は、自動で計算しない物どうしの付け替えだけは、知らせないと古い位置を残す
          nodes[3].matrixWorldNeedsUpdate = true;
        }
      }
      original.call(plain[0]);
      skipStillObjects();
      skipping[0].updateMatrixWorld();
      THREE.Object3D.prototype.updateMatrixWorld = original;
      plain.forEach((o, i) => assert.deepEqual(skipping[i].matrixWorld.elements, o.matrixWorld.elements, `${frame}コマ目の${i}番`));
    }
  });

  it("止まっている物は、計算し直さない", () => {
    const [root, child] = tree();
    skipStillObjects();
    root.updateMatrixWorld();
    let times = 0;
    child.updateMatrix = () => times++;
    root.updateMatrixWorld();
    assert.equal(times, 0);
    child.position.x = 1;
    root.updateMatrixWorld();
    assert.equal(times, 1);
    THREE.Object3D.prototype.updateMatrixWorld = original;
  });
});
