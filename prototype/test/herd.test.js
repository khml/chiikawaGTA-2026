import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { fadeOccluders } from "../src/camera.js";
import { coarseOf } from "../src/coarse.js";
import { Destruction } from "../src/destruction.ts";
import { oneOfEachShader } from "../src/drawing.js";
import { createGathering, Herd, INKED_METERS, SHADOW_LAYER } from "../src/herd.js";
import { createLooseLooks } from "../src/props/loose.js";
import { PlantBreak } from "../src/props/plant-break.js";
import { plantAll } from "../src/props/plants.js";
import { createPainter } from "../src/props/weather.js";

const TREES = [[-2, -10], [2, -10], [0, 20]].map(([x, z], i) => ({ id: `tree-${i}`, kind: "tree", x, z, r: 1, turn: i }));

/** 原点の後ろから -z を見ていて、木が2本映り、1本は後ろにある町。 */
function grove(plants = TREES) {
  const scene = new THREE.Scene();
  const detail = new THREE.Group();
  scene.add(detail);
  const trees = plantAll(plants, detail);
  scene.updateMatrixWorld(true);
  const herd = new Herd(trees);
  scene.add(herd.object);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.position.set(0, 10, 0.1);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 40 });
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun, sun.target);
  const gather = createGathering(camera, sun);
  const look = () => gather([{ herd }]);
  look();
  /** まとめて描く物の位置と形。 */
  const drawn = (pick) => herd.object.children.filter((mesh) => mesh.visible && pick(mesh)).flatMap((/** @type {any} */ mesh) =>
    Array.from({ length: mesh.count }, (_, i) => {
      const matrix = new THREE.Matrix4();
      mesh.getMatrixAt(i, matrix);
      return { matrix, geometry: mesh.geometry, at: new THREE.Vector3().setFromMatrixPosition(matrix), scale: matrix.getMaxScaleOnAxis() };
    }));
  const ink = (mesh) => mesh.material.side === THREE.BackSide;
  const shadow = (mesh) => mesh.castShadow;
  return {
    scene, detail, trees, herd, camera, sun, look,
    fills: () => drawn((mesh) => !ink(mesh) && !shadow(mesh)), lines: () => drawn(ink), shadows: () => drawn(shadow),
  };
}
const placesOf = (found) => found.map(({ at }) => `${Math.round(at.x)},${Math.round(at.z)}`).sort();

test("画面に入る物だけを塗りと線で描き、画面の外でも影の範囲にある物は影だけを描く", () => {
  const { fills, lines, shadows } = grove();
  assert.deepEqual(placesOf(fills()), ["-2,-10", "2,-10"]);
  assert.deepEqual(placesOf(lines()), ["-2,-10", "2,-10"]);
  assert.deepEqual(placesOf(shadows()), ["-2,-10", "0,20", "2,-10"]);
});

test("遠く離れた木は、線を省いて塗りだけで描き、近づくと線が戻る", () => {
  const { camera, fills, lines, look } = grove([{ ...TREES[0], x: 0 }]);
  camera.far = INKED_METERS * 2;
  camera.updateProjectionMatrix();
  camera.position.z = INKED_METERS;
  look();
  assert.equal(fills().length, 1);
  assert.equal(lines().length, 0);
  camera.position.z = INKED_METERS - 20;
  look();
  assert.equal(lines().length, 1);
});

test("元の物と、影だけの物は、カメラに映らない", () => {
  const { trees, camera, herd, sun } = grove();
  for (const tree of trees) for (const o of [tree, ...tree.children]) assert.equal(o.layers.test(camera.layers), false);
  sun.shadow.camera.layers.enable(SHADOW_LAYER);
  for (const mesh of herd.object.children) {
    assert.equal(mesh.layers.test(camera.layers), !mesh.castShadow);
    if (mesh.castShadow) assert.ok(mesh.layers.test(sun.shadow.camera.layers));
  }
});

