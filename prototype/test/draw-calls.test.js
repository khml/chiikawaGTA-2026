// 町を組み立てて、カメラと影に映る物を、three.js の選び方（層、範囲、数）のとおりに数える。画面は使わない。
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";

/** 看板の絵を描ける物の代わり。 */
class Element {
  getContext = () => new Proxy({}, { get: (_, name) => (name === "measureText" ? () => ({ width: 10 }) : () => {}), set: () => true });
}
globalThis.document = /** @type {any} */ ({ createElement: () => new Element() });

const AREAS = await import("../src/areas/index.js");
const { AreaView } = await import("../src/area-view.js");
const { createGathering, SHADOW_LAYER } = await import("../src/herd.js");
const { setLamps } = await import("../src/props/night.js");
const { useGround } = await import("../src/terrain.ts");
const { VILLAGER_LOOKS, villagerLooks } = await import("../src/villagers.ts");
const { createWorld } = await import("../src/world.js");

const SCREENS = { 縦画面: 390 / 844, 横画面: 16 / 9 };
const DISTANCE = 5.8;
const PITCH = 0.3;
const DIRECTIONS = 8;
// 道の点は細かいので、おおよそこの数おきに調べる
const STRIDE = 8;
// カメラ（camera.js）の夜の光と同じ向き
const MOON = new THREE.Vector3(-4, 12, 8);

/** 住人の代わり。骨の名前と動きの名前だけを持つ。 */
function figure() {
  const scene = new THREE.Group();
  for (const name of ["Head", "Tail", "Body", "ArmL", "ArmR", "LegL", "LegR"]) scene.add(Object.assign(new THREE.Bone(), { name }));
  return { gltf: { scene, animations: ["Idle", "Walk", "Run"].map((name) => new THREE.AnimationClip(name, 1, [])) } };
}

const world = createWorld(Object.values(AREAS));
useGround(world.heightAt);
const scene = new THREE.Scene();
const looks = villagerLooks(world.areas);
const models = VILLAGER_LOOKS.map(figure);
const views = world.areas.map((area, i) => new AreaView(area, models, looks[i], scene));
for (const view of views) {
  view.finish();
  for (const car of view.cars) car.update(0);
}
scene.updateMatrixWorld(true);
setLamps(1);

const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 220);
const sun = new THREE.DirectionalLight();
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 40 });
sun.shadow.camera.layers.enable(SHADOW_LAYER);
sun.shadow.camera.updateProjectionMatrix();
const gather = createGathering(camera, sun);
const frustum = new THREE.Frustum();
const matrix = new THREE.Matrix4();

/** 物の種類。塗り、線、灯りは、下のどれにも入らない物。 */
const owners = new Map(views.flatMap(({ herd, far, cars }) => /** @type {[THREE.Object3D, string][]} */ ([[herd.object, "植物"], [far, "遠景"], ...cars.map(({ object }) => [object, "車"])])));

function kindOf(o) {
  for (let at = o; at; at = at.parent) if (owners.has(at)) return owners.get(at);
  if (o.material.userData.glow) return "灯り";
  return o.material.side === THREE.BackSide ? "線" : "塗り";
}

/** 立つ所と向きを決めて、夜に描く回数を、種類ごとに数える。 */
function countAt({ x, z }, yaw, aspect) {
  const near = world.near({ x, z });
  for (const view of views) view.awake = near.includes(view.area);
  const target = new THREE.Vector3(x, world.heightAt(x, z) + 0.75, z);
  camera.aspect = aspect;
  // 縦長の画面でも、左右40度は見える（camera.js）
  camera.fov = Math.max(50, THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(20)) / aspect)) * 2);
  camera.updateProjectionMatrix();
  camera.position.setFromSphericalCoords(DISTANCE, Math.PI / 2 - PITCH, yaw).add(target);
  camera.lookAt(target);
  sun.position.copy(target).add(MOON);
  sun.target.position.copy(target);
  gather(views.filter(({ awake }) => awake));

  const counts = { 植物: 0, 塗り: 0, 線: 0, 灯り: 0, 遠景: 0, 車: 0, 影: 0 };
  frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const shade = sun.shadow.getFrustum();
  scene.traverseVisible((/** @type {any} */ o) => {
    if (!(o.isMesh || o.isSprite) || !o.material.visible || o.count === 0) return;
    const seenBy = (eye, range) => o.layers.test(eye.layers) && (!o.frustumCulled || range.intersectsObject(o));
    const kind = kindOf(o);
    if (seenBy(camera, frustum)) counts[kind]++;
    if (o.castShadow && seenBy(sun.shadow.camera, shade)) counts[kind === "植物" || kind === "車" ? kind : "影"]++;
  });
  return counts;
}

const totalOf = (counts) => Object.values(counts).reduce((sum, n) => sum + n, 0);

/** area の道の上で、of がいちばん大きくなる所。 */
function heaviest(area, aspect, of) {
  let most = { count: -1, where: "" };
  for (const { points } of area.roads) {
    for (let i = 0; i < points.length; i += STRIDE) {
      for (let turn = 0; turn < DIRECTIONS; turn++) {
        const counts = countAt(points[i], (turn / DIRECTIONS) * Math.PI * 2, aspect);
        const count = of(counts);
        if (count > most.count) {
          most = { count, where: `(${points[i].x.toFixed(1)}, ${points[i].z.toFixed(1)}) 向き${turn}/${DIRECTIONS} ${JSON.stringify(counts)}` };
        }
      }
    }
  }
  return most;
}

test("縦画面の北西の夜に、植物を、影もふくめて30回以下で描く", () => {
  const counts = countAt({ x: -38, z: -46 }, (5 / 4) * Math.PI, SCREENS.縦画面);
  assert.ok(counts.植物 > 0 && counts.植物 <= 30, JSON.stringify(counts));
});

// いまの回数に1割ほど足した値。物を足して超えたら、上げる前に、まとめて描けないかを考える
const MOST_CALLS = {
  meadow: { 縦画面: 320, 横画面: 465 },
  beach: { 縦画面: 205, 横画面: 250 },
  festival: { 縦画面: 240, 横画面: 295 },
  field: { 縦画面: 180, 横画面: 250 },
  forest: { 縦画面: 210, 横画面: 255 },
  mountain: { 縦画面: 245, 横画面: 300 },
};

for (const area of world.areas) {
  test(`${area.name}の道のどこでも、夜の景色を描く回数が上限を超えない`, (t) => {
    for (const [screen, aspect] of Object.entries(SCREENS)) {
      const { count, where } = heaviest(area, aspect, totalOf);
      const most = MOST_CALLS[area.id][screen];
      t.diagnostic(`${screen} ${count}/${most}回 ${where}`);
      assert.ok(count <= most, `${screen} ${count}回（上限${most}回） ${where}`);
    }
  });
}
