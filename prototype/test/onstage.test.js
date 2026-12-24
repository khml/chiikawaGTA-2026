import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { hideUnseen, skipHidden } from "../src/onstage.js";

/** 町に置いた車と、その車輪。 */
function parked() {
  const scene = new THREE.Scene();
  scene.matrixAutoUpdate = false;
  skipHidden(scene);
  const [car, wheel] = [new THREE.Group(), new THREE.Mesh()];
  wheel.position.set(1, 0, 0);
  scene.add(car.add(wheel));
  scene.updateMatrixWorld();
  return { scene, car, wheel };
}
const placeOf = (object) => new THREE.Vector3().setFromMatrixPosition(object.matrixWorld).toArray();

test("見えている物は、動いた先へ、中の部品ごと移る", () => {
  const { scene, car, wheel } = parked();
  car.position.x = 5;
  scene.updateMatrixWorld();
  assert.deepEqual([placeOf(car), placeOf(wheel)], [[5, 0, 0], [6, 0, 0]]);
});

test("隠れている間は、中の部品の位置を計算し直さない", () => {
  const { scene, car, wheel } = parked();
  car.visible = false;
  car.position.x = 5;
  scene.updateMatrixWorld();
  assert.deepEqual(placeOf(wheel), [1, 0, 0]);
});

test("隠れている間に動いた物は、見えるようになった最初のコマから、正しい場所にある", () => {
  const { scene, car, wheel } = parked();
  // 中の部品が自分では計算し直さない物でも、親と一緒に動く
  car.matrixAutoUpdate = wheel.matrixAutoUpdate = false;
  car.visible = false;
  car.position.x = 5;
  car.updateMatrix();
  scene.updateMatrixWorld();
  car.visible = true;
  scene.updateMatrixWorld();
  assert.deepEqual([placeOf(car), placeOf(wheel)], [[5, 0, 0], [6, 0, 0]]);
});

test("親ごと動いてから見えるようになった部品も、正しい場所にある", () => {
  const { scene, car, wheel } = parked();
  wheel.matrixAutoUpdate = wheel.visible = false;
  car.position.x = 5;
  scene.updateMatrixWorld();
  wheel.visible = true;
  scene.updateMatrixWorld();
  assert.deepEqual(placeOf(wheel), [6, 0, 0]);
});

test("骨で動く体は、自分の計算の仕方のまま、体の逆行列もそろう", () => {
  const { scene, car } = parked();
  const body = new THREE.SkinnedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
  car.add(body);
  car.position.x = 5;
  scene.updateMatrixWorld();
  assert.equal(body.bindMatrixInverse.elements[12], -5);
});

/** camera は原点から -z を見る。影は、原点のまわり10mに落ちる。 */
function views() {
  const frustumOf = (camera) => {
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  };
  return {
    view: frustumOf(new THREE.PerspectiveCamera(60, 1, 0.1, 100)),
    shade: frustumOf(new THREE.OrthographicCamera(-10, 10, 10, -10, -10, 10)),
  };
}
const at = (x, z) => Object.assign(new THREE.Group(), { name: `${x},${z}` }).translateX(x).translateZ(z);

test("画面にも影にも入らない物だけを隠す", () => {
  const { view, shade } = views();
  const [ahead, behind, far] = [at(0, -30), at(0, 6), at(0, 40)];
  assert.deepEqual(hideUnseen([ahead, behind, far], 2, view, shade), [far]);
  assert.deepEqual([ahead, behind, far].map(({ visible }) => visible), [true, true, false]);
});

test("影を描かないときは、後ろの物も隠す", () => {
  const { view } = views();
  const behind = at(0, 6);
  assert.deepEqual(hideUnseen([behind], 2, view, null), [behind]);
});

test("足もとが画面の外でも、部品が画面に届く物は隠さない", () => {
  const { view } = views();
  assert.deepEqual(hideUnseen([at(0, 6)], 8, view, null), []);
});

test("もともと隠れている物は、戻す物に含めない", () => {
  const { view } = views();
  const gone = at(0, 40);
  gone.visible = false;
  assert.deepEqual(hideUnseen([gone], 2, view, null), []);
});