test("影を描かない画質では、影の分を集めない", () => {
  const { sun, look, shadows, fills } = grove();
  sun.castShadow = false;
  look();
  assert.equal(shadows().length, 0);
  assert.equal(fills().length, 2);
});

test("壊れた物は、倒れる動きのとおりに描かれ、消えると描かれず、元の場所で育つ", () => {
  const { detail, trees, look, fills, shadows } = grove();
  const destruction = new Destruction();
  const broken = new PlantBreak(destruction, [detail], { emit() {} });
  const whole = fills().map(({ matrix }) => matrix.elements.join());
  broken.broke({ id: "tree-0", kind: "tree", target: { x: -2, z: -10 }, direction: { x: 1, z: 0 } });
  broken.update(0.4);
  look();
  assert.equal(fills().length, 2);
  assert.notDeepEqual(fills().map(({ matrix }) => matrix.elements.join()), whole);

  while (trees[0].visible) broken.update(0.1);
  look();
  assert.deepEqual(placesOf(fills()), ["2,-10"]);
  assert.deepEqual(placesOf(shadows()), ["0,20", "2,-10"]);

  broken.restored("tree-0");
  broken.update(0.1);
  look();
  const smallest = () => Math.min(...fills().map(({ scale }) => scale));
  assert.equal(fills().length, 2);
  const sprout = smallest();
  for (let i = 0; i < 200; i++) broken.update(0.1);
  look();
  assert.ok(sprout < smallest());
  assert.deepEqual(fills().map(({ matrix }) => matrix.elements.join()), whole);
});

test("視線をさえぎる物は、元の物が1つずつ透けて描かれ、どくと、まとめて描く形に戻る", () => {
  const { trees, camera, look, fills, lines } = grove();
  const view = { target: new THREE.Vector3(-2, 1.8, -12) };
  camera.position.set(-2, 1.8, -6);
  camera.lookAt(view.target);
  fadeOccluders(trees, camera, view, 0.1);
  look();
  assert.ok(trees[0].userData.opacity < 1 && trees[0].material.transparent);
  assert.equal(trees[0].layers.test(camera.layers), true);
  assert.ok(!placesOf(fills()).includes("-2,-10") && !placesOf(lines()).includes("-2,-10"));

  view.target.set(-2, 1.8, 8);
  for (let i = 0; i < 100; i++) fadeOccluders(trees, camera, view, 0.1);
  look();
  assert.equal(trees[0].layers.test(camera.layers), false);
  assert.ok(placesOf(fills()).includes("-2,-10"));
});

test("隠した物は描かず、線だけを消した物は塗りだけを描く", () => {
  const { trees, look, fills, lines } = grove();
  trees[0].visible = false;
  trees[1].children[0].visible = false;
  look();
  assert.deepEqual([placesOf(fills()), placesOf(lines())], [["2,-10"], []]);
  trees[0].visible = trees[1].children[0].visible = true;
  look();
  assert.deepEqual([fills().length, lines().length], [2, 2]);
});

test("粗い形へ差し替えた物は、粗い形で描かれる", () => {
  const { trees, look, fills } = grove();
  const fine = trees[0].geometry;
  trees[0].geometry = coarseOf(fine);
  look();
  const shapeAt = (x) => fills().find(({ at }) => Math.round(at.x) === x).geometry;
  assert.equal(shapeAt(-2), coarseOf(fine));
  assert.equal(shapeAt(2), trees[1].geometry);
});

test("季節の色は、まとめて描く形にも届く", () => {
  const { detail, trees, look, fills } = grove();
  trees[0].geometry = coarseOf(trees[0].geometry);
  look();
  const colors = () => fills().map(({ geometry }) => [...geometry.attributes.color.array.slice(-3)]);
  const before = colors();
  createPainter([detail])("autumn", 0);
  colors().forEach((color, i) => assert.notDeepEqual(color, before[i]));
});

test("何も動かなければ、位置を送り直さない", () => {
  const { herd, look, trees } = grove();
  const versions = () => herd.object.children.map((/** @type {any} */ { instanceMatrix }) => instanceMatrix.version);
  const before = versions();
  look();
  assert.deepEqual(versions(), before);
  trees[0].position.x += 1;
  look();
  assert.notDeepEqual(versions(), before);
});

