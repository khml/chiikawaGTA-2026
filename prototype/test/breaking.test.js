import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { beach } from "../src/areas/beach/area.js";
import { forest } from "../src/areas/forest/area.js";
import { meadow } from "../src/areas/meadow/area.js";
import { fadeOccluders } from "../src/camera.js";
import { DebrisPool } from "../src/debris.js";
import { Destruction } from "../src/destruction.js";
import { PlantBreak } from "../src/props/plant-break.js";
import { Debris, DEBRIS_LIMITS } from "../src/props/debris.js";
import { plantAll } from "../src/props/plants.js";
import { createWorld } from "../src/world.js";

const DIRECTIONS = [{ x: 1, z: 0 }, { x: 0, z: -1 }, { x: -0.6, z: 0.8 }];

/** 草原の植物を実際の形で植え、壊れ方の受け持ちまでつないだ世界。 */
function town() {
  const world = createWorld([meadow]);
  const [place] = world.areas;
  const scene = new THREE.Scene();
  const root = new THREE.Group();
  scene.add(root);
  plantAll(place.local.plants, root);
  const destruction = new Destruction();
  const debris = new Debris(scene);
  const breaking = new PlantBreak(destruction, [root], debris);
  const run = (seconds) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      breaking.update(1 / 60);
      debris.update(1 / 60);
    }
  };
  const crash = (target, direction = DIRECTIONS[0], speed = 8) => destruction.apply(
    [{ target, speed, direction, point: { x: target.x, z: target.z }, broke: true }], place.obstacles);
  return { place, root, destruction, debris, run, crash, of: (kind) => place.obstacles.filter((o) => o.kind === kind) };
}

const meshOf = (root, target) => root.userData.plants.get(target.id).mesh;
const lookOf = (mesh) => ({
  visible: mesh.visible, position: mesh.position.toArray(), quaternion: mesh.quaternion.toArray(), scale: mesh.scale.toArray(),
});
const topOf = (mesh) => new THREE.Vector3(0, 1, 0).applyQuaternion(mesh.quaternion);
const restore = ({ destruction }) => destruction.update(61, { x: 500, z: 500 }, []);

test("倒れた木は、ぶつかった向きへ倒れる", () => {
  for (const direction of DIRECTIONS) {
    const { root, run, crash, of } = town();
    const [tree] = of("tree");
    crash(tree, direction);
    run(1);
    const top = topOf(meshOf(root, tree));
    assert.ok(top.y < 0.3, `起きたまま ${top.y}`);
    const flat = Math.hypot(top.x, top.z);
    assert.ok((top.x * direction.x + top.z * direction.z) / flat > 0.999, `向き ${top.x} ${top.z}`);
  }
});

test("倒れた木は少しして消え、根元に切り株が残る", () => {
  const { root, run, crash, of } = town();
  const [tree] = of("tree");
  const mesh = meshOf(root, tree);
  const before = root.children.length;
  crash(tree);
  run(3);
  assert.equal(mesh.visible, false);
  const stumps = root.children.slice(before).filter((o) => o.visible);
  assert.equal(stumps.length, 1);
  assert.deepEqual([stumps[0].position.x, stumps[0].position.z], [mesh.position.x, mesh.position.z]);
});

test("茂みは低くつぶれてから消える", () => {
  const { root, run, crash, of } = town();
  const [bush] = of("bush");
  const mesh = meshOf(root, bush);
  const { y } = mesh.scale;
  crash(bush);
  run(0.5);
  assert.ok(mesh.visible && mesh.scale.y < y * 0.5 && mesh.scale.x > y);
  run(2);
  assert.equal(mesh.visible, false);
});

test("生え直すときは、小さい芽から育つ", () => {
  const all = town();
  const { root, run, crash, of } = all;
  const [bush] = of("bush");
  const mesh = meshOf(root, bush);
  const { x } = mesh.scale;
  crash(bush);
  run(3);
  restore(all);
  run(0.1);
  assert.ok(mesh.visible && mesh.scale.x < x * 0.6, `${mesh.scale.x} / ${x}`);
});

test("生え直したあとの見た目と当たり判定は、壊れる前と同じ", () => {
  const all = town();
  const { place, root, destruction, run, crash, of } = all;
  const targets = [of("tree")[0], of("bush")[0]];
  const looks = targets.map((o) => lookOf(meshOf(root, o)));
  const solid = destruction.standing(place.obstacles);
  const shown = () => root.children.filter((o) => o.visible).length;
  const count = shown();
  targets.forEach((o) => crash(o, DIRECTIONS[2]));
  run(3);
  assert.equal(destruction.standing(place.obstacles).length, solid.length - targets.length);
  restore(all);
  run(3);
  assert.deepEqual(targets.map((o) => lookOf(meshOf(root, o))), looks);
  assert.deepEqual(destruction.standing(place.obstacles), solid);
  assert.equal(shown(), count);
});

test("茂みを続けて10本以上壊しても、粒の数は上限を超えない", () => {
  const { debris, run, crash, of } = town();
  const bushes = of("bush").slice(0, 16);
  assert.ok(bushes.length >= 10);
  for (const bush of bushes) {
    crash(bush);
    run(1 / 30);
    assert.ok(debris.count("flake") <= DEBRIS_LIMITS.flake);
  }
  assert.equal(debris.count("flake"), DEBRIS_LIMITS.flake);
  run(10);
  assert.equal(debris.count("flake"), 0);
});

