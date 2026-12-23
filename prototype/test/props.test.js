import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import * as AREAS from "../src/areas/index.js";
import { Destruction, PLANT_FRAGILITY } from "../src/destruction.ts";
import { PROP_STYLES } from "../src/breaking.ts";
import { breakable } from "../src/props/breakable.js";
import { Debris } from "../src/props/debris.js";
import { BURSTS, PropBreak } from "../src/props/prop-break.js";
import { carCircles, collideCar, TURBO_SPEED } from "../src/vehicle.ts";
import { createWorld } from "../src/world.js";

const world = createWorld(Object.values(AREAS));
const FAR = { x: 500, z: 500 };
const DIRECTION = { x: 1, z: 0 };

/** 小物の見た目は画面がないと作れないので、仮の形を置く。 */
function town(areaId) {
  const place = world.areas.find((area) => area.id === areaId);
  const detail = new THREE.Group();
  const scene = new THREE.Scene();
  scene.add(detail);
  const marks = place.obstacles.filter((o) => o.fragility);
  const things = new Map(marks.map((o) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry());
    const light = new THREE.Mesh();
    detail.add(mesh, light);
    breakable(detail, o.id.slice(areaId.length + 1), mesh, { lights: [light] });
    return [o.id, { mesh, light }];
  }));
  const destruction = new Destruction();
  const debris = new Debris(scene);
  const breaking = new PropBreak(destruction, [{ area: place, detail }], debris);
  const run = (seconds) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      breaking.update(1 / 60);
      debris.update(1 / 60);
    }
  };
  const crash = (target) => destruction.apply(
    [{ target, speed: 8, direction: DIRECTION, point: target, broke: true }], place.obstacles);
  return { place, marks, things, destruction, debris, run, crash };
}

const lookOf = ({ mesh, light }) =>
  [mesh.visible, light.visible, mesh.position.toArray(), mesh.quaternion.toArray(), mesh.scale.toArray()];

test("壊れる名所は、チケットの表の小物だけ", () => {
  const found = Object.fromEntries(world.areas.map(({ id, obstacles }) =>
    [id, [...new Set(obstacles.filter((o) => o.fragility).map((o) => o.kind))].sort()]));
  assert.deepEqual(found, {
    meadow: ["table"], beach: ["campfire", "castle", "parasol"], festival: ["cart"],
    field: ["cart", "desk", "flag", "pile", "signboard"], forest: [], mountain: [], village: [],
  });
});

test("壊れる名所は、1つずつ別の id を持つ", () => {
  const ids = world.areas.flatMap((area) => area.obstacles).filter((o) => o.fragility).map((o) => o.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.every((id) => !id.endsWith("undefined")), ids.join(" "));
});

test("壊れない名所は、最高速でぶつかってもそのまま残る", () => {
  const destruction = new Destruction();
  destruction.register([...Object.keys(PROP_STYLES), ...Object.keys(PLANT_FRAGILITY)], {});
  for (const { obstacles } of world.areas) {
    for (const solid of obstacles.filter((o) => !o.fragility && !o.kind)) {
      const [x, z] = "r" in solid ? [solid.x, solid.z - solid.r] : [(solid.minX + solid.maxX) / 2, solid.minZ];
      const car = { x, z: z - 1.35, heading: 0, speed: TURBO_SPEED, steer: 0 };
      const { hits } = collideCar(car, [solid], 1000, destruction.fragilityOf);
      assert.equal(hits.length, 1, JSON.stringify(solid));
      assert.equal(hits[0].broke, false, JSON.stringify(solid));
    }
  }
});

for (const areaId of ["meadow", "beach", "festival", "field"]) {
  test(`${areaId}の小物は、壊れると姿と灯りが消え、戻ると元のとおりになる`, () => {
    const all = town(areaId);
    const { place, marks, things, destruction, debris, run, crash } = all;
    for (const mark of marks) {
      const thing = things.get(mark.id);
      const look = lookOf(thing);
      crash(mark);
      run(0.1);
      assert.equal(thing.light.visible, false, mark.kind);
      assert.ok(debris.count("flake") + debris.count("chunk") > 0, mark.kind);
      run(3);
      assert.equal(thing.mesh.visible, false, mark.kind);
      destruction.update(61, FAR, []);
      run(3);
      assert.deepEqual(lookOf(thing), look, mark.kind);
    }
    assert.equal(destruction.standing(place.obstacles).length, place.obstacles.length);
  });
}

test("風船の束は空へ飛び、パラソルはぶつかった向きへ飛ばされる", () => {
  const beach = town("beach");
  const parasol = beach.marks.find((o) => o.kind === "parasol");
  const { mesh } = beach.things.get(parasol.id);
  const from = mesh.position.clone();
  beach.crash(parasol);
  beach.run(0.6);
  assert.ok(mesh.position.x > from.x + 1 && mesh.position.y > from.y + 1);

  const festival = town("festival");
  const bunch = new THREE.Mesh(new THREE.BoxGeometry());
  const detail = new THREE.Group();
  detail.add(bunch);
  const plant = festival.place.obstacles.find((o) => o.kind === "balloons");
  detail.userData.plants = new Map([[plant.id, { mesh: bunch, variant: 0 }]]);
  const destruction = new Destruction();
  const breaking = new PropBreak(destruction, [{ area: festival.place, detail }], festival.debris);
  destruction.apply([{ target: plant, speed: 3, direction: DIRECTION, point: plant, broke: true }], festival.place.obstacles);
  for (let i = 0; i < 60; i++) breaking.update(1 / 60);
  assert.ok(bunch.visible && bunch.position.y > 0.5, `${bunch.position.y}`);
});

test("花の桶は、壊れると消え、戻ると元のとおりになる", () => {
  const { place, debris } = town("festival");
  const tub = place.obstacles.find((o) => o.kind === "tub");
  const mesh = new THREE.Mesh(new THREE.BoxGeometry());
  const detail = new THREE.Group();
  detail.add(mesh);
  detail.userData.plants = new Map([[tub.id, { mesh, variant: 0 }]]);
  const destruction = new Destruction();
  const breaking = new PropBreak(destruction, [{ area: place, detail }], debris);
  const run = () => { for (let i = 0; i < 180; i++) breaking.update(1 / 60); };
  const look = () => [mesh.visible, mesh.position.toArray(), mesh.scale.toArray()];
  const before = look();

  destruction.apply([{ target: tub, speed: 3, direction: DIRECTION, point: tub, broke: true }], place.obstacles);
  run();
  assert.equal(mesh.visible, false);
  destruction.update(61, FAR, []);
  run();
  assert.deepEqual(look(), before);
});

test("壊れ方を持つ種類と、飛ぶ粒を持つ種類は同じ", () => {
  assert.deepEqual(Object.keys(BURSTS).sort(), Object.keys(PROP_STYLES).sort());
});

test("停めてある車は、置いた時点で小物に触れない", () => {
  for (const { id, obstacles, parking } of world.areas) {
    for (const circle of parking.flatMap(carCircles)) {
      for (const prop of obstacles.filter((o) => o.fragility || o.kind === "tub" || o.kind === "balloons")) {
        assert.ok(Math.hypot(circle.x - prop.x, circle.z - prop.z) - prop.r > 0.86, `${id} ${prop.id}`);
      }
    }
  }
});
