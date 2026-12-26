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

/** 裏で頼まれた物を、頼んだときの描く先と一緒に覚える描き手。now を進めながら、頼む物が尽きるまで続ける。 */
function behind() {
  const town = ordering();
  const orders = [];
  let target = null;
  const renderer = {
    render() {}, samples: 0, toneMapping: THREE.NoToneMapping, xr: {},
    getOutputBufferType: () => THREE.HalfFloatType, getOutputRenderTarget: () => null,
    getDrawingBufferSize: (size) => size.set(4, 4), getRenderTarget: () => target, setRenderTarget: (next) => { target = next; },
    getMRT: () => null, setMRT() {},
    compileAsync: async (object, camera) => {
      // three.js は、見えない物と、見えない素材の物を、頼まれても作らない
      const drawn = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return o.material.visible; };
      const only = [];
      object.traverse((o) => o.isMesh && !o.isQuadMesh && o.layers.test(camera.layers) && drawn(o) && only.push(o));
      if (only.length) orders.push({ material: only[0].material, alone: only.length === 1, glowing: Boolean(target), culled: only[0].frustumCulled });
    },
  };
  const drawing = createDrawing(renderer, town.scene, town.camera, new THREE.DirectionalLight());
  const run = async (start = 0) => {
    for (let now = start; now < start + 20; now += 0.05) {
      drawing.ahead(now);
      await new Promise(setImmediate);
    }
  };
  return { ...town, orders, drawing, run };
}

test("遊びの裏では、カメラの外の物も含めて、シェーダーの種類ごとに1つだけ頼む", async () => {
  const { orders, drawing, meshes, run } = behind();
  drawing.glow = false;
  meshes[4].material = new THREE.MeshLambertMaterial();
  await run();
  assert.deepEqual(orders.map(({ material }) => material.type).sort(), ["MeshBasicMaterial", "MeshBasicMaterial", "MeshBasicMaterial", "MeshLambertMaterial", "MeshToonMaterial"]);
  assert.ok(meshes[4].position.z > 0 && orders.every(({ culled }) => !culled));
  assert.ok(meshes.every((m) => m.frustumCulled));
});

test("にじみを付けない画質では、夜の描き方の分を頼まない", async () => {
  const { orders, drawing, run } = behind();
  drawing.glow = false;
  await run();
  assert.ok(orders.length > 0 && orders.every(({ glowing }) => !glowing));
});

test("にじみを付ける画質では、昼のうちに、夜の描き方の分も1つずつ頼み、物の見え方は変えない", async () => {
  const { orders, drawing, meshes, run } = behind();
  await run();
  const night = orders.filter(({ glowing }) => glowing);
  assert.equal(night.length, orders.length / 2);
  assert.ok(night.every(({ alone, culled }) => alone && !culled));
  assert.ok(meshes.every((m) => m.frustumCulled && m.layers.mask === 1));
});

test("頼んだ物が出来上がるまで、次を頼まない", () => {
  const { orders, drawing } = behind();
  drawing.glow = false;
  for (let now = 0; now < 5; now += 0.5) drawing.ahead(now);
  assert.equal(orders.length, 1);
});

test("いまは隠してある物の分も、隠したまま、昼と夜の両方を頼む", async () => {
  const { orders, scene, meshes, run } = behind();
  const winter = new THREE.Group();
  winter.visible = false;
  meshes[4].material = new THREE.MeshLambertMaterial();
  meshes[4].visible = false;
  scene.add(winter);
  winter.add(meshes[4]);
  await run();
  assert.deepEqual(orders.filter(({ material }) => material === meshes[4].material).map(({ glowing }) => glowing), [false, true]);
  assert.ok(!winter.visible && !meshes[4].visible);
});

test("昼の間は素材ごと見えない灯りの分も、見えないまま、昼と夜の両方を頼む", async () => {
  const { orders, meshes, run } = behind();
  meshes[4].material = new THREE.MeshLambertMaterial();
  meshes[4].material.visible = false;
  await run();
  assert.deepEqual(orders.filter(({ material }) => material === meshes[4].material).map(({ glowing }) => glowing), [false, true]);
  assert.equal(meshes[4].material.visible, false);
});

test("カメラの手前で透ける物は、透けないときと透けたときの両方を頼み、元の物が替わっても捨てられないよう、別の素材で頼む", async () => {
  const { orders, drawing, meshes, run } = behind();
  drawing.glow = false;
  meshes[4].material = new THREE.MeshLambertMaterial();
  meshes[4].userData.fades = true;
  await run();
  const own = orders.filter(({ material }) => material.type === "MeshLambertMaterial").map(({ material }) => material);
  assert.deepEqual(own.map(({ transparent }) => transparent), [false, true]);
  assert.ok(!own.includes(meshes[4].material) && !meshes[4].material.transparent);
});

test("カメラに近い物から頼む", async () => {
  const { orders, drawing, camera, meshes, run } = behind();
  drawing.glow = false;
  meshes.forEach((mesh, i) => { mesh.material = new THREE.MeshLambertMaterial({ side: [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide][i % 3] }); });
  meshes[7].position.copy(camera.position);
  meshes.forEach((mesh) => mesh.updateMatrixWorld());
  await run();
  assert.equal(orders[0].material, meshes[7].material);
});

test("形がまだ入っていない物は頼まず、入ったあとの見直しで頼む", async () => {
  const { orders, drawing, scene, run } = behind();
  drawing.glow = false;
  const later = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial());
  later.visible = false;
  scene.add(later);
  const asked = () => orders.some(({ material }) => material === later.material);
  await run();
  assert.ok(!asked());
  later.geometry = new THREE.BoxGeometry();
  await run(20);
  assert.ok(asked());
});
