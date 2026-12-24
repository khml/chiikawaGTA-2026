import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { growGrass } from "../src/props/ground.js";
import { raise } from "../src/props/terrain.js";
import { createBurial } from "../src/props/weather.js";
import { keepStill, scatteredIn } from "../src/scattered.js";

const HEAVY = new THREE.IcosahedronGeometry(0.5, 1);
const TOWN = { x: 100, z: 0 };

/** 町の真ん中から4mおきに、東西と南北へ散らした物。輪郭線は塗りと同じ場所の並びを使う。 */
function hedges({ castShadow = false } = {}) {
  const ground = new THREE.Group();
  ground.position.set(TOWN.x, 0, TOWN.z);
  const detail = new THREE.Group();
  ground.add(detail);
  const fill = new THREE.InstancedMesh(HEAVY, new THREE.MeshBasicMaterial(), 200);
  fill.castShadow = castShadow;
  const places = Array.from({ length: 200 }, (_, i) => ({ x: (i % 20) * 4 - 38, z: Math.floor(i / 20) * 8 - 36 }));
  places.forEach(({ x, z }, i) => fill.setMatrixAt(i, new THREE.Matrix4().makeRotationY(i).setPosition(x, 0.5, z)));
  const line = new THREE.InstancedMesh(HEAVY, new THREE.MeshBasicMaterial(), 200);
  line.instanceMatrix = fill.instanceMatrix;
  detail.add(keepStill(fill), keepStill(line));
  return { detail, fill, line, places };
}

/** 町の座標の (x, y, z) から (tx, ty, tz) を見る人の視界。 */
function sight([x, y, z], [tx, ty, tz], far = 300) {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, far);
  camera.position.set(x + TOWN.x, y, z + TOWN.z);
  camera.lookAt(tx + TOWN.x, ty, tz + TOWN.z);
  camera.updateMatrixWorld();
  return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
}

const ALL = sight([0, 90, 0.1], [0, 0, 0]);
const NOTHING = sight([0, 5, 60], [0, 5, 90]);

const matricesOf = (mesh) => Array.from({ length: mesh.count }, (_, i) => {
  const matrix = new THREE.Matrix4();
  mesh.getMatrixAt(i, matrix);
  return matrix.elements.join();
}).sort();

test("向きを変えて戻っても、全体が映るときは、本数、場所、大きさ、向きが、散らしたときと同じ", () => {
  const { detail, fill, line } = hedges();
  const before = matricesOf(fill);
  const [scattered] = scatteredIn(detail);
  for (const view of [sight([0, 2, 0], [0, 2, -9]), NOTHING, sight([0, 2, 0], [9, 2, 0]), ALL]) scattered.gather(view, null);
  assert.deepEqual(matricesOf(fill), before);
  assert.deepEqual(matricesOf(line), before);
});

test("画面に少しでも映る物はすべて描き、映らない物は描かない", () => {
  const { detail, fill, line, places } = hedges();
  const [scattered] = scatteredIn(detail);
  const view = sight([0, 2, 0], [0, 2, -9]);
  scattered.gather(view, null);
  const seen = places.filter(({ x, z }) => view.intersectsSphere(new THREE.Sphere(new THREE.Vector3(x + TOWN.x, 0.5, z + TOWN.z), 0.5)));
  assert.ok(seen.length > 0 && seen.length < places.length / 2);
  const matrix = new THREE.Matrix4();
  const drawn = Array.from({ length: fill.count }, (_, i) => (fill.getMatrixAt(i, matrix), { x: matrix.elements[12], z: matrix.elements[14] }));
  assert.deepEqual(drawn, seen);
  assert.equal(line.count, fill.count);
});

test("画面の外でも、影の届く所にある物は残し、影を落とさない物は残さない", () => {
  for (const castShadow of [true, false]) {
    const { detail, fill } = hedges({ castShadow });
    scatteredIn(detail)[0].gather(NOTHING, ALL);
    assert.equal(fill.count, castShadow ? 200 : 0);
  }
});

test("何も映らない間は描く回数に数えず、映れば戻る", () => {
  const { detail, fill, line } = hedges();
  const [scattered] = scatteredIn(detail);
  scattered.gather(NOTHING, null);
  assert.deepEqual([fill.visible, line.visible], [false, false]);
  scattered.gather(ALL, null);
  assert.deepEqual([fill.visible, line.visible], [true, true]);
});

test("カメラが止まっている間は、場所を送り直さない", () => {
  const { detail, fill } = hedges();
  const [scattered] = scatteredIn(detail);
  const view = sight([0, 2, 0], [0, 2, -9]);
  scattered.gather(view, null);
  const sent = fill.instanceMatrix.version;
  scattered.gather(view, null);
  assert.equal(fill.instanceMatrix.version, sent);
});

test("三角形の少ない草は、選り分けない", () => {
  const detail = new THREE.Group();
  const grass = new THREE.InstancedMesh(new THREE.PlaneGeometry(), undefined, 900);
  detail.add(keepStill(grass));
  assert.equal(scatteredIn(detail).length, 0);
});

test("動かないと決めていない物は、三角形が多くても、並びを入れ替えない", () => {
  const { detail, fill, line } = hedges();
  for (const mesh of [fill, line]) mesh.userData = {};
  assert.equal(scatteredIn(detail).length, 0);
});

const MEADOW = { ponds: [], roadGap: () => 9 };

test("坂の上へ持ち上げた花も、画面の中にあれば描く", () => {
  const detail = new THREE.Group();
  growGrass(MEADOW, detail);
  raise(detail, () => 60);
  const flowers = detail.children.find(({ userData }) => userData.flowers);
  const all = flowers.count;
  // 坂の下は映らない向きで見る。持ち上げる前の場所で判定すると、1本も残らない
  scatteredIn(detail)[0].gather(sight([-TOWN.x, 61, 60], [-TOWN.x, 60, 0]), null);
  assert.equal(flowers.count, all);
});

test("雪が積もると花が埋もれ、向きを変えても戻らず、解けると元の本数に戻る", () => {
  const detail = new THREE.Group();
  growGrass(MEADOW, detail);
  const flowers = detail.children.find(({ userData }) => userData.flowers);
  const all = flowers.count;
  const [scattered] = scatteredIn(detail);
  const bury = createBurial([detail]);
  const above = sight([-TOWN.x, 90, 0.1], [-TOWN.x, 0, 0]);
  for (const cover of [0.5, 1, 0]) {
    bury(cover);
    scattered.gather(NOTHING, null);
    scattered.gather(above, null);
    assert.equal(flowers.count, Math.round(all * (1 - cover)));
  }
});
