import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { thinned } from "../src/distant.js";
import { finish } from "../src/piecemeal.ts";
import { Sculpture } from "../src/style.js";

const IN_PLACE = new THREE.Matrix4();
const thin = (geometry, meters = 0.2, matrix = IN_PLACE) => {
  const work = thinned(geometry, matrix, meters);
  let step = work.next();
  while (!step.done) step = work.next();
  return /** @type {THREE.BufferGeometry} */ (step.value);
};
const triangles = (geometry) => geometry.attributes.position.count / 3;
const boxOf = (geometry) => new THREE.Box3().setFromBufferAttribute(geometry.attributes.position);
const near = (a, b, within) => ["min", "max"].every((end) => a[end].distanceTo(b[end]) <= within);

test("家ほどの大きさの箱は、面の数も大きさも変わらない", () => {
  const house = new Sculpture().add(new THREE.BoxGeometry(4, 3, 5), "#ffeecc", [0, 1.5, 0]).geometry();
  const far = thin(house);
  assert.equal(triangles(far), triangles(house));
  assert.ok(near(boxOf(far), boxOf(house), 1e-6));
});

test("数センチの細部は消え、丸い形は大きさを保ったまま三角形が半分以下になる", () => {
  const ball = new Sculpture().add(new THREE.SphereGeometry(1, 48, 32), "#ffffff").geometry();
  const studded = new Sculpture().add(new THREE.SphereGeometry(1, 48, 32), "#ffffff").add(new THREE.SphereGeometry(0.03, 8, 6), "#ff0000", [0, 1.02, 0]).geometry();
  assert.ok(triangles(thin(ball)) < triangles(ball) / 2);
  assert.ok(near(boxOf(thin(ball)), boxOf(ball), 0.2));
  assert.equal(triangles(thin(studded)), triangles(thin(ball)));
});

test("壁のすぐ前にある窓は、壁と同じ面に重ならない", () => {
  const wall = new Sculpture().add(new THREE.PlaneGeometry(4, 3), "#ffffff").add(new THREE.PlaneGeometry(1, 1), "#0000ff", [0, 0, 0.04]).geometry();
  const { position, color } = thin(wall).attributes;
  const depths = { wall: new Set(), pane: new Set() };
  for (let i = 0; i < position.count; i++) depths[color.getX(i) === 1 ? "wall" : "pane"].add(position.getZ(i).toFixed(3));
  assert.deepEqual([...depths.wall], ["0.000"]);
  assert.deepEqual([...depths.pane], ["0.040"]);
});

test("薄い板は、表からも裏からも見える", () => {
  const board = thin(new Sculpture().add(new THREE.BoxGeometry(2, 2, 0.02), "#aa7744").geometry());
  const facing = [0, 0];
  for (let i = 0; i < board.attributes.normal.count; i++) {
    const z = board.attributes.normal.getZ(i);
    if (z > 0.9) facing[0]++;
    if (z < -0.9) facing[1]++;
  }
  assert.deepEqual(facing, [6, 6]);
});

test("渡した形は変えず、置いた場所の形を返す", () => {
  const shape = new Sculpture().add(new THREE.BoxGeometry(2, 2, 2), "#ffffff").geometry();
  const before = [...shape.attributes.position.array];
  const far = thin(shape, 0.2, new THREE.Matrix4().makeTranslation(30, 0, -40));
  assert.deepEqual([...shape.attributes.position.array], before);
  assert.ok(boxOf(far).getCenter(new THREE.Vector3()).distanceTo(new THREE.Vector3(30, 0, -40)) < 1e-6);
});

test("大きな形は、何回にも分けて作る", () => {
  const big = new Sculpture().add(new THREE.SphereGeometry(5, 64, 48), "#ffffff").geometry();
  const work = thinned(big, IN_PLACE, 0.2);
  assert.equal(work.next().done, false);
  finish(work);
});
