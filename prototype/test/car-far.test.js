import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { Car, TrafficView } from "../src/car.js";
import { FarCars } from "../src/car-far.js";
import { CAR_TYPES, plainStyle } from "../src/car-types.ts";
import { CarDamage } from "../src/damage.ts";
import { DamageLook } from "../src/props/car-damage.js";
import { createHeadlights, setLamps } from "../src/props/night.js";

const PINK = "#ff9fb5";

/** 原点から dz だけ先に車がある、夜の道。 */
function road(car, dz) {
  setLamps(1);
  car.object.add(createHeadlights());
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 220);
  const farCars = new FarCars(() => {});
  const look = () => {
    farCars.look(camera, [[car]]);
    while (farCars.work) farCars.look(camera, [[car]]);
    farCars.look(camera, [[car]]);
  };
  const at = (z) => {
    car.object.position.set(0, 0, z);
    look();
    car.object.updateMatrixWorld(true);
  };
  at(dz);
  /** three.js が描く物。 */
  const drawn = () => {
    const found = [];
    car.object.traverseVisible((/** @type {any} */ o) => o.isMesh && o.material.visible && o.layers.test(camera.layers) && found.push(o));
    return found;
  };
  return { car, camera, at, drawn, look };
}
const parked = () => new Car(PINK, 0, 0, 0);
const passing = () => new TrafficView({ x: 0, z: 0, heading: 0, speed: 0, damage: new CarDamage() }, PINK);
const bodyOf = (meshes) => meshes.find(({ castShadow }) => castShadow).geometry;
const boxOf = (meshes) => meshes.filter(({ material }) => material.side !== THREE.BackSide && !material.transparent && !material.userData.glow)
  .reduce((box, mesh) => box.expandByObject(mesh, true), new THREE.Box3());
const styled = (style) => {
  const car = parked();
  car.setStyle({ ...plainStyle(), ...style });
  return car;
};

test("25mより遠い車は、停めた車も町の車も、灯りをふくめて4回以下で描き、影は1回で描く", () => {
  for (const make of [parked, passing]) {
    const { drawn } = road(make(), 30);
    assert.ok(drawn().length <= 4, String(drawn().length));
    assert.equal(drawn().filter(({ castShadow }) => castShadow).length, 1);
  }
});

test("どの種類と飾りの車も、遠くの形は、近くの形と同じ大きさで、同じ所にある", () => {
  for (const type of Object.keys(CAR_TYPES)) {
    const { at, drawn } = road(styled({ type, flag: "flag", rack: "rack", sticker: "star" }), 10);
    at(26);
    const far = boxOf(drawn());
    assert.ok(drawn().length <= 4);
    at(22);
    const near = boxOf(drawn());
    far.translate(new THREE.Vector3(0, 0, -4));
    for (const corner of ["min", "max"]) assert.ok(far[corner].distanceTo(near[corner]) < 0.02, `${type} ${corner}`);
  }
});

test("境目の近くで行き来しても、形は替わらない", () => {
  const { at, drawn } = road(parked(), 24);
  const near = drawn().length;
  at(25.5);
  const far = drawn().length;
  assert.ok(far < near);
  at(23);
  assert.equal(drawn().length, far);
  at(22);
  assert.equal(drawn().length, near);
});

test("傷んだ車と転がる車は、遠くでも細かいまま描く", () => {
  const { car, look, drawn, at } = road(parked(), 30);
  const far = drawn().length;
  car.damage.amount = 60;
  look();
  assert.ok(drawn().length > far);
  car.damage.repair();
  look();
  assert.equal(drawn().length, far);
  car.tumbling = true;
  at(30);
  assert.ok(drawn().length > far);
});

test("遠くで直した車が近づくと、片方だけ消えていた前照灯の様子は、傷みのとおりになっている", () => {
  const { car, look, at, drawn } = road(parked(), 10);
  const damage = new DamageLook(car.model);
  const lens = () => drawn().filter(({ userData }) => userData.lens).length;
  damage.show(2);
  assert.equal(lens(), 1);
  at(30);
  car.damage.repair();
  look();
  at(10);
  assert.equal(lens(), 1);
  damage.show(0);
  assert.equal(lens(), 2);
});

