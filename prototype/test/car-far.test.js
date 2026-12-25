import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { Car, TrafficView } from "../src/car.js";
import { FarCars } from "../src/car-far.js";
import { CAR_TYPES, plainStyle } from "../src/car-types.ts";
import { CarDamage } from "../src/damage.ts";
import { DamageLook } from "../src/props/car-damage.js";
import { createHeadlights, setHeadlightTone, setLamps } from "../src/props/night.js";

const PINK = "#ff9fb5";

/** 原点から dz だけ先に車がある、夜の道。 */
function road(car, dz) {
  car.object.add(createHeadlights());
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 220);
  camera.lookAt(0, 0, 1);
  const farCars = new FarCars(() => {});
  setLamps(1);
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
    for (const root of [car.object, farCars.glows]) root.traverseVisible((/** @type {any} */ o) => o.isMesh && o.material.visible && o.layers.test(camera.layers) && found.push(o));
    return found;
  };
  return { car, camera, at, drawn, look, farCars };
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

test("傷んだ車と転がる車は、どの距離でも部品のまま描く", () => {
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

test("直した車は、消えていた前照灯や傾いた部品が戻ってから、まとめた形に替わる", () => {
  const { car, look, at, drawn } = road(parked(), 10);
  const whole = drawn().length;
  const damage = new DamageLook(car.model);
  const lens = () => drawn().filter(({ userData }) => userData.lens).length;
  car.damage.amount = 60;
  damage.show(2);
  look();
  assert.equal(lens(), 1);
  car.damage.repair();
  at(30);
  at(10);
  assert.equal(lens(), 1);
  damage.show(0);
  look();
  assert.equal(drawn().length, whole);
  const lamps = drawn().find(({ material, name }) => material.userData.glow && name !== "pool");
  const { min, max } = new THREE.Box3().setFromObject(lamps);
  assert.ok(Math.abs(min.x + max.x) < 0.01);
});

test("近くの傷んでいない車は、夜でも、停めた車を7回、町の車を8回以下で描き、影は3回以下で描く", () => {
  for (const [make, most] of /** @type {[() => any, number][]} */ ([[parked, 7], [passing, 8]])) {
    const { drawn } = road(make(), 10);
    assert.ok(drawn().length <= most, String(drawn().length));
    assert.ok(drawn().filter(({ castShadow }) => castShadow).length <= 3);
  }
});

test("どの種類と飾りの車も、近くのまとめた形は、元の部品と同じ大きさで、同じ所にある", () => {
  for (const type of Object.keys(CAR_TYPES)) {
    const { car, drawn, look, farCars } = road(styled({ type, flag: "flag", rack: "rack", sticker: "star" }), 10);
    // 夜の灯りも車体の外へ出ているので、地面の明かりのほかは、すべて比べる
    const box = () => drawn().filter(({ name, parent }) => name !== "pool" && parent !== farCars.pools.group).reduce((all, mesh) => all.expandByObject(mesh, true), new THREE.Box3());
    const whole = box();
    car.tumbling = true;
    look();
    const parts = box();
    for (const corner of ["min", "max"]) assert.ok(whole[corner].distanceTo(parts[corner]) < 0.001, `${type} ${corner}`);
  }
});

test("近くの車の車輪は、走ると回り、曲がると向きが変わる", () => {
  const { car, drawn, look } = road(parked(), 10);
  const wheels = drawn().find(({ isInstancedMesh }) => isInstancedMesh);
  car.model.wheels.forEach(({ pivot, spinner, steers }) => {
    if (steers) pivot.rotation.y = 0.4;
    spinner.rotation.x = 1.2;
  });
  look();
  car.object.updateMatrixWorld(true);
  car.model.wheels.forEach(({ spinner }, i) => {
    const at = new THREE.Matrix4();
    wheels.getMatrixAt(i, at);
    at.premultiply(wheels.matrixWorld);
    spinner.matrixWorld.elements.forEach((value, k) => assert.ok(Math.abs(value - at.elements[k]) < 1e-5));
  });
});

test("車輪が止まっている間は、置き方を送り直さない", () => {
  const { drawn, look } = road(parked(), 10);
  const { instanceMatrix } = drawn().find(({ isInstancedMesh }) => isInstancedMesh);
  const sent = instanceMatrix.version;
  look();
  assert.equal(instanceMatrix.version, sent);
});

test("乗れる車のハンドルと、昼のブレーキの灯りは、近くでは元の部品で描く。夜は、光る玉が昼の灯りを包む", () => {
  const { car, drawn, look } = road(parked(), 10);
  assert.ok(drawn().includes(car.model.wheel));
  const day = () => drawn().filter(({ material }) => material === car.model.tail || material === car.model.lamp.material);
  assert.equal(day().length, 0);
  const lens = car.object.getObjectByName("headlight");
  car.object.updateMatrixWorld(true);
  assert.ok(new THREE.Box3().setFromObject(lens).containsBox(new THREE.Box3().setFromObject(car.model.lamp)));
  setLamps(0);
  look();
  assert.equal(day().length, 3);
  setLamps(1);
});

test("まとめて描く前照灯、尾灯、地面の明かりは、元の部品と同じ所に、同じ色でともる", () => {
  const car = styled({ light: "sky" });
  const { at, farCars } = road(car, 30);
  setHeadlightTone(car.object, "sky");
  car.object.rotation.y = 0.7;
  at(30);
  const lights = ({ mesh }) => Array.from({ length: mesh.count }, (_, i) => {
    const [matrix, color] = [new THREE.Matrix4(), new THREE.Color()];
    mesh.getMatrixAt(i, matrix);
    mesh.getColorAt(i, color);
    return { at: new THREE.Vector3().setFromMatrixPosition(matrix), size: matrix.getMaxScaleOnAxis(), color };
  });
  const { children } = car.object.getObjectByName("headlights");
  const spots = children.filter(({ name }) => name !== "pool");
  const [bulbs, pools] = [lights(farCars.bulbs), lights(farCars.pools)];
  assert.deepEqual([bulbs.length, pools.length], [spots.length, 1]);
  const same = (light, part) => {
    assert.ok(light.at.distanceTo(part.getWorldPosition(new THREE.Vector3())) < 1e-4);
    assert.ok(["r", "g", "b"].every((c) => Math.abs(light.color[c] - part.material.color[c]) < 1e-5));
  };
  spots.forEach((part, i) => {
    same(bulbs[i], part);
    assert.ok(Math.abs(bulbs[i].size - part.geometry.parameters.radius) < 1e-5);
  });
  assert.ok(farCars.bulbs.mesh.material.visible && farCars.pools.mesh.material.visible);
  same(pools[0], children.find(({ name }) => name === "pool"));
});

test("地面の明かりは、どの向きから見ても、窓より先に描くので、窓越しにも見える", () => {
  const { car, drawn, farCars, camera } = road(parked(), 10);
  const panes = drawn().filter(({ material }) => material.transparent && !material.userData.glow);
  assert.ok(panes.length > 0);
  const many = Array.from({ length: 70 }, () => car);
  for (const cars of [[car], many]) {
    farCars.look(camera, [cars], Infinity);
    assert.ok(panes.every(({ renderOrder }) => farCars.pools.mesh.renderOrder < renderOrder));
  }
});

test("昼と、画面の外の車の灯りは、描かない", () => {
  const { look, at, farCars } = road(parked(), 30);
  assert.equal(farCars.pools.mesh.visible, true);
  setLamps(0);
  look();
  assert.equal(farCars.pools.mesh.visible, false);
  setLamps(1);
  at(-30);
  assert.deepEqual([farCars.pools.mesh.count, farCars.bulbs.mesh.count], [0, 0]);
});

test("車が増えても、灯りは1台も欠けない", () => {
  const { camera, farCars } = road(parked(), 30);
  const many = Array.from({ length: 90 }, () => {
    const car = parked();
    car.object.add(createHeadlights());
    car.object.position.z = 40;
    return car;
  });
  farCars.look(camera, [many], Infinity);
  assert.deepEqual([farCars.pools.mesh.count, farCars.bulbs.mesh.count], [90, 360]);
});

test("近くで色や種類を替えると、すぐに替わる", () => {
  const { car, look, drawn } = road(parked(), 10);
  const before = bodyOf(drawn());
  car.setColor("#8fc3e6");
  look();
  assert.notEqual(bodyOf(drawn()), before);
  car.setStyle({ ...plainStyle(), type: "nohara" });
  look();
  const wheels = drawn().find(({ isInstancedMesh }) => isInstancedMesh);
  assert.equal(wheels.geometry, car.model.wheels[0].spinner.children[0].geometry);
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
