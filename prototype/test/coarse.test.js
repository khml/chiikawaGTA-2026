import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as THREE from "three";
import { coarseOf, coarsePart, NearbyDetail } from "../src/coarse.js";
import { plantAll } from "../src/props/plants.js";
import { box } from "../src/props/shapes.js";
import { createPainter } from "../src/props/weather.js";
import { place, Sculpture } from "../src/style.js";

const ball = new THREE.SphereGeometry(1, 12, 8);
const bush = () => new Sculpture().add(ball, "#aecb8e", [0, 1, 0]).add(ball, "#aecb8e", [1, 1, 0], { scale: [0.5, 0.5, 0.5] }).geometry();
const triangles = (g) => (g.index?.count ?? g.attributes.position.count) / 3;

describe("遠くで使う粗い形", () => {
  it("三角形は半分以下になり、大きさと置き場所はほぼ変わらない", () => {
    const fine = bush();
    const coarse = coarseOf(fine);
    assert.ok(triangles(coarse) < triangles(fine) / 2);
    assert.ok(coarse.boundingSphere.center.distanceTo(fine.boundingSphere.center) < 0.1);
    assert.ok(Math.abs(coarse.boundingSphere.radius - fine.boundingSphere.radius) < 0.1);
  });

  it("作ったあとに動かした部品は、元の場所へ戻さず、そのまま使う", () => {
    const moved = new THREE.SphereGeometry(1, 12, 8).translate(5, 0, 0);
    assert.equal(coarsePart(moved), moved);
  });

  it("写してから変えた形には、変える前の粗い形が付かない", () => {
    const fine = bush();
    coarseOf(fine);
    assert.equal(coarseOf(fine.clone().translate(5, 0, 0)), undefined);
  });

  it("ほとんど減らない形には、粗い形を作らない", () => {
    assert.equal(coarseOf(new Sculpture().add(new THREE.OctahedronGeometry(1), "#fff").geometry()), undefined);
  });
});

describe("区画ごとの細かさ", () => {
  const field = () => {
    const group = new THREE.Group();
    const shape = bush();
    const [near, far] = [0, 40].map((x) => place(shape, group, { x }));
    return { shape, near, far, nearby: new NearbyDetail(group) };
  };
  const eye = (x) => new THREE.Vector3(x, 2, 0);

  it("カメラから遠い区画だけが粗くなり、近づくと細かい形に戻る", () => {
    const { shape, near, far, nearby } = field();
    nearby.look(eye(0));
    assert.deepEqual([near.geometry, far.geometry], [shape, coarseOf(shape)]);
    nearby.look(eye(40));
    assert.deepEqual([near.geometry, far.geometry], [coarseOf(shape), shape]);
  });

  it("境目で少し行き来しても、形は替わらない", () => {
    const { far, nearby } = field();
    nearby.look(eye(0));
    nearby.look(eye(23));
    const shown = far.geometry;
    for (const x of [21, 23, 21]) nearby.look(eye(x));
    assert.equal(far.geometry, shown);
  });

  it("粗い形がそろうまでは、遠くも細かい形のまま見える", () => {
    const { shape, far, nearby } = field();
    nearby.look(eye(0), 0);
    assert.equal(far.geometry, shape);
    nearby.look(eye(0));
    assert.equal(far.geometry, coarseOf(shape));
  });

  it("輪郭線も、塗りと同じ形に替わる", () => {
    const { far, nearby } = field();
    nearby.look(eye(0));
    assert.equal(far.children[0].geometry, far.geometry);
  });

  it("雪の日は、遠くの粗い形にも雪が載る", () => {
    const { far, nearby } = field();
    createPainter([far.parent])("winter", 1);
    nearby.look(eye(0));
    const { color, normal } = far.geometry.attributes;
    const top = Array.from({ length: color.count }, (_, i) => i).find((i) => normal.getY(i) > 0.9);
    assert.ok(color.getX(top) > 0.8);
  });

  it("角の丸い箱を動かしても、あとで作る同じ大きさの箱は元の形で、遠くでは粗くなる", () => {
    const moved = box(0.7, 0.4, 0.3);
    const before = [...moved.attributes.position.array];
    moved.translate(1, 2, 3);
    const next = box(0.7, 0.4, 0.3);
    assert.deepEqual([...next.attributes.position.array], before);
    assert.ok(coarsePart(next).attributes.position.count < next.attributes.position.count);
    assert.equal(coarsePart(moved), moved);
  });

  it("囲いに100を超えて並ぶ茂みは、遠くでは三角形が4分の1以下になり、大きさは変わらない", () => {
    const [mesh] = plantAll([{ id: "hedge", kind: "bush", x: 0, z: 0, r: 1, turn: 0 }], new THREE.Group());
    const [near, far] = [mesh.geometry, coarseOf(mesh.geometry)];
    assert.ok(far.attributes.position.count <= near.attributes.position.count / 4);
    const [a, b] = [near, far].map((geometry) => new THREE.Box3().setFromBufferAttribute(geometry.attributes.position));
    for (const corner of ["min", "max"]) assert.ok(a[corner].distanceTo(b[corner]) < 0.12, `${corner} ${a[corner].distanceTo(b[corner])}`);
  });
});
