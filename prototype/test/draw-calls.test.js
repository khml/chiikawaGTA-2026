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
const { Car } = await import("../src/car.js");
const { FarCars } = await import("../src/car-far.js");
const { createGathering, SHADOW_LAYER } = await import("../src/herd.js");
const { createHeadlights, setLamps } = await import("../src/props/night.js");
const { useGround } = await import("../src/terrain.ts");
const { VILLAGER_LOOKS, villagerLooks } = await import("../src/villagers.ts");
const { createWorld } = await import("../src/world.ts");

const SCREENS = { 縦画面: 390 / 844, 横画面: 16 / 9 };
const DISTANCE = 5.8;
const PITCH = 0.3;
const DIRECTIONS = 8;
// 道の点は細かいので、おおよそこの数おきに調べる
const STRIDE = 16;
// カメラ（camera.js）の夜の光と同じ向き
const MOON = new THREE.Vector3(-4, 12, 8);

/** 住人の代わり。骨の名前と動きの名前と、ただの箱の体を持つ。 */
function figure() {
  const scene = new THREE.Group();
  const bones = ["Body", "Head", "Tail", "ArmL", "ArmR", "LegL", "LegR"].map((name) => Object.assign(new THREE.Bone(), { name }));
  scene.add(...bones);
  const shape = new THREE.BoxGeometry(0.8, 1.3, 0.8).translate(0, 0.65, 0);
  const { count } = shape.attributes.position;
  shape.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(new Uint16Array(count * 4), 4));
  shape.setAttribute("skinWeight", new THREE.Float32BufferAttribute(Float32Array.from({ length: count * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4));
  const body = new THREE.SkinnedMesh(shape, new THREE.MeshBasicMaterial());
  scene.add(body);
  body.bind(new THREE.Skeleton(bones));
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
  for (const mover of [...view.cars, ...view.people]) mover.update(0);
}
const parked = world.areas.flatMap(({ parking }) => parking).map(({ x, z, heading }) => {
  const car = new Car("#ff9fb5", x, z, heading);
  car.object.add(createHeadlights());
  scene.add(car.object);
  return car;
});
scene.updateMatrixWorld(true);

const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 220);
const sun = new THREE.DirectionalLight();
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 40 });
sun.shadow.camera.layers.enable(SHADOW_LAYER);
sun.shadow.camera.updateProjectionMatrix();
const gather = createGathering(camera, sun);
const farCars = new FarCars(() => {});
scene.add(farCars.glows);
// 灯りの素材は、作ったあとにともすまで見えない
setLamps(1);
const cars = [parked, ...views.map((view) => view.cars)];
const frustum = new THREE.Frustum();
const matrix = new THREE.Matrix4();

// 遠くの車の形は少しずつできるので、数える前にそろえる
camera.position.y = 1000;
const waiting = () => cars.flat().some(({ object }) => !object.children.some((o) => o.userData.far && o.visible));
while (!farCars.known.size || waiting()) farCars.look(camera, cars);
scene.updateMatrixWorld(true);

/** 物の種類。塗り、線、灯りは、下のどれにも入らない物。 */
const owners = new Map(/** @type {[THREE.Object3D, string][]} */ ([
  ...views.flatMap(({ herd, far }) => [[herd.object, "植物"], [far, "遠景"]]),
  ...[farCars.glows, ...cars.flat().map(({ object }) => object)].map((object) => [object, "車"]),
  ...views.flatMap(({ people }) => people).map(({ object }) => [object, "住人"]),
]));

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
  const awake = views.filter((view) => view.awake);
  for (const { nearby, clusters } of awake) {
    nearby.look(camera.position);
    clusters.look(Infinity);
  }
  gather(awake);
  farCars.look(camera, cars, Infinity);

  const counts = { 植物: 0, 塗り: 0, 線: 0, 灯り: 0, 遠景: 0, 車: 0, 住人: 0, 影: 0 };
  frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const shade = sun.shadow.getFrustum();
  scene.traverseVisible((/** @type {any} */ o) => {
    if (!(o.isMesh || o.isSprite) || !o.material.visible || o.count === 0) return;
    const seenBy = (eye, range) => o.layers.test(eye.layers) && (!o.frustumCulled || range.intersectsObject(o));
    const kind = kindOf(o);
    if (seenBy(camera, frustum)) counts[kind]++;
    if (o.castShadow && seenBy(sun.shadow.camera, shade)) counts[["植物", "車", "住人"].includes(kind) ? kind : "影"]++;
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

test("画面と影のどちらにも入らない住人は、1回も描かない", () => {
  const corner = { x: 2 - world.areas[0].half, z: 2 - world.areas[0].half };
  const [outward, inward] = [countAt(corner, Math.PI / 4, SCREENS.縦画面), countAt(corner, (5 / 4) * Math.PI, SCREENS.縦画面)];
  assert.equal(outward.住人, 0, JSON.stringify(outward));
  assert.ok(inward.住人 > 0, JSON.stringify(inward));
});

// いまの回数に1割ほど足した値。物を足して超えたら、上げる前に、まとめて描けないかを考える
const MOST_CALLS = {
  meadow: { 縦画面: 195, 横画面: 245 },
  // 遠くに里が見える分を足した。遠景を1つにまとめると、形の写しをもう1組メモリに持つことになる
  beach: { 縦画面: 145, 横画面: 165 },
  festival: { 縦画面: 180, 横画面: 210 },
  field: { 縦画面: 115, 横画面: 160 },
  forest: { 縦画面: 185, 横画面: 235 },
  mountain: { 縦画面: 130, 横画面: 170 },
  village: { 縦画面: 150, 横画面: 190 },
};

/** 遠い車の灯りと、まとめた形で描く車の地面の明かりを描く回数。 */
function glowsOf() {
  const lit = (o) => o.isMesh && o.visible && o.count !== 0 && o.material.visible && o.material.userData.glow && o.layers.test(camera.layers);
  const joined = farCars.pools.group.children.concat(farCars.bulbs.group.children).filter(lit).length;
  let apart = 0;
  for (const [{ object }, { way }] of farCars.known) object.traverse((o) => { if (lit(o) && (way === "遠い" || (way === "近い" && o.name === "pool"))) apart++; });
  return joined + apart;
}

for (const area of world.areas) {
  test(`${area.name}の道のどこでも、遠い車の灯りと、まとめた車の地面の明かりを、夜に2回以下で描く`, () => {
    for (const aspect of Object.values(SCREENS)) {
      const { count, where } = heaviest(area, aspect, glowsOf);
      assert.ok(count > 0 && count <= 2, `${count}回 ${where}`);
    }
  });

  test(`${area.name}の道のどこでも、夜の景色を描く回数が上限を超えない`, (t) => {
    for (const [screen, aspect] of Object.entries(SCREENS)) {
      const { count, where } = heaviest(area, aspect, totalOf);
      const most = MOST_CALLS[area.id][screen];
      t.diagnostic(`${screen} ${count}/${most}回 ${where}`);
      assert.ok(count <= most, `${screen} ${count}回（上限${most}回） ${where}`);
    }
  });
}