test("起動のときの描く準備は、まとめて描く形の分を頼み、描かない元の物の分は頼まない", () => {
  const { scene, trees, camera } = grove();
  const asked = oneOfEachShader(scene, camera, new Set());
  assert.ok(asked.length > 0);
  assert.ok(asked.every((/** @type {any} */ o) => o.isInstancedMesh && !trees.includes(o)));
});

/** 木ごとに、同じ形の飾りを下げた林。 */
function hungGrove() {
  const found = grove();
  const shape = new THREE.OctahedronGeometry(0.1);
  const ornaments = found.trees.map((tree) => {
    const ornament = new THREE.Mesh(shape, new THREE.MeshBasicMaterial());
    tree.add(ornament);
    return ornament;
  });
  found.scene.updateMatrixWorld(true);
  found.herd.hang(ornaments);
  const batch = /** @type {THREE.InstancedMesh} */ (found.herd.object.children.at(-1));
  /** 描いた飾りの置き方。 */
  const hung = () => Array.from({ length: batch.visible ? batch.count : 0 }, (_, i) => {
    const matrix = new THREE.Matrix4();
    batch.getMatrixAt(i, matrix);
    return matrix.toArray();
  });
  found.look();
  return { ...found, ornaments, hung };
}
const stood = (mesh) => mesh.matrixWorld.toArray().map(Math.fround);

test("木に下げた飾りは、画面に映る木の分だけ、木と同じ場所と向きと大きさでまとめて描く", () => {
  const { trees, ornaments, hung, camera } = hungGrove();
  assert.deepEqual(hung(), [stood(trees[0]), stood(trees[1])]);
  for (const ornament of ornaments) assert.equal(ornament.layers.test(camera.layers), false);
});

test("隠した飾りと、壊れて消えた木の飾りは描かない", () => {
  const { trees, ornaments, hung, look } = hungGrove();
  trees[0].visible = false;
  look();
  assert.deepEqual(hung(), [stood(trees[1])]);
  for (const ornament of ornaments) ornament.visible = false;
  look();
  assert.deepEqual(hung(), []);
});

test("木が透ける間は、飾りも木ごとに描く", () => {
  const { trees, ornaments, hung, look, camera } = hungGrove();
  trees[0].userData.opacity = 0.5;
  look();
  assert.deepEqual(hung(), [stood(trees[1])]);
  assert.equal(ornaments[0].layers.test(camera.layers), true);
  assert.equal(ornaments[1].layers.test(camera.layers), false);
});

test("転がる物は、種類ごとに1回で、転がった先に、転がった傾きで描く", () => {
  const scene = new THREE.Scene();
  const look = createLooseLooks(scene);
  const things = ["crate", "crate", "barrel"].map((kind, i) => {
    const thing = look(kind);
    thing.position.set(i - 1, 0.3, -6);
    return thing;
  });
  const herd = new Herd(things);
  scene.add(herd.object);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  const gather = createGathering(camera, new THREE.DirectionalLight());
  things[0].position.set(2, 1, -7);
  things[0].quaternion.setFromEuler(new THREE.Euler(0.7, 0.2, 1.1));
  gather([{ herd }]);
  const fills = herd.batches.map(({ mesh }) => mesh).filter((mesh) => mesh.visible && mesh.material.side !== THREE.BackSide);
  assert.deepEqual(fills.map(({ count }) => count).sort(), [1, 2]);
  const crate = new THREE.Matrix4();
  fills.find(({ count }) => count === 2).getMatrixAt(0, crate);
  things[0].updateMatrixWorld();
  things[0].matrixWorld.elements.forEach((v, i) => assert.ok(Math.abs(v - crate.elements[i]) < 1e-6));

  things[2].visible = false;
  gather([{ herd }]);
  assert.equal(herd.batches.filter(({ mesh }) => mesh.visible && mesh.count === 1).length, 0);
});