test("遠くにいる間に色や種類を替えると、遠くの形も替わる", () => {
  const { car, look, drawn } = road(parked(), 30);
  const body = () => bodyOf(drawn());
  const pink = body();
  car.setColor("#8fc3e6");
  look();
  const blue = body();
  assert.notEqual(blue, pink);
  assert.deepEqual([...blue.attributes.position.array], [...pink.attributes.position.array]);
  car.setStyle({ ...plainStyle(), type: "mame" });
  look();
  assert.notEqual(body(), blue);
  assert.ok(drawn().length <= 4);
});

test("曲がっている車から作った遠くの形は、車輪がまっすぐで、もとの車の車輪は動かさない", () => {
  const car = new Car("#123456", 0, 0, 0);
  const straight = bodyOf(road(new Car("#654321", 0, 0, 0), 30).drawn()).attributes.position.array;
  car.model.wheels[0].pivot.rotation.y = 0.4;
  const turned = bodyOf(road(car, 30).drawn()).attributes.position.array;
  assert.deepEqual([...turned], [...straight]);
  assert.equal(car.model.wheels[0].pivot.rotation.y, 0.4);
});

test("遠くの形は少しずつ作り、できるまでは細かいまま描く。色だけが違う車は、作り直さない", () => {
  const cars = ["#111111", "#222222"].map((color) => {
    const car = new Car(color, 0, 0, 0);
    car.setStyle({ ...plainStyle(), type: "nimotsu", rack: "rack" });
    return car;
  });
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 220);
  const farCars = new FarCars(() => {});
  cars.forEach(({ object }) => object.position.set(0, 0, 40));
  const swapped = () => cars.filter(({ object }) => object.children.some((o) => o.userData.far && o.visible)).length;
  farCars.look(camera, [cars]);
  assert.equal(swapped(), 0);
  while (farCars.work) farCars.look(camera, [cars]);
  farCars.look(camera, [cars]);
  assert.equal(swapped(), 2);
  assert.equal(farCars.work, null);
});

test("望遠鏡でのぞいた車は、大きく映るので、遠くても細かく描く", () => {
  const { camera, look, drawn } = road(parked(), 40);
  const far = drawn().length;
  camera.fov = 17;
  look();
  assert.ok(drawn().length > far);
});

test("山頂から見るほど遠い車は、輪郭線を省く", () => {
  const lines = (dz) => road(parked(), dz).drawn().filter((o) => o.material.side === THREE.BackSide).length;
  assert.equal(lines(60), 1);
  assert.equal(lines(180), 0);
});

test("屋根のない車は、遠くでは透ける窓を省き、屋根のある車は、窓を残す", () => {
  const paneOf = (car) => {
    const { array } = bodyOf(road(car, 30).drawn()).attributes.position;
    // 窓の板だけが通る、車の左右の端に近い、窓の上のほう
    let found = 0;
    for (let i = 0; i < array.length; i += 3) if (Math.abs(Math.abs(array[i]) - 0.65) < 0.001 && Math.abs(array[i + 1] - 1.127) < 0.01 && array[i + 2] > 0.55) found++;
    return found;
  };
  assert.equal(paneOf(parked()), 0);
  assert.ok(paneOf(passing()) > 0);
});

test("どの種類の車も、遠くの三角形は、輪郭線と灯りも合わせて、近くの3分の1以下", () => {
  const triangles = (meshes) => meshes.reduce((sum, { geometry: { index, attributes } }) => sum + (index ?? attributes.position).count / 3, 0);
  for (const type of Object.keys(CAR_TYPES)) {
    for (const make of [() => styled({ type }), () => styled({ type, flag: "flag", rack: "rack", sticker: "star" })]) {
      const { at, drawn } = road(make(), 10);
      const near = triangles(drawn());
      at(26);
      assert.ok(triangles(drawn()) <= near / 3, `${type} ${triangles(drawn())}/${near}`);
    }
  }
  const { at, drawn } = road(passing(), 10);
  const near = triangles(drawn());
  at(26);
  assert.ok(triangles(drawn()) <= near / 3, `町の車 ${triangles(drawn())}/${near}`);
});
