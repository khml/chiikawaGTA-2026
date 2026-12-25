import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { Clusters } from "../src/cluster.js";
import { NearbyDetail } from "../src/coarse.js";
import { fadeOccluders } from "../src/camera.js";
import { breakable } from "../src/props/breakable.ts";
import { litPane, setLamps } from "../src/props/night.js";
import { place, Sculpture } from "../src/style.js";

const house = (color) => new Sculpture().add(new THREE.SphereGeometry(1, 24, 16), color, [0, 1, 0]).geometry();
const FAR = new THREE.Vector3(0, 1, 60);
const NEAR = new THREE.Vector3(3, 1, 8);

/** 1つの区画に家が3軒と、窓が2枚ある町。setup で、まとめる前の町に手を加える。 */
function town(setup = (_) => {}) {
  const detail = new THREE.Group();
  const homes = ["#ff0000", "#00ff00", "#0000ff"].map((color, i) => place(house(color), detail, { x: 3 + i * 4, z: 3, turn: i, size: 1 + i * 0.1 }));
  const panes = homes.slice(1).map((home) => {
    const pane = litPane(new THREE.PlaneGeometry(0.5, 0.4).translate(0, 1, 1.05));
    home.add(pane);
    return pane;
  });
  setup({ detail, homes, panes });
  setLamps(1);
  const nearby = new NearbyDetail(detail);
  const clusters = new Clusters(detail, nearby);
  const scene = new THREE.Scene().add(detail, clusters.object);
  const camera = new THREE.PerspectiveCamera();
  const look = (eye = FAR, until = Infinity) => {
    scene.updateMatrixWorld();
    nearby.look(eye);
    clusters.look(until);
  };
  look();
  /** three.js が描く物。 */
  const drawn = () => {
    const found = [];
    scene.traverseVisible((/** @type {any} */ o) => o.isMesh && o.material.visible && o.layers.test(camera.layers) && found.push(o));
    return found;
  };
  return { detail, homes, panes, clusters, look, drawn };
}

const isLine = ({ material }) => material.side === THREE.BackSide;
const isLamp = ({ material }) => Boolean(material.userData.glow);
const isFill = (mesh) => !isLine(mesh) && !isLamp(mesh);

/** 描かれる三角形の点の、世界での位置と色。並び順によらない。 */
function pointsOf(meshes) {
  const p = new THREE.Vector3();
  return meshes.flatMap((mesh) => {
    const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
    const { position, color } = geometry.attributes;
    return Array.from({ length: position.count }, (_, i) => {
      p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      const tint = mesh.material.vertexColors ? [color.getX(i), color.getY(i), color.getZ(i)] : mesh.material.color.toArray();
      return [...p.toArray(), ...tint].map((v) => (Math.round(v * 1000) / 1000 || 0).toFixed(3)).join();
    });
  }).sort();
}

test("遠くの区画の建物は、塗り、線、窓を1回ずつで描く", () => {
  const { drawn } = town();
  assert.deepEqual([isFill, isLine, isLamp].map((kind) => drawn().filter(kind).length), [1, 1, 1]);
});

test("まとめた形は、元の遠くの形と、同じ所に同じ色である", () => {
  const { drawn, homes, panes } = town();
  assert.deepEqual(pointsOf(drawn().filter(isFill)), pointsOf(homes));
  assert.deepEqual(pointsOf(drawn().filter(isLamp)), pointsOf(panes));
});

test("影を落とす物はまとめても影を落とし、影を落とさない物は落とさない", () => {
  const { drawn } = town(({ homes }) => (homes[0].castShadow = homes[1].castShadow = false));
  const fills = drawn().filter(isFill);
  assert.equal(fills.filter(({ castShadow }) => castShadow).length, 1);
  assert.equal(fills.filter(({ castShadow }) => !castShadow).length, 1);
});

test("近づくと細かい形に戻り、離れるとまたまとめて描く", () => {
  const { drawn, homes, look } = town();
  look(NEAR);
  assert.deepEqual(drawn().filter(isFill), homes);
  look();
  assert.equal(drawn().filter(isFill).length, 1);
});

test("昼は、窓の灯りを描かない", () => {
  const { drawn } = town();
  setLamps(0);
  assert.equal(drawn().filter(isLamp).length, 0);
  setLamps(1);
});

test("隠した建物は、すぐに窓ごと消え、戻すとまた現れる", () => {
  const { drawn, homes: [red, green, blue], look } = town();
  green.visible = false;
  look(FAR, 0);
  assert.deepEqual(drawn().filter(isFill), [red, blue]);
  look();
  assert.deepEqual(pointsOf(drawn().filter(isFill)), pointsOf([red, blue]));
  assert.equal(drawn().filter(isLamp).length, 1);
  green.visible = true;
  look(FAR, 0);
  assert.deepEqual(drawn().filter(isFill), [red, green, blue]);
  look();
  assert.deepEqual(pointsOf(drawn().filter(isFill)), pointsOf([red, green, blue]));
});

test("カメラをふさぐ建物は、窓ごと、その建物だけが透ける", () => {
  const { drawn, homes, panes, look } = town();
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(7, 1, 8);
  fadeOccluders([homes[1]], camera, { target: new THREE.Vector3(7, 1, -3) }, 0.05);
  assert.ok(homes[1].userData.opacity < 1);
  look();
  assert.deepEqual(drawn().filter(({ material }) => material.transparent && material.side !== THREE.BackSide), [homes[1], panes[0]]);
});

test("線をすべて隠すと、まとめた線も消える", () => {
  const { drawn, homes, look } = town();
  for (const home of homes) for (const o of home.children) if (isLine(o)) o.visible = false;
  look();
  assert.deepEqual([isFill, isLine].map((kind) => drawn().filter(kind).length), [1, 0]);
});

test("季節や雪で塗り替えた色が、同じコマのうちに、まとめた形にも出る", () => {
  const { drawn, homes, look } = town();
  const { color } = homes[0].geometry.attributes;
  color.array.fill(0.5);
  color.needsUpdate = true;
  look(FAR, 0);
  assert.equal(drawn().filter(isFill).length, 1);
  assert.deepEqual(pointsOf(drawn().filter(isFill)), pointsOf(homes));
});

test("動き始めた物は、まとめた形から外れて、動いた所に描かれる", () => {
  const { drawn, homes: [red, ...rest], look } = town();
  red.rotation.y += 0.1;
  look(FAR, 0);
  assert.ok(drawn().includes(red));
  look();
  assert.ok(drawn().includes(red));
  assert.deepEqual(pointsOf(drawn().filter((o) => isFill(o) && o !== red)), pointsOf(rest));
});

test("素材を替えた灯りは、替えた色で描かれる", () => {
  const { drawn, panes: [pane], look } = town();
  pane.material = new THREE.MeshBasicMaterial({ color: "#123456" });
  look();
  assert.ok(drawn().includes(pane));
});

test("壊れる小物は、まとめずに1つずつ描く", () => {
  const { drawn, homes } = town(({ detail, homes: [red] }) => breakable(detail, "red", red));
  assert.ok(drawn().includes(homes[0]));
  assert.ok(!drawn().includes(homes[1]));
});

test("使ってよい時間が無いコマでは、形を作らず、元の物を描く", () => {
  const { drawn, homes: [red, green, blue], clusters, look } = town();
  red.visible = false;
  for (let i = 0; i < 3; i++) look(FAR, 0);
  assert.deepEqual(drawn().filter(isFill), [green, blue]);
  assert.ok(!clusters.work);
});