test("壊れない囲いの茂みは、当たると葉が少し舞うだけで残る", () => {
  const { place, root, destruction, debris, run, of } = town();
  const [hedge] = of("hedge");
  const look = lookOf(meshOf(root, hedge));
  destruction.apply([{ target: hedge, speed: 4, direction: DIRECTIONS[0], point: hedge, broke: false }], place.obstacles);
  run(0.1);
  assert.ok(debris.count("flake") > 0 && debris.count("flake") < 10);
  assert.deepEqual(lookOf(meshOf(root, hedge)), look);
});

test("粒が上限を超えるときは、古い粒から使い回す", () => {
  const pool = new DebrisPool(4);
  pool.emit({ x: 0, y: 1, z: 0 }, { count: 3, colors: ["old"] });
  pool.emit({ x: 0, y: 1, z: 0 }, { count: 3, colors: ["new"] });
  assert.deepEqual(pool.alive.map((p) => p.color).sort(), ["new", "new", "new", "old"]);
});

test("粒は地面より下へ落ちず、寿命が来ると消える", () => {
  const pool = new DebrisPool(8);
  pool.emit({ x: 0, y: 2, z: 0 }, { count: 8, colors: ["a"], life: 1.5 });
  for (let i = 0; i < 80; i++) {
    pool.step(1 / 60);
    for (const p of pool.alive) assert.ok(p.y >= 0);
  }
  for (let i = 0; i < 60; i++) pool.step(1 / 60);
  assert.equal(pool.alive.length, 0);
});

/** エリアの見た目は画面がないと作れないので、固有の植物は仮の形で植える。 */
function grove(area) {
  const world = createWorld([meadow, area]);
  const place = world.areas[1];
  const scene = new THREE.Scene();
  const root = new THREE.Group();
  scene.add(root);
  const shape = new THREE.BoxGeometry();
  plantAll(place.local.plants, root, {
    palm: { shapes: [shape], leaf: "#8cc870" },
    hibiscus: { shapes: [shape, shape], burst: ["#f0604d", "#ff9a5c"] },
    wood: { shapes: [shape], leaf: "#8fc073" },
    toadstool: { shapes: [shape], leaf: "#e8a07a", burst: ["#ee7565"] },
    mossrock: { shapes: [shape] },
  });
  const destruction = new Destruction();
  const debris = new Debris(scene);
  const breaking = new PlantBreak(destruction, [root], debris);
  const run = (seconds) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      breaking.update(1 / 60);
      debris.update(1 / 60);
    }
  };
  const crash = (target) => destruction.apply(
    [{ target, speed: 8, direction: DIRECTIONS[0], point: target, broke: true }], place.obstacles);
  return { root, destruction, debris, run, crash, of: (kind) => place.obstacles.filter((o) => o.kind === kind) };
}

for (const [area, kind, shape, name] of [
  [beach, "hibiscus", "flake", "ハイビスカス"], [forest, "toadstool", "cap", "きのこ"],
  [beach, "palm", "flake", "ヤシ"], [forest, "wood", "flake", "森の木"],
]) {
  test(`${name}は、ぶつかると散って本体が消え、生え直すと元の姿に戻る`, () => {
    const all = grove(area);
    const { root, debris, run, crash, of } = all;
    const [target] = of(kind);
    const mesh = meshOf(root, target);
    const look = lookOf(mesh);
    crash(target);
    run(0.1);
    assert.ok(debris.count(shape) > 0);
    run(3);
    assert.equal(mesh.visible, false);
    restore(all);
    run(3);
    assert.deepEqual(lookOf(mesh), look);
  });
}

test("きのこを続けて壊しても、飛ぶかさは12個を超えない", () => {
  const { debris, run, crash, of } = grove(forest);
  const toadstools = of("toadstool").slice(0, 6);
  assert.equal(toadstools.length, 6);
  for (const toadstool of toadstools) {
    crash(toadstool);
    run(1 / 30);
    assert.ok(debris.count("cap") <= 12);
  }
  assert.equal(debris.count("cap"), 12);
});

test("半透明のまま壊れて消えた植物は、不透明に戻る", () => {
  const plant = new THREE.Mesh(new THREE.SphereGeometry(1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.2 }));
  plant.geometry.computeBoundingSphere();
  plant.userData.opacity = 0.2;
  plant.visible = false;
  const camera = new THREE.PerspectiveCamera();
  fadeOccluders([plant], camera, { target: new THREE.Vector3(0, 0, -3) }, 0.1);
  assert.deepEqual([plant.userData.opacity, plant.material.opacity, plant.material.transparent], [1, 1, false]);
});

test("カメラは、壊れて見えない植物を透かす対象にしない", () => {
  const gone = new THREE.Mesh(new THREE.SphereGeometry(1), new THREE.MeshBasicMaterial());
  gone.geometry.computeBoundingSphere();
  gone.visible = false;
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 0, 3);
  fadeOccluders([gone], camera, { target: new THREE.Vector3(0, 0, -3) }, 0.1);
  assert.equal(gone.material.transparent, false);
});
