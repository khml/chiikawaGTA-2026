import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { createDrawing, takeSome } from "../src/drawing.js";

function townOf(count) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  const meshes = Array.from({ length: count }, (_, i) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    mesh.position.set(0, 0, i % 2 ? -10 : 10);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  });
  scene.updateMatrixWorld(true);
  const drawing = createDrawing({ render() {} }, scene, camera, sun);
  drawing.glow = false;
  return { scene, camera, sun, meshes, drawing };
}

test("1コマに変えるのは、見えている物が4個までで、見えない物は数えない", () => {
  const { camera, meshes } = townOf(40);
  const rest = [...meshes];
  const taken = takeSome(rest, camera);
  assert.equal(taken.filter((m) => m.position.z < 0).length, 4);
  assert.equal(taken.length + rest.length, 40);
});

test("描き始める前に影を切ると、影の光そのものを切る", () => {
  const { drawing, sun } = townOf(2);
  drawing.shadows = false;
  assert.equal(sun.castShadow, false);
});

test("描き始めたあとに影を切ると、すぐに見えなくなり、影を受ける計算は数コマかけて外れる", () => {
  const { drawing, sun, meshes, scene } = townOf(40);
  drawing.draw(scene);
  drawing.shadows = false;
  assert.equal(sun.shadow.intensity, 0);
  assert.equal(sun.shadow.autoUpdate, false);
  drawing.draw(scene);
  assert.ok(meshes.some((m) => m.receiveShadow));
  for (let n = 0; n < 10; n++) drawing.draw(scene);
  assert.ok(meshes.every((m) => !m.receiveShadow));
});

test("影を付け直すと、影を受けていた物だけが元へ戻る", () => {
  const { drawing, sun, meshes, scene } = townOf(6);
  meshes[0].receiveShadow = false;
  drawing.draw(scene);
  drawing.shadows = false;
  drawing.draw(scene);
  drawing.draw(scene);
  drawing.shadows = true;
  assert.deepEqual(meshes.map((m) => m.receiveShadow), [false, true, true, true, true, true]);
  assert.equal(sun.shadow.intensity, 1);
  assert.equal(sun.shadow.autoUpdate, true);
});

test("影をやめたあとで町へ足す物は、影を受けず、影を付け直すと受ける", () => {
  const { drawing, scene } = townOf(2);
  const [early, late] = [0, 1].map(() => Object.assign(new THREE.Mesh(), { receiveShadow: true }));
  drawing.draw(scene);
  drawing.join(early);
  drawing.shadows = false;
  drawing.join(late);
  assert.deepEqual([early.receiveShadow, late.receiveShadow], [true, false]);
  drawing.shadows = true;
  assert.equal(late.receiveShadow, true);
});

/** 頼まれた物を覚える描き手と、見える物が3種類ある町。 */
function ordering() {
  const { scene, camera, sun, meshes } = townOf(20);
  meshes[1].material = new THREE.MeshBasicMaterial({ fog: false });
  meshes[3].receiveShadow = false;
  meshes[2].material = new THREE.MeshToonMaterial();
  const ordered = [];
  const renderer = { render() {}, compileAsync: async (...args) => void ordered.push(args) };
  return { scene, camera, meshes, ordered, drawing: createDrawing(renderer, scene, camera, sun) };
}

test("描き始める前に頼むシェーダーは、見える物の種類ごとに1つで、描くときと同じ町とカメラで作る", async () => {
  const { scene, camera, meshes, ordered, drawing } = ordering();
  await drawing.order();
  assert.deepEqual(new Set(ordered.map(([o]) => meshes.indexOf(o))), new Set([1, 3, 5]));
  assert.ok(ordered.every(([, by, town]) => by === camera && town === scene));
  meshes[7].material = new THREE.MeshLambertMaterial();
  await drawing.order();
  assert.deepEqual(ordered.slice(3).map(([o]) => meshes.indexOf(o)), [7]);
});

test("にじみを付けて描き始めるときは、使われないシェーダーを頼まない", async () => {
  const { ordered, drawing } = ordering();
  drawing.setNight(1);
  await drawing.order();
  assert.equal(ordered.length, 0);
  drawing.glow = false;
  await drawing.order();
  assert.equal(ordered.length, 3);
});
